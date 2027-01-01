const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Atomic JSON file-backed persistent store used automatically when MongoDB
 * is unavailable so student registrations, approvals, admin accounts, and
 * audit logs persist across restarts and are shared across all devices.
 *
 * Stored outside the workspace directory by default (`~/.blockchain-voting-system/store.json`)
 * so frontend dev servers (e.g. VS Code Live Server) never auto-reload the browser
 * when a student registers or an admin logs in.
 */

const LEGACY_STORE_PATH = path.join(__dirname, '..', 'data', 'store.json');
const DEFAULT_STORE_PATH = path.join(os.homedir(), '.blockchain-voting-system', 'store.json');
const STORE_PATH = process.env.PERSISTENT_STORE_PATH || DEFAULT_STORE_PATH;

function ensureDir() {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
}

function migrateLegacyStoreIfNeeded() {
  // Only migrate when using the default path (never interfere with explicit test paths)
  if (process.env.PERSISTENT_STORE_PATH) return;
  if (!fs.existsSync(STORE_PATH) && fs.existsSync(LEGACY_STORE_PATH)) {
    try {
      ensureDir();
      fs.copyFileSync(LEGACY_STORE_PATH, STORE_PATH);
      console.log(`[PersistentStore] Migrated existing data to ${STORE_PATH}`);
    } catch (err) {
      console.warn(`[PersistentStore] Legacy migration skipped: ${err.message}`);
    }
  }
}

function loadStore() {
  migrateLegacyStoreIfNeeded();
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { voters: {}, admins: {}, auditLogs: {}, candidates: {} };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      voters: parsed && typeof parsed.voters === 'object' ? parsed.voters : {},
      admins: parsed && typeof parsed.admins === 'object' ? parsed.admins : {},
      auditLogs: parsed && typeof parsed.auditLogs === 'object' ? parsed.auditLogs : {},
      candidates: parsed && typeof parsed.candidates === 'object' ? parsed.candidates : {},
    };
  } catch (err) {
    console.warn(`[PersistentStore] Failed to load ${STORE_PATH}: ${err.message}`);
    return { voters: {}, admins: {}, auditLogs: {} };
  }
}

function saveStore(data) {
  try {
    ensureDir();
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error(`[PersistentStore] Failed to persist ${STORE_PATH}: ${err.message}`);
  }
}

function readCollection(name) {
  const store = loadStore();
  return store[name] || {};
}

function writeCollection(name, mapOrObj) {
  const store = loadStore();
  store[name] = mapOrObj instanceof Map ? Object.fromEntries(mapOrObj.entries()) : mapOrObj;
  saveStore(store);
}

module.exports = {
  STORE_PATH,
  loadStore,
  saveStore,
  readCollection,
  writeCollection,
};
