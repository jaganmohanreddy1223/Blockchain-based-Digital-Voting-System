const mongoose = require('mongoose');
const { getIsConnected } = require('../config/db');
const persistentStore = require('../config/persistentStore');
const cryptoService = require('../services/cryptoService');

/**
 * Off-Chain Student / Voter Registry Model.
 *
 * Persists to MongoDB when available; otherwise persists atomically to
 * `backend/data/store.json` so registrations and approvals are shared across
 * all student devices and survive server restarts.
 *
 * PRIVACY:
 * - Personal info (name, student ID/EPIC, college, department, email) stays strictly off-chain.
 * - Credentials (password/PIN/last4) are stored ONLY as salted SHA-256 hashes.
 * - Election-scoped salted SHA-256 commitments (`bytes32`) are used on-chain with zero PII.
 */

const voterSchema = new mongoose.Schema({
  epic: { type: String, required: true, unique: true, uppercase: true, trim: true }, // Student ID / Roll No / EPIC
  fullName: { type: String, default: '', trim: true },
  collegeName: { type: String, default: '', trim: true },
  department: { type: String, default: '', trim: true },
  yearOfStudy: { type: String, default: '', trim: true },
  email: { type: String, default: '', lowercase: true, trim: true },
  constituency: { type: String, default: 'Classroom Election', trim: true },
  registeredElectionId: { type: Number, default: 1 },
  credentialSalt: { type: String, required: true },
  credentialHash: { type: String, required: true },
  randomVoterId: { type: String, required: true, unique: true },
  voterAddress: { type: String, default: null, lowercase: true, trim: true },
  walletVerified: { type: Boolean, default: false },
  commitments: {
    type: Map,
    of: {
      commitment: String,
      salt: String,
      registeredOnChain: Boolean,
    },
    default: {},
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  rejectionReason: { type: String, default: '' },
  approvedBy: { type: String, default: '' },
  approvedAt: { type: Date, default: null },
  duplicateFlags: { type: Array, default: [] },
  isWhitelisted: { type: Boolean, default: false },
  hasVoted: { type: Boolean, default: false },
  votedElections: { type: [Number], default: [] },
  createdAt: { type: Date, default: Date.now },
});

let MongooseVoter = null;
try {
  MongooseVoter = mongoose.model('Voter', voterSchema);
} catch (e) {
  MongooseVoter = mongoose.models.Voter;
}

function buildSeedVoter({ epic, fullName, collegeName, department, yearOfStudy, email, secret, constituency }) {
  const { salt, hash } = cryptoService.hashVoterCredential(epic, secret);
  return {
    epic: epic.toUpperCase(),
    fullName,
    collegeName,
    department,
    yearOfStudy,
    email,
    constituency,
    registeredElectionId: 1,
    credentialSalt: salt,
    credentialHash: hash,
    randomVoterId: cryptoService.generateRandomHex(24),
    voterAddress: null,
    walletVerified: false,
    commitments: {},
    approvalStatus: 'approved',
    rejectionReason: '',
    approvedBy: 'admin',
    approvedAt: new Date().toISOString(),
    isWhitelisted: true,
    hasVoted: false,
    votedElections: [],
    createdAt: new Date().toISOString(),
  };
}

// Load persistent file store on startup (seeding demo student only when file is empty)
const persistedObj = persistentStore.readCollection('voters');
const fallbackVoters = new Map(Object.entries(persistedObj));

function saveFallbackVoters() {
  persistentStore.writeCollection('voters', fallbackVoters);
}

if (fallbackVoters.size === 0 && process.env.SEED_DEMO_VOTERS !== 'false') {
  fallbackVoters.set(
    'IND-89230491',
    buildSeedVoter({
      epic: 'IND-89230491',
      fullName: 'Arjun Mehta',
      collegeName: 'Demo Engineering College',
      department: 'Computer Science',
      yearOfStudy: 'Final Year',
      email: 'arjun.mehta@college.edu',
      secret: '1234',
      constituency: 'New Delhi',
    })
  );
  saveFallbackVoters();
}

function normalizeApprovalStatus(v) {
  if (v.approvalStatus === 'pending' || v.approvalStatus === 'approved' || v.approvalStatus === 'rejected') {
    return v.approvalStatus;
  }
  return v.isWhitelisted ? 'approved' : 'pending';
}

function sanitizeVoter(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete obj.credentialHash;
  delete obj.credentialSalt;
  delete obj.mobileHash;
  delete obj.randomVoterId;

  obj.approvalStatus = normalizeApprovalStatus(obj);
  obj.isWhitelisted = obj.approvalStatus === 'approved' && Boolean(obj.isWhitelisted);
  obj.duplicateFlags = Array.isArray(obj.duplicateFlags) ? obj.duplicateFlags : [];

  const safeCommitments = {};
  if (obj.commitments) {
    const entries =
      obj.commitments instanceof Map
        ? Array.from(obj.commitments.entries())
        : Object.entries(obj.commitments);
    for (const [elId, info] of entries) {
      safeCommitments[elId] = {
        commitment: info.commitment,
        registeredOnChain: Boolean(info.registeredOnChain),
      };
    }
  }
  obj.commitments = safeCommitments;
  return obj;
}

const VoterRepository = {
  sanitizeVoter,

  findByEpic: async (epic) => {
    const cleanEpic = String(epic || '').toUpperCase().trim();
    if (!cleanEpic) return null;
    if (getIsConnected() && MongooseVoter) {
      return await MongooseVoter.findOne({ epic: cleanEpic });
    }
    return fallbackVoters.get(cleanEpic) || null;
  },

  findByEmail: async (email) => {
    const cleanEmail = String(email || '').toLowerCase().trim();
    if (!cleanEmail) return null;
    if (getIsConnected() && MongooseVoter) {
      return await MongooseVoter.findOne({ email: cleanEmail });
    }
    for (const v of fallbackVoters.values()) {
      if (v.email && v.email.toLowerCase() === cleanEmail) return v;
    }
    return null;
  },

  findByWallet: async (walletAddress) => {
    if (!walletAddress) return null;
    const addr = walletAddress.toLowerCase().trim();
    if (getIsConnected() && MongooseVoter) {
      return await MongooseVoter.findOne({ voterAddress: addr });
    }
    for (const v of fallbackVoters.values()) {
      if (v.voterAddress && v.voterAddress.toLowerCase() === addr) return v;
    }
    return null;
  },

  /**
   * Checks unique personal fields (fullName, email, walletAddress) against all
   * already-registered voters. Shared classroom fields (collegeName, department,
   * yearOfStudy, constituency) are intentionally excluded so classmates aren't flagged.
   */
  findDuplicateFields: async ({ fullName, email, walletAddress, excludeEpic = null }) => {
    const cleanName = String(fullName || '').trim().toLowerCase();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanWallet = String(walletAddress || '').trim().toLowerCase();
    const skipEpic = excludeEpic ? String(excludeEpic).toUpperCase().trim() : null;

    const allVoters = getIsConnected() && MongooseVoter
      ? await MongooseVoter.find()
      : Array.from(fallbackVoters.values());

    const flags = [];
    for (const v of allVoters) {
      if (skipEpic && String(v.epic).toUpperCase() === skipEpic) continue;

      if (cleanName && v.fullName && String(v.fullName).trim().toLowerCase() === cleanName) {
        flags.push({ field: 'fullName', label: 'Full Name', value: fullName.trim(), matchedEpic: v.epic });
      }
      if (cleanEmail && v.email && String(v.email).trim().toLowerCase() === cleanEmail) {
        flags.push({ field: 'email', label: 'Email', value: cleanEmail, matchedEpic: v.epic });
      }
      if (cleanWallet && v.voterAddress && String(v.voterAddress).trim().toLowerCase() === cleanWallet) {
        flags.push({ field: 'walletAddress', label: 'MetaMask Wallet', value: cleanWallet, matchedEpic: v.epic });
      }
    }
    return flags;
  },

  createOrUpdate: async (voterData) => {
    const cleanEpic = voterData.epic.toUpperCase().trim();
    const approvalStatus = voterData.approvalStatus || (voterData.isWhitelisted ? 'approved' : 'pending');
    const record = {
      ...voterData,
      epic: cleanEpic,
      email: voterData.email ? String(voterData.email).trim().toLowerCase() : '',
      collegeName: voterData.collegeName ? String(voterData.collegeName).trim() : '',
      department: voterData.department ? String(voterData.department).trim() : '',
      yearOfStudy: voterData.yearOfStudy ? String(voterData.yearOfStudy).trim() : '',
      voterAddress: voterData.voterAddress ? voterData.voterAddress.toLowerCase().trim() : null,
      randomVoterId: voterData.randomVoterId || cryptoService.generateRandomHex(24),
      commitments: voterData.commitments || {},
      votedElections: voterData.votedElections || [],
      approvalStatus,
      isWhitelisted: approvalStatus === 'approved',
      createdAt: voterData.createdAt || new Date().toISOString(),
    };

    if (getIsConnected() && MongooseVoter) {
      return await MongooseVoter.findOneAndUpdate(
        { epic: cleanEpic },
        record,
        { upsert: true, new: true }
      );
    }
    const existing = fallbackVoters.get(cleanEpic) || {};
    const updated = { ...existing, ...record, epic: cleanEpic };
    fallbackVoters.set(cleanEpic, updated);
    saveFallbackVoters();
    return updated;
  },

  setCommitment: async (epic, electionId, commitmentData) => {
    const cleanEpic = epic.toUpperCase().trim();
    const key = String(electionId);
    if (getIsConnected() && MongooseVoter) {
      const voter = await MongooseVoter.findOne({ epic: cleanEpic });
      if (!voter) return null;
      voter.commitments.set(key, commitmentData);
      await voter.save();
      return voter;
    }
    const v = fallbackVoters.get(cleanEpic);
    if (!v) return null;
    if (!v.commitments) v.commitments = {};
    v.commitments[key] = commitmentData;
    fallbackVoters.set(cleanEpic, v);
    saveFallbackVoters();
    return v;
  },

  getCommitment: (voter, electionId) => {
    if (!voter || !voter.commitments) return null;
    const key = String(electionId);
    if (voter.commitments instanceof Map) {
      return voter.commitments.get(key) || null;
    }
    return voter.commitments[key] || null;
  },

  markAsVoted: async (epic, electionId = 1) => {
    const cleanEpic = epic.toUpperCase().trim();
    const eId = Number(electionId);
    if (getIsConnected() && MongooseVoter) {
      return await MongooseVoter.findOneAndUpdate(
        { epic: cleanEpic },
        { hasVoted: true, $addToSet: { votedElections: eId } },
        { new: true }
      );
    }
    const v = fallbackVoters.get(cleanEpic);
    if (v) {
      v.hasVoted = true;
      if (!Array.isArray(v.votedElections)) v.votedElections = [];
      if (!v.votedElections.includes(eId)) v.votedElections.push(eId);
      fallbackVoters.set(cleanEpic, v);
      saveFallbackVoters();
    }
    return v;
  },

  getAll: async ({ constituency, status, search } = {}) => {
    let list;
    if (getIsConnected() && MongooseVoter) {
      const query = {};
      if (constituency && constituency !== 'all') {
        query.$or = [{ constituency }, { department: constituency }];
      }
      if (status === 'pending') query.approvalStatus = 'pending';
      if (status === 'approved' || status === 'whitelisted') query.approvalStatus = 'approved';
      if (status === 'rejected' || status === 'suspended') query.approvalStatus = 'rejected';
      if (status === 'voted') query.hasVoted = true;
      if (status === 'not_voted') query.hasVoted = false;

      if (search && search.trim()) {
        const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        query.$and = [
          ...(query.$and || []),
          { $or: [{ epic: regex }, { fullName: regex }, { email: regex }, { collegeName: regex }, { department: regex }] },
        ];
      }
      list = await MongooseVoter.find(query).sort({ createdAt: -1 });
      return list.map(sanitizeVoter);
    }

    list = Array.from(fallbackVoters.values()).map(sanitizeVoter);

    if (constituency && constituency !== 'all') {
      const cLower = constituency.toLowerCase();
      list = list.filter(
        (v) =>
          (v.constituency || '').toLowerCase() === cLower ||
          (v.department || '').toLowerCase() === cLower
      );
    }
    if (status === 'pending') list = list.filter((v) => v.approvalStatus === 'pending');
    if (status === 'approved' || status === 'whitelisted') list = list.filter((v) => v.approvalStatus === 'approved');
    if (status === 'rejected' || status === 'suspended') list = list.filter((v) => v.approvalStatus === 'rejected');
    if (status === 'voted') list = list.filter((v) => v.hasVoted);
    if (status === 'not_voted') list = list.filter((v) => !v.hasVoted);

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (v) =>
          (v.epic && v.epic.toLowerCase().includes(q)) ||
          (v.fullName && v.fullName.toLowerCase().includes(q)) ||
          (v.email && v.email.toLowerCase().includes(q)) ||
          (v.collegeName && v.collegeName.toLowerCase().includes(q)) ||
          (v.department && v.department.toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  updateByEpic: async (epic, updates) => {
    const cleanEpic = epic.toUpperCase().trim();
    const patch = { ...updates };
    if (patch.voterAddress !== undefined && patch.voterAddress !== null) {
      patch.voterAddress = patch.voterAddress.toLowerCase().trim();
    }
    if (patch.approvalStatus === 'approved') {
      patch.isWhitelisted = true;
    } else if (patch.approvalStatus === 'rejected' || patch.approvalStatus === 'pending') {
      patch.isWhitelisted = false;
    }

    if (getIsConnected() && MongooseVoter) {
      const updated = await MongooseVoter.findOneAndUpdate(
        { epic: cleanEpic },
        patch,
        { new: true }
      );
      return sanitizeVoter(updated);
    }

    const existing = fallbackVoters.get(cleanEpic);
    if (!existing) return null;
    const updated = { ...existing, ...patch, epic: cleanEpic };
    fallbackVoters.set(cleanEpic, updated);
    saveFallbackVoters();
    return sanitizeVoter(updated);
  },

  deleteByEpic: async (epic) => {
    const cleanEpic = epic.toUpperCase().trim();
    if (getIsConnected() && MongooseVoter) {
      const deleted = await MongooseVoter.findOneAndDelete({ epic: cleanEpic });
      return Boolean(deleted);
    }
    const deleted = fallbackVoters.delete(cleanEpic);
    if (deleted) saveFallbackVoters();
    return deleted;
  },

  getStats: async () => {
    const list = getIsConnected() && MongooseVoter
      ? (await MongooseVoter.find()).map(sanitizeVoter)
      : Array.from(fallbackVoters.values()).map(sanitizeVoter);

    const total = list.length;
    const pending = list.filter((v) => v.approvalStatus === 'pending').length;
    const approved = list.filter((v) => v.approvalStatus === 'approved').length;
    const rejected = list.filter((v) => v.approvalStatus === 'rejected').length;
    const voted = list.filter((v) => v.hasVoted).length;
    const walletVerified = list.filter((v) => v.walletVerified).length;

    return {
      totalVoters: total,
      pendingApprovals: pending,
      whitelistedVoters: approved,
      approvedVoters: approved,
      suspendedVoters: rejected,
      rejectedVoters: rejected,
      votesCast: voted,
      pendingVotes: Math.max(0, approved - voted),
      walletVerifiedVoters: walletVerified,
    };
  },
};

module.exports = { MongooseVoter, VoterRepository };
