/**
 * Election Key Management Module (Web Crypto API).
 *
 * Handles:
 *   - Generating ephemeral random AES-256-GCM ballot keys
 *   - Importing published election RSA-OAEP-SHA256 public keys (SPKI PEM)
 *   - Wrapping AES-256 keys using the election public key
 *   - Importing an election private key (PKCS#8 PEM) strictly in ephemeral memory
 *     for authorized post-election tallying (NEVER persisted, NEVER hardcoded).
 */

const KeyManagement = (() => {
  const publicKeyCache = new Map(); // electionId -> { publicKeyPem, publicKeyHash, cryptoKey }

  function pemToArrayBuffer(pem, label) {
    const cleaned = String(pem)
      .replace(new RegExp(`-----BEGIN ${label}-----`, "g"), "")
      .replace(new RegExp(`-----END ${label}-----`, "g"), "")
      .replace(/\s+/g, "");
    return CryptoHash.base64ToBytes(cleaned).buffer;
  }

  async function generateAesKey() {
    return await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      true, // extractable only so it can be wrapped with the election RSA public key
      ["encrypt", "decrypt"]
    );
  }

  async function exportAesKeyRaw(aesKey) {
    return await crypto.subtle.exportKey("raw", aesKey);
  }

  async function importAesKeyRaw(rawKeyBytes) {
    return await crypto.subtle.importKey(
      "raw",
      rawKeyBytes,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
  }

  async function importElectionPublicKey(publicKeyPem) {
    const spkiBuffer = pemToArrayBuffer(publicKeyPem, "PUBLIC KEY");
    return await crypto.subtle.importKey(
      "spki",
      spkiBuffer,
      { name: "RSA-OAEP", hash: "SHA-256" },
      true,
      ["encrypt"]
    );
  }

  async function importElectionPrivateKey(privateKeyPem) {
    // Strictly kept in local function/closure memory only — NEVER stored in localStorage or sessionStorage
    const pkcs8Buffer = pemToArrayBuffer(privateKeyPem, "PRIVATE KEY");
    return await crypto.subtle.importKey(
      "pkcs8",
      pkcs8Buffer,
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["decrypt"]
    );
  }

  async function wrapAesKeyWithPublicKey(aesKey, rsaPublicKey) {
    const rawAesBytes = await exportAesKeyRaw(aesKey);
    const wrapped = await crypto.subtle.encrypt(
      { name: "RSA-OAEP" },
      rsaPublicKey,
      rawAesBytes
    );
    // Zero out raw key buffer immediately after wrapping
    new Uint8Array(rawAesBytes).fill(0);
    return CryptoHash.bytesToBase64(wrapped);
  }

  async function unwrapAesKeyWithPrivateKey(wrappedKeyBase64, rsaPrivateKey) {
    const wrappedBytes = CryptoHash.base64ToBytes(wrappedKeyBase64);
    const rawAesBuffer = await crypto.subtle.decrypt(
      { name: "RSA-OAEP" },
      rsaPrivateKey,
      wrappedBytes
    );
    if (rawAesBuffer.byteLength !== 32) {
      throw new Error(`Invalid unwrapped AES key length: expected 32 bytes, got ${rawAesBuffer.byteLength}`);
    }
    const aesKey = await importAesKeyRaw(rawAesBuffer);
    new Uint8Array(rawAesBuffer).fill(0);
    return aesKey;
  }

  /**
   * Fetches and caches the election RSA-OAEP-SHA256 public key from the backend/smart contract
   * and verifies its SHA-256 hash matches the on-chain `publicKeyHash`.
   */
  async function fetchElectionPublicKey(electionId = 1) {
    const key = String(electionId);
    if (publicKeyCache.has(key)) {
      return publicKeyCache.get(key);
    }

    const res = await fetch(`${API_BASE_URL}/elections/${electionId}/public-key`);
    const data = await res.json();
    if (!res.ok || !data.success || !data.publicKeyPem) {
      throw new Error(data.message || "Failed to retrieve election public key.");
    }

    const recomputedHash = await CryptoHash.computePublicKeyHash(data.publicKeyPem);
    if (recomputedHash.toLowerCase() !== String(data.publicKeyHash).toLowerCase()) {
      throw new Error("SECURITY ALERT: Election public key SHA-256 hash does not match on-chain commitment!");
    }

    const cryptoKey = await importElectionPublicKey(data.publicKeyPem);
    const entry = {
      electionId: Number(electionId),
      publicKeyPem: data.publicKeyPem,
      publicKeyHash: data.publicKeyHash,
      cryptoKey,
    };
    publicKeyCache.set(key, entry);
    return entry;
  }

  function clearPublicKeyCache() {
    publicKeyCache.clear();
  }

  return {
    generateAesKey,
    exportAesKeyRaw,
    importAesKeyRaw,
    importElectionPublicKey,
    importElectionPrivateKey,
    wrapAesKeyWithPublicKey,
    unwrapAesKeyWithPrivateKey,
    fetchElectionPublicKey,
    clearPublicKeyCache,
  };
})();
