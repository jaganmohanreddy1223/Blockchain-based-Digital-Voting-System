const crypto = require('crypto');
const mongoose = require('mongoose');
const { getIsConnected } = require('../config/db');
const persistentStore = require('../config/persistentStore');

const VALID_ROLES = ['super_admin', 'election_officer', 'auditor'];

const hashPassword = (plainText) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainText, salt, 64).toString('hex');
  return `${salt}:${derived}`;
};

const verifyPassword = (plainText, storedHash) => {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  const derived = crypto.scryptSync(plainText, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
};

const sanitizeAdmin = (doc) => {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete obj.passwordHash;
  return obj;
};

const adminUserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  fullName: { type: String, required: true, trim: true },
  email: { type: String, default: '', lowercase: true, trim: true },
  role: { type: String, enum: VALID_ROLES, default: 'election_officer' },
  passwordHash: { type: String, required: true },
  isActive: { type: Boolean, default: true },
  lastLoginAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

let MongooseAdminUser = null;
try {
  MongooseAdminUser = mongoose.model('AdminUser', adminUserSchema);
} catch (e) {
  MongooseAdminUser = mongoose.models.AdminUser;
}

const defaultAdminUsername = (process.env.ADMIN_USERNAME || 'admin').toLowerCase().trim();
const defaultAdminPassword = process.env.ADMIN_PASSWORD || 'Admin@1234';

const persistedAdmins = persistentStore.readCollection('admins');
const fallbackAdmins = new Map(Object.entries(persistedAdmins));

function saveFallbackAdmins() {
  persistentStore.writeCollection('admins', fallbackAdmins);
}

if (fallbackAdmins.size === 0) {
  fallbackAdmins.set(defaultAdminUsername, {
    username: defaultAdminUsername,
    fullName: 'Chief Election Administrator',
    email: 'admin@college.edu',
    role: 'super_admin',
    passwordHash: hashPassword(defaultAdminPassword),
    isActive: true,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  });
  saveFallbackAdmins();
}

const ensureSeedAdminInMongo = async () => {
  if (!getIsConnected() || !MongooseAdminUser) return;
  const count = await MongooseAdminUser.countDocuments();
  if (count === 0) {
    await MongooseAdminUser.create({
      username: defaultAdminUsername,
      fullName: 'Chief Election Administrator',
      email: 'admin@college.edu',
      role: 'super_admin',
      passwordHash: hashPassword(defaultAdminPassword),
      isActive: true,
    });
  }
};

const AdminUserRepository = {
  VALID_ROLES,
  hashPassword,
  verifyPassword,
  sanitizeAdmin,
  ensureSeedAdminInMongo,

  findByUsername: async (username) => {
    const cleanUsername = username.toLowerCase().trim();
    if (getIsConnected() && MongooseAdminUser) {
      await ensureSeedAdminInMongo();
      return await MongooseAdminUser.findOne({ username: cleanUsername });
    }
    return fallbackAdmins.get(cleanUsername) || null;
  },

  getAll: async () => {
    if (getIsConnected() && MongooseAdminUser) {
      await ensureSeedAdminInMongo();
      const docs = await MongooseAdminUser.find().sort({ createdAt: 1 });
      return docs.map(sanitizeAdmin);
    }
    return Array.from(fallbackAdmins.values()).map(sanitizeAdmin);
  },

  create: async ({ username, fullName, email = '', role = 'election_officer', password }) => {
    const cleanUsername = username.toLowerCase().trim();
    const record = {
      username: cleanUsername,
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      role,
      passwordHash: hashPassword(password),
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };

    if (getIsConnected() && MongooseAdminUser) {
      const created = await MongooseAdminUser.create(record);
      return sanitizeAdmin(created);
    }

    fallbackAdmins.set(cleanUsername, record);
    saveFallbackAdmins();
    return sanitizeAdmin(record);
  },

  updateByUsername: async (username, updates) => {
    const cleanUsername = username.toLowerCase().trim();
    const patch = { ...updates };
    if (patch.password) {
      patch.passwordHash = hashPassword(patch.password);
      delete patch.password;
    }

    if (getIsConnected() && MongooseAdminUser) {
      const updated = await MongooseAdminUser.findOneAndUpdate(
        { username: cleanUsername },
        patch,
        { new: true }
      );
      return sanitizeAdmin(updated);
    }

    const existing = fallbackAdmins.get(cleanUsername);
    if (!existing) return null;
    const updated = { ...existing, ...patch, username: cleanUsername };
    fallbackAdmins.set(cleanUsername, updated);
    saveFallbackAdmins();
    return sanitizeAdmin(updated);
  },

  deleteByUsername: async (username) => {
    const cleanUsername = username.toLowerCase().trim();
    if (getIsConnected() && MongooseAdminUser) {
      const deleted = await MongooseAdminUser.findOneAndDelete({ username: cleanUsername });
      return Boolean(deleted);
    }
    const deleted = fallbackAdmins.delete(cleanUsername);
    if (deleted) saveFallbackAdmins();
    return deleted;
  },

  countActiveSuperAdmins: async () => {
    if (getIsConnected() && MongooseAdminUser) {
      return await MongooseAdminUser.countDocuments({ role: 'super_admin', isActive: true });
    }
    let count = 0;
    for (const admin of fallbackAdmins.values()) {
      if (admin.role === 'super_admin' && admin.isActive) count += 1;
    }
    return count;
  },
};

module.exports = { MongooseAdminUser, AdminUserRepository };
