const fs = require('fs');
const path = require('path');
const cryptoService = require('../services/cryptoService');

const KEYS_DIR = path.join(__dirname, '..', 'keys');

/**
 * Manages election RSA-OAEP-SHA256 public keys and passphrase-protected private keystores.
 * Private keys are NEVER returned by any API endpoint and NEVER written to frontend/ or on-chain.
 */
const ElectionKeyRepository = {
  getPublicKeyPem: (electionId) => {
    const pubPath = path.join(KEYS_DIR, `election_${electionId}_public.pem`);
    if (fs.existsSync(pubPath)) {
      return fs.readFileSync(pubPath, 'utf8');
    }
    return null;
  },

  saveKeyPair: (electionId, publicKeyPem, privateKeyPem, passphrase) => {
    fs.mkdirSync(KEYS_DIR, { recursive: true });
    const pubPath = path.join(KEYS_DIR, `election_${electionId}_public.pem`);
    fs.writeFileSync(pubPath, publicKeyPem, { mode: 0o644 });

    let keystoreSaved = false;
    if (passphrase && passphrase.length >= 8 && privateKeyPem) {
      const ksPath = path.join(KEYS_DIR, `election_${electionId}_keystore.json`);
      const encryptedKeystore = cryptoService.encryptPrivateKeyAtRest(privateKeyPem, passphrase);
      fs.writeFileSync(ksPath, JSON.stringify(encryptedKeystore, null, 2), { mode: 0o600 });
      keystoreSaved = true;
    }

    return {
      publicKeyPath: pubPath,
      publicKeyHash: cryptoService.computePublicKeyHash(publicKeyPem),
      keystoreSaved,
    };
  },

  hasEncryptedKeystore: (electionId) => {
    const envKey = process.env[`ELECTION_${electionId}_KEYSTORE_JSON`];
    if (envKey && envKey.trim()) return true;
    const ksPath = path.join(KEYS_DIR, `election_${electionId}_keystore.json`);
    return fs.existsSync(ksPath);
  },

  unlockPrivateKey: (electionId, passphrase) => {
    const envKey = process.env[`ELECTION_${electionId}_KEYSTORE_JSON`];
    if (envKey && envKey.trim()) {
      const keystore = JSON.parse(envKey);
      return cryptoService.decryptPrivateKeyAtRest(keystore, passphrase);
    }
    const ksPath = path.join(KEYS_DIR, `election_${electionId}_keystore.json`);
    if (!fs.existsSync(ksPath)) {
      throw new Error(`No protected keystore found for Election #${electionId}. Provide the election private key PEM manually in the Tally Ceremony.`);
    }
    const keystore = JSON.parse(fs.readFileSync(ksPath, 'utf8'));
    return cryptoService.decryptPrivateKeyAtRest(keystore, passphrase);
  },
};

module.exports = ElectionKeyRepository;
