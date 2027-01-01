const mongoose = require('mongoose');
const { getIsConnected } = require('../config/db');
const persistentStore = require('../config/persistentStore');

/**
 * Tamper-Evident Encrypted Ballot Audit Log.
 *
 * PRIVACY: Never stores voter name, EPIC, student ID, wallet address, or plaintext choice.
 * Persists to MongoDB when available or atomically to `backend/data/store.json`.
 */
const auditSchema = new mongoose.Schema({
  txHash: { type: String, required: true, unique: true },
  blockNumber: { type: Number, required: true },
  electionId: { type: Number, required: true, default: 1 },
  ballotIndex: { type: Number, default: 0 },
  ballotIntegrityHash: { type: String, required: true, unique: true },
  encryptedBallot: { type: String, required: true },
  iv: { type: String, required: true },
  authTag: { type: String, required: true },
  wrappedAesKey: { type: String, required: true },
  clientNonce: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  status: { type: String, default: 'confirmed' },
});

let MongooseAudit = null;
try {
  MongooseAudit = mongoose.model('AuditLog', auditSchema);
} catch (e) {
  MongooseAudit = mongoose.models.AuditLog;
}

const persistedLogs = persistentStore.readCollection('auditLogs');
const fallbackAuditLogs = new Map(Object.entries(persistedLogs));

function saveFallbackLogs() {
  persistentStore.writeCollection('auditLogs', fallbackAuditLogs);
}

const AuditRepository = {
  create: async (auditData) => {
    const clean = {
      txHash: auditData.txHash,
      blockNumber: Number(auditData.blockNumber),
      electionId: Number(auditData.electionId || 1),
      ballotIndex: Number(auditData.ballotIndex || 0),
      ballotIntegrityHash: auditData.ballotIntegrityHash,
      encryptedBallot: auditData.encryptedBallot,
      iv: auditData.iv,
      authTag: auditData.authTag,
      wrappedAesKey: auditData.wrappedAesKey,
      clientNonce: auditData.clientNonce,
      timestamp: auditData.timestamp || new Date().toISOString(),
      status: auditData.status || 'confirmed',
    };

    if (getIsConnected() && MongooseAudit) {
      return await MongooseAudit.create(clean);
    }
    fallbackAuditLogs.set(clean.txHash, clean);
    saveFallbackLogs();
    return clean;
  },

  findByTxHash: async (txHash) => {
    if (getIsConnected() && MongooseAudit) {
      return await MongooseAudit.findOne({ txHash });
    }
    return fallbackAuditLogs.get(txHash) || null;
  },

  findByIntegrityHash: async (ballotIntegrityHash) => {
    if (getIsConnected() && MongooseAudit) {
      return await MongooseAudit.findOne({ ballotIntegrityHash });
    }
    for (const entry of fallbackAuditLogs.values()) {
      if (entry.ballotIntegrityHash && entry.ballotIntegrityHash.toLowerCase() === ballotIntegrityHash.toLowerCase()) {
        return entry;
      }
    }
    return null;
  },

  getByElection: async (electionId) => {
    const eId = Number(electionId);
    if (getIsConnected() && MongooseAudit) {
      return await MongooseAudit.find({ electionId: eId }).sort({ ballotIndex: 1 });
    }
    return Array.from(fallbackAuditLogs.values())
      .filter((a) => Number(a.electionId) === eId)
      .sort((a, b) => a.ballotIndex - b.ballotIndex);
  },

  getAll: async () => {
    if (getIsConnected() && MongooseAudit) {
      return await MongooseAudit.find().sort({ timestamp: -1 });
    }
    return Array.from(fallbackAuditLogs.values()).sort(
      (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
    );
  },
};

module.exports = { MongooseAudit, AuditRepository };
