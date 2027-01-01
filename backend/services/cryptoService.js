const crypto = require('crypto');

/**
 * Cryptographic Service for Blockchain-Based Digital Voting System.
 *
 * Strictly implements ONLY the approved cryptographic mechanisms:
 *   1. SHA-256 hashing (with random salts and domain separation)
 *   2. AES-256-GCM authenticated encryption
 *   3. Public-key cryptography (RSA-OAEP with SHA-256)
 *   4. Digital signatures (handled via Ethers.js ECDSA in signatureService.js)
 *
 * Uses Node.js built-in `crypto` (OpenSSL-backed). Zero custom crypto algorithms.
 */

const DOMAINS = Object.freeze({
  VOTER_CREDENTIAL: 'VOTE_SYS_V1|VOTER_CRED|',
  VOTER_COMMITMENT: 'VOTE_SYS_V1|VOTER_COMMITMENT|',
  VOTER_LOOKUP: 'VOTE_SYS_V1|VOTER_LOOKUP|',
  BALLOT_INTEGRITY: 'VOTE_SYS_V1|BALLOT_INTEGRITY|',
  ELECTION_RECORD: 'VOTE_SYS_V1|ELECTION_RECORD|',
  PUBLIC_KEY_HASH: 'VOTE_SYS_V1|PUBLIC_KEY|',
  CANDIDATE_META: 'VOTE_SYS_V1|CANDIDATE_META|',
  RESULTS_RECORD: 'VOTE_SYS_V1|RESULTS_RECORD|',
  KEYSTORE_WRAP: 'VOTE_SYS_V1|KEYSTORE_WRAP|',
});

const AES_ALGORITHM = 'aes-256-gcm';
const AES_KEY_BYTES = 32; // 256 bits
const AES_IV_BYTES = 12; // 96 bits (recommended for GCM)
const AES_AUTH_TAG_BYTES = 16; // 128 bits
const RSA_MODULUS_LENGTH = 2048;

/**
 * Generates a cryptographically secure random hex string.
 */
function generateRandomHex(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('hex');
}

/**
 * Computes a domain-separated SHA-256 digest (hex string, 64 chars).
 */
function sha256Hex(domain, payload) {
  const hash = crypto.createHash('sha256');
  hash.update(String(domain), 'utf8');
  hash.update(typeof payload === 'string' ? payload : JSON.stringify(payload), 'utf8');
  return hash.digest('hex');
}

/**
 * Returns a 0x-prefixed bytes32 hex digest suitable for Solidity bytes32.
 */
function sha256Bytes32(domain, payload) {
  return '0x' + sha256Hex(domain, payload);
}

/**
 * Canonical deterministic string serialization for ballot integrity hashing.
 * Matches frontend `frontend/js/hash.js` byte-for-byte.
 */
function buildCanonicalBallotPayload({
  electionId,
  ciphertextBase64,
  ivBase64,
  authTagBase64,
  wrappedKeyBase64,
  clientNonce,
}) {
  return [
    String(electionId),
    String(ciphertextBase64),
    String(ivBase64),
    String(authTagBase64),
    String(wrappedKeyBase64),
    String(clientNonce),
  ].join('|');
}

/**
 * Generates a salted SHA-256 hash of sensitive voter credentials.
 * Never store plaintext credentials alongside the returned hash.
 */
function hashVoterCredential(epic, credentialSecret, saltHex = null) {
  const salt = saltHex || generateRandomHex(32);
  const normalized = `${String(epic).trim().toUpperCase()}|${String(credentialSecret).trim()}`;
  const hash = sha256Hex(DOMAINS.VOTER_CREDENTIAL, `${salt}|${normalized}`);
  return { salt, hash };
}

/**
 * Verifies a voter credential against its stored salted SHA-256 hash using constant-time comparison.
 */
function verifyVoterCredential(epic, credentialSecret, saltHex, expectedHashHex) {
  if (!saltHex || !expectedHashHex) return false;
  const { hash } = hashVoterCredential(epic, credentialSecret, saltHex);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Generates a domain-separated SHA-256 commitment (bytes32) for on-chain registration
 * using a random voter identifier and a random salt. No PII is included.
 */
function createVoterCommitment(electionId, randomVoterId, commitmentSalt = null) {
  const salt = commitmentSalt || generateRandomHex(32);
  const payload = `${String(electionId)}|${String(randomVoterId)}|${salt}`;
  const commitment = sha256Bytes32(DOMAINS.VOTER_COMMITMENT, payload);
  return { salt, commitment };
}

/**
 * Computes the ballot integrity hash (bytes32) over an encrypted ballot envelope.
 */
function computeBallotIntegrityHash(ballotEnvelope) {
  const canonical = buildCanonicalBallotPayload(ballotEnvelope);
  return sha256Bytes32(DOMAINS.BALLOT_INTEGRITY, canonical);
}

/**
 * Verifies a ballot's integrity hash matches the canonical encrypted ballot envelope.
 */
function verifyBallotIntegrityHash(ballotEnvelope, expectedBytes32Hash) {
  if (!expectedBytes32Hash || typeof expectedBytes32Hash !== 'string') return false;
  const computed = computeBallotIntegrityHash(ballotEnvelope);
  const cleanExpected = expectedBytes32Hash.toLowerCase();
  const cleanComputed = computed.toLowerCase();
  const a = Buffer.from(cleanComputed.replace(/^0x/, ''), 'hex');
  const b = Buffer.from(cleanExpected.replace(/^0x/, ''), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Computes a domain-separated SHA-256 hash of an election configuration record.
 */
function computeElectionRecordHash({ electionId, title, startTime, endTime, publicKeyHash }) {
  const canonical = [
    String(electionId),
    String(title).trim(),
    String(startTime),
    String(endTime),
    String(publicKeyHash).toLowerCase(),
  ].join('|');
  return sha256Bytes32(DOMAINS.ELECTION_RECORD, canonical);
}

/**
 * Computes a domain-separated SHA-256 hash of a public key PEM.
 */
function computePublicKeyHash(publicKeyPem) {
  return sha256Bytes32(DOMAINS.PUBLIC_KEY_HASH, String(publicKeyPem).trim());
}

/**
 * Computes a domain-separated SHA-256 hash of candidate metadata.
 */
function computeCandidateMetadataHash({ name, party, symbol, city }) {
  const canonical = [
    String(name || '').trim(),
    String(party || '').trim(),
    String(symbol || '').trim(),
    String(city || '').trim(),
  ].join('|');
  return sha256Bytes32(DOMAINS.CANDIDATE_META, canonical);
}

/**
 * Computes a domain-separated SHA-256 hash of finalized election tally results.
 */
function computeResultsRecordHash({ electionId, candidateIds, voteCounts, totalAccepted, totalValid, totalRejected }) {
  const canonical = [
    String(electionId),
    JSON.stringify(candidateIds.map(Number)),
    JSON.stringify(voteCounts.map(Number)),
    String(totalAccepted),
    String(totalValid),
    String(totalRejected),
  ].join('|');
  return sha256Bytes32(DOMAINS.RESULTS_RECORD, canonical);
}

/**
 * Encrypts plaintext using AES-256-GCM with a random 12-byte IV.
 * Returns raw AES key (optional), base64 ciphertext, IV, and 16-byte authentication tag.
 */
function encryptAesGcm(plaintext, keyBuffer = null, aadString = null) {
  const key = keyBuffer ? Buffer.from(keyBuffer) : crypto.randomBytes(AES_KEY_BYTES);
  if (key.length !== AES_KEY_BYTES) {
    throw new Error(`AES-256-GCM requires a ${AES_KEY_BYTES}-byte key.`);
  }
  const iv = crypto.randomBytes(AES_IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv, {
    authTagLength: AES_AUTH_TAG_BYTES,
  });

  if (aadString) {
    cipher.setAAD(Buffer.from(String(aadString), 'utf8'));
  }

  const input = Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(String(plaintext), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(input), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    key,
    ciphertextBase64: ciphertext.toString('base64'),
    ivBase64: iv.toString('base64'),
    authTagBase64: authTag.toString('base64'),
  };
}

/**
 * Decrypts AES-256-GCM ciphertext and strictly validates the authentication tag.
 * Throws if ciphertext, IV, auth tag, key, or AAD is corrupted or wrong.
 */
function decryptAesGcm({ ciphertextBase64, ivBase64, authTagBase64 }, keyBuffer, aadString = null) {
  const key = Buffer.from(keyBuffer);
  if (key.length !== AES_KEY_BYTES) {
    throw new Error(`AES-256-GCM requires a ${AES_KEY_BYTES}-byte key.`);
  }
  const iv = Buffer.from(ivBase64, 'base64');
  if (iv.length !== AES_IV_BYTES) {
    throw new Error(`Invalid AES-GCM IV length: expected ${AES_IV_BYTES} bytes, got ${iv.length}.`);
  }
  const authTag = Buffer.from(authTagBase64, 'base64');
  if (authTag.length !== AES_AUTH_TAG_BYTES) {
    throw new Error(`Invalid AES-GCM auth tag length: expected ${AES_AUTH_TAG_BYTES} bytes, got ${authTag.length}.`);
  }
  const ciphertext = Buffer.from(ciphertextBase64, 'base64');

  const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, iv, {
    authTagLength: AES_AUTH_TAG_BYTES,
  });
  decipher.setAuthTag(authTag);
  if (aadString) {
    decipher.setAAD(Buffer.from(String(aadString), 'utf8'));
  }

  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}

/**
 * Generates an RSA-OAEP (SHA-256) election public/private key pair in SPKI / PKCS#8 PEM format.
 * Compatible with Web Crypto API RSA-OAEP SHA-256.
 */
function generateElectionKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: RSA_MODULUS_LENGTH,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });

  return {
    publicKeyPem: publicKey,
    privateKeyPem: privateKey,
    publicKeyHash: computePublicKeyHash(publicKey),
  };
}

/**
 * Wraps (encrypts) an AES-256 key buffer using the election RSA-OAEP-SHA256 public key.
 */
function wrapAesKeyWithPublicKey(aesKeyBuffer, publicKeyPem) {
  const wrapped = crypto.publicEncrypt(
    {
      key: publicKeyPem,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    Buffer.from(aesKeyBuffer)
  );
  return wrapped.toString('base64');
}

/**
 * Unwraps (decrypts) an AES-256 key using the election RSA-OAEP-SHA256 private key.
 */
function unwrapAesKeyWithPrivateKey(wrappedKeyBase64, privateKeyPem) {
  const wrappedBuf = Buffer.from(wrappedKeyBase64, 'base64');
  const unwrapped = crypto.privateDecrypt(
    {
      key: privateKeyPem,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    wrappedBuf
  );
  if (unwrapped.length !== AES_KEY_BYTES) {
    throw new Error(`Unwrapped AES key has invalid length: ${unwrapped.length}`);
  }
  return unwrapped;
}

/**
 * Full hybrid ballot encryption:
 *   1. Generate random AES-256 key
 *   2. Encrypt ballot JSON using AES-256-GCM (with election AAD)
 *   3. Wrap AES key with election RSA-OAEP-SHA256 public key
 *   4. Compute SHA-256 ballot integrity hash
 */
function hybridEncryptBallot({ electionId, candidateId, clientNonce = null }, publicKeyPem) {
  const nonce = clientNonce || generateRandomHex(16);
  const ballotPayload = JSON.stringify({
    electionId: Number(electionId),
    candidateId: Number(candidateId),
    nonce,
    createdAt: Math.floor(Date.now() / 1000),
  });
  const aad = `VOTE_SYS_V1|ELECTION:${Number(electionId)}`;
  const { key, ciphertextBase64, ivBase64, authTagBase64 } = encryptAesGcm(ballotPayload, null, aad);
  const wrappedKeyBase64 = wrapAesKeyWithPublicKey(key, publicKeyPem);

  const envelope = {
    electionId: Number(electionId),
    ciphertextBase64,
    ivBase64,
    authTagBase64,
    wrappedKeyBase64,
    clientNonce: nonce,
  };
  const ballotIntegrityHash = computeBallotIntegrityHash(envelope);

  return {
    ...envelope,
    ballotIntegrityHash,
  };
}

/**
 * Full hybrid ballot decryption & verification:
 *   1. Verify SHA-256 ballot integrity hash
 *   2. Unwrap AES-256 key with RSA-OAEP-SHA256 private key
 *   3. Decrypt ballot JSON with AES-256-GCM (validates auth tag + AAD)
 */
function hybridDecryptBallot(envelope, privateKeyPem) {
  if (envelope.ballotIntegrityHash) {
    const intact = verifyBallotIntegrityHash(envelope, envelope.ballotIntegrityHash);
    if (!intact) {
      throw new Error('Ballot integrity hash verification failed: encrypted ballot may have been tampered with.');
    }
  }
  const aesKey = unwrapAesKeyWithPrivateKey(envelope.wrappedKeyBase64, privateKeyPem);
  const aad = `VOTE_SYS_V1|ELECTION:${Number(envelope.electionId)}`;
  const plaintext = decryptAesGcm(
    {
      ciphertextBase64: envelope.ciphertextBase64,
      ivBase64: envelope.ivBase64,
      authTagBase64: envelope.authTagBase64,
    },
    aesKey,
    aad
  );
  const parsed = JSON.parse(plaintext);
  if (Number(parsed.electionId) !== Number(envelope.electionId)) {
    throw new Error('Ballot electionId mismatch after decryption.');
  }
  return parsed;
}

/**
 * Encrypts a sensitive key string (such as an election private key) at rest using
 * AES-256-GCM with a key derived from an officer passphrase via PBKDF2-SHA256.
 */
function encryptPrivateKeyAtRest(privateKeyPem, passphrase) {
  if (!passphrase || String(passphrase).length < 8) {
    throw new Error('Key protection passphrase must be at least 8 characters.');
  }
  const salt = crypto.randomBytes(16);
  const iterations = 100000;
  const derivedKey = crypto.pbkdf2Sync(String(passphrase), salt, iterations, AES_KEY_BYTES, 'sha256');
  const encrypted = encryptAesGcm(privateKeyPem, derivedKey, DOMAINS.KEYSTORE_WRAP);
  return {
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations,
    saltBase64: salt.toString('base64'),
    ivBase64: encrypted.ivBase64,
    authTagBase64: encrypted.authTagBase64,
    ciphertextBase64: encrypted.ciphertextBase64,
  };
}

/**
 * Decrypts a passphrase-protected private key keystore bundle.
 */
function decryptPrivateKeyAtRest(keystore, passphrase) {
  const salt = Buffer.from(keystore.saltBase64, 'base64');
  const derivedKey = crypto.pbkdf2Sync(
    String(passphrase),
    salt,
    keystore.iterations || 100000,
    AES_KEY_BYTES,
    'sha256'
  );
  return decryptAesGcm(
    {
      ciphertextBase64: keystore.ciphertextBase64,
      ivBase64: keystore.ivBase64,
      authTagBase64: keystore.authTagBase64,
    },
    derivedKey,
    DOMAINS.KEYSTORE_WRAP
  );
}

/**
 * Checks whether a SHA-256 / bytes32 hex string is properly formatted.
 */
function isValidBytes32(hexStr) {
  return typeof hexStr === 'string' && /^0x[0-9a-fA-F]{64}$/.test(hexStr);
}

module.exports = {
  DOMAINS,
  AES_KEY_BYTES,
  AES_IV_BYTES,
  AES_AUTH_TAG_BYTES,
  generateRandomHex,
  sha256Hex,
  sha256Bytes32,
  buildCanonicalBallotPayload,
  hashVoterCredential,
  verifyVoterCredential,
  createVoterCommitment,
  computeBallotIntegrityHash,
  verifyBallotIntegrityHash,
  computeElectionRecordHash,
  computePublicKeyHash,
  computeCandidateMetadataHash,
  computeResultsRecordHash,
  encryptAesGcm,
  decryptAesGcm,
  generateElectionKeyPair,
  wrapAesKeyWithPublicKey,
  unwrapAesKeyWithPrivateKey,
  hybridEncryptBallot,
  hybridDecryptBallot,
  encryptPrivateKeyAtRest,
  decryptPrivateKeyAtRest,
  isValidBytes32,
};
