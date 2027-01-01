const mongoose = require('mongoose');
const { getIsConnected } = require('../config/db');
const persistentStore = require('../config/persistentStore');

/**
 * Candidate Registry Model.
 * Starts completely EMPTY — all candidates are added by the administrator.
 * Persists to MongoDB when connected, otherwise atomically to persistentStore.
 */
const candidateSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true },
  electionId: { type: Number, default: 1 },
  name: { type: String, required: true, trim: true },
  party: { type: String, required: true, trim: true },
  symbol: { type: String, required: true, trim: true },
  city: { type: String, default: 'General', trim: true },
  education: { type: String, default: '—', trim: true },
  affidavit: { type: String, default: 'Verified', trim: true },
  votes: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

let MongooseCandidate = null;
try {
  MongooseCandidate = mongoose.model('Candidate', candidateSchema);
} catch (e) {
  MongooseCandidate = mongoose.models.Candidate;
}

const persistedCandidates = persistentStore.readCollection('candidates');
const fallbackCandidates = new Map(
  Object.entries(persistedCandidates).map(([k, v]) => [String(k), v])
);

function saveFallbackCandidates() {
  persistentStore.writeCollection('candidates', fallbackCandidates);
}

function makeKey(electionId, candidateId) {
  return `${Number(electionId || 1)}:${Number(candidateId)}`;
}

const CandidateRepository = {
  getAll: async (filter = {}) => {
    if (getIsConnected() && MongooseCandidate) {
      const query = {};
      if (filter.city && filter.city !== 'all') query.city = new RegExp(`^${filter.city}$`, 'i');
      if (filter.electionId) query.electionId = Number(filter.electionId);
      return await MongooseCandidate.find(query).sort({ electionId: 1, id: 1 });
    }
    let list = Array.from(fallbackCandidates.values());
    if (filter.electionId) {
      list = list.filter((c) => Number(c.electionId || 1) === Number(filter.electionId));
    }
    if (filter.city && filter.city !== 'all') {
      list = list.filter((c) => (c.city || '').toLowerCase() === filter.city.toLowerCase());
    }
    return list.sort((a, b) => (Number(a.electionId || 1) - Number(b.electionId || 1)) || (Number(a.id) - Number(b.id)));
  },

  getById: async (id, electionId = 1) => {
    const numId = Number(id);
    if (getIsConnected() && MongooseCandidate) {
      return await MongooseCandidate.findOne({ id: numId });
    }
    return fallbackCandidates.get(makeKey(electionId, numId)) || null;
  },

  createOrUpdate: async (data) => {
    const electionId = Number(data.electionId || 1);
    const id = Number(data.id || data.candidateId);
    const record = {
      id,
      electionId,
      name: String(data.name || '').trim(),
      party: String(data.party || '').trim(),
      symbol: String(data.symbol || '').trim(),
      city: String(data.city || 'General').trim() || 'General',
      education: String(data.education || '—').trim() || '—',
      affidavit: String(data.affidavit || 'Verified').trim() || 'Verified',
      votes: Number(data.votes || 0),
      createdAt: data.createdAt || new Date().toISOString(),
    };

    if (getIsConnected() && MongooseCandidate) {
      return await MongooseCandidate.findOneAndUpdate(
        { id, electionId },
        record,
        { upsert: true, new: true }
      );
    }
    fallbackCandidates.set(makeKey(electionId, id), record);
    saveFallbackCandidates();
    return record;
  },

  remove: async (electionId, candidateId) => {
    const eId = Number(electionId || 1);
    const cId = Number(candidateId);
    if (getIsConnected() && MongooseCandidate) {
      const deleted = await MongooseCandidate.findOneAndDelete({ id: cId, electionId: eId });
      return Boolean(deleted);
    }
    const deleted = fallbackCandidates.delete(makeKey(eId, cId));
    if (deleted) saveFallbackCandidates();
    return deleted;
  },

  clearAll: async () => {
    if (getIsConnected() && MongooseCandidate) {
      await MongooseCandidate.deleteMany({});
      return;
    }
    fallbackCandidates.clear();
    saveFallbackCandidates();
  },
};

module.exports = { MongooseCandidate, CandidateRepository, initialCandidates: [] };
