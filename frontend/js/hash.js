/**
 * SHA-256 Hashing & Integrity Verification Module (Web Crypto API).
 *
 * Uses domain separation and consistent UTF-8 encoding matching
 * `backend/services/cryptoService.js` byte-for-byte.
 */

const CryptoHash = (() => {
  const DOMAINS = Object.freeze({
    VOTER_CREDENTIAL: "VOTE_SYS_V1|VOTER_CRED|",
    VOTER_COMMITMENT: "VOTE_SYS_V1|VOTER_COMMITMENT|",
    BALLOT_INTEGRITY: "VOTE_SYS_V1|BALLOT_INTEGRITY|",
    ELECTION_RECORD: "VOTE_SYS_V1|ELECTION_RECORD|",
    PUBLIC_KEY_HASH: "VOTE_SYS_V1|PUBLIC_KEY|",
    RESULTS_RECORD: "VOTE_SYS_V1|RESULTS_RECORD|",
  });

  const encoder = new TextEncoder();

  function bytesToHex(buffer) {
    const bytes = new Uint8Array(buffer);
    let hex = "";
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex;
  }

  function bytesToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function generateRandomBytes(length = 32) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return bytes;
  }

  function generateRandomHex(byteLength = 16) {
    return bytesToHex(generateRandomBytes(byteLength));
  }

  async function sha256Hex(domain, payload) {
    const text = String(domain) + (typeof payload === "string" ? payload : JSON.stringify(payload));
    const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
    return bytesToHex(digest);
  }

  async function sha256Bytes32(domain, payload) {
    return "0x" + (await sha256Hex(domain, payload));
  }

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
    ].join("|");
  }

  async function computeBallotIntegrityHash(envelope) {
    const canonical = buildCanonicalBallotPayload(envelope);
    return await sha256Bytes32(DOMAINS.BALLOT_INTEGRITY, canonical);
  }

  async function verifyBallotIntegrityHash(envelope, expectedBytes32Hash) {
    if (!expectedBytes32Hash || typeof expectedBytes32Hash !== "string") {
      return { valid: false, recomputedHash: null };
    }
    const recomputedHash = await computeBallotIntegrityHash(envelope);
    const valid = recomputedHash.toLowerCase() === expectedBytes32Hash.trim().toLowerCase();
    return { valid, recomputedHash };
  }

  async function computePublicKeyHash(publicKeyPem) {
    return await sha256Bytes32(DOMAINS.PUBLIC_KEY_HASH, String(publicKeyPem).trim());
  }

  async function computeSaltedCredentialHash(epic, secret, saltHex = null) {
    const salt = saltHex || generateRandomHex(32);
    const normalized = `${String(epic).trim().toUpperCase()}|${String(secret).trim()}`;
    const hash = await sha256Hex(DOMAINS.VOTER_CREDENTIAL, `${salt}|${normalized}`);
    return { salt, hash };
  }

  return {
    DOMAINS,
    bytesToHex,
    bytesToBase64,
    base64ToBytes,
    generateRandomBytes,
    generateRandomHex,
    sha256Hex,
    sha256Bytes32,
    buildCanonicalBallotPayload,
    computeBallotIntegrityHash,
    verifyBallotIntegrityHash,
    computePublicKeyHash,
    computeSaltedCredentialHash,
  };
})();
