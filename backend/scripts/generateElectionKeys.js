/**
 * Standalone CLI utility to securely provision an RSA-OAEP-SHA256 election key pair.
 *
 * Usage:
 *   node scripts/generateElectionKeys.js <electionId> [passphrase]
 *
 * Outputs (in backend/keys/, gitignored):
 *   - election_<id>_public.pem     (safe to publish & store on-chain)
 *   - election_<id>_keystore.json  (private key encrypted at rest via AES-256-GCM + PBKDF2-SHA256)
 */
const fs = require('fs');
const path = require('path');
const cryptoService = require('../services/cryptoService');

const electionId = process.argv[2] || '1';
const passphrase = process.argv[3] || process.env.ELECTION_KEY_PASSPHRASE;

if (!passphrase || passphrase.length < 8) {
  console.error('Error: Provide a key protection passphrase of at least 8 characters.');
  console.error('Example: node scripts/generateElectionKeys.js 1 "StrongOfficerPass#2026"');
  process.exit(1);
}

const keysDir = path.join(__dirname, '..', 'keys');
fs.mkdirSync(keysDir, { recursive: true });

const keyPair = cryptoService.generateElectionKeyPair();
const encryptedKeystore = cryptoService.encryptPrivateKeyAtRest(keyPair.privateKeyPem, passphrase);

const pubPath = path.join(keysDir, `election_${electionId}_public.pem`);
const ksPath = path.join(keysDir, `election_${electionId}_keystore.json`);

fs.writeFileSync(pubPath, keyPair.publicKeyPem, { mode: 0o644 });
fs.writeFileSync(ksPath, JSON.stringify(encryptedKeystore, null, 2), { mode: 0o600 });

console.log(`Election #${electionId} RSA-OAEP-SHA256 key pair generated.`);
console.log(`Public Key Path   : ${pubPath}`);
console.log(`Public Key Hash   : ${keyPair.publicKeyHash}`);
console.log(`Encrypted Keystore: ${ksPath}`);
console.log('Private key is encrypted at rest with AES-256-GCM + PBKDF2-SHA256.');
