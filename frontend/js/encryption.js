/**
 * AES-256-GCM Ballot Encryption Module (Web Crypto API).
 *
 * Implements standard hybrid encryption:
 *   1. Generate fresh random AES-256 key
 *   2. Generate fresh random 12-byte (96-bit) IV
 *   3. Encrypt ballot JSON with AES-256-GCM (128-bit auth tag + election AAD)
 *   4. Wrap the AES-256 key using the election RSA-OAEP-SHA256 public key
 *   5. Compute domain-separated SHA-256 ballot integrity hash
 */

const BallotEncryption = (() => {
  const encoder = new TextEncoder();
  const GCM_TAG_BYTES = 16; // 128-bit authentication tag

  async function encryptAesGcm(plaintext, aesKey, aadString = null) {
    const iv = CryptoHash.generateRandomBytes(12); // 96-bit random IV per operation
    const params = {
      name: "AES-GCM",
      iv,
      tagLength: GCM_TAG_BYTES * 8,
    };
    if (aadString) {
      params.additionalData = encoder.encode(String(aadString));
    }

    const encryptedBuffer = await crypto.subtle.encrypt(
      params,
      aesKey,
      encoder.encode(String(plaintext))
    );

    // Web Crypto appends the 16-byte authentication tag to the end of the ciphertext.
    // Split them explicitly so ciphertext and authTag are stored & audited separately.
    const combined = new Uint8Array(encryptedBuffer);
    const ciphertextBytes = combined.slice(0, combined.length - GCM_TAG_BYTES);
    const authTagBytes = combined.slice(combined.length - GCM_TAG_BYTES);

    return {
      ciphertextBase64: CryptoHash.bytesToBase64(ciphertextBytes),
      ivBase64: CryptoHash.bytesToBase64(iv),
      authTagBase64: CryptoHash.bytesToBase64(authTagBytes),
    };
  }

  /**
   * Produces a complete hybrid-encrypted ballot envelope ready for smart contract submission.
   */
  async function encryptBallotForElection({ electionId, candidateId, rsaPublicKey }) {
    const clientNonce = CryptoHash.generateRandomHex(16);
    const ballotObject = {
      electionId: Number(electionId),
      candidateId: Number(candidateId),
      nonce: clientNonce,
      createdAt: Math.floor(Date.now() / 1000),
    };

    const aad = `VOTE_SYS_V1|ELECTION:${Number(electionId)}`;
    const aesKey = await KeyManagement.generateAesKey();
    const { ciphertextBase64, ivBase64, authTagBase64 } = await encryptAesGcm(
      JSON.stringify(ballotObject),
      aesKey,
      aad
    );
    const wrappedKeyBase64 = await KeyManagement.wrapAesKeyWithPublicKey(aesKey, rsaPublicKey);

    const envelope = {
      electionId: Number(electionId),
      ciphertextBase64,
      ivBase64,
      authTagBase64,
      wrappedKeyBase64,
      clientNonce,
    };

    const ballotIntegrityHash = await CryptoHash.computeBallotIntegrityHash(envelope);

    return {
      ...envelope,
      ballotIntegrityHash,
    };
  }

  return {
    encryptAesGcm,
    encryptBallotForElection,
  };
})();
