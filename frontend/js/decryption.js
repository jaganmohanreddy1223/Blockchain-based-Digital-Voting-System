/**
 * AES-256-GCM Decryption & Authorized Tally Ceremony Module (Web Crypto API).
 *
 * Strictly validates:
 *   1. SHA-256 ballot integrity hash
 *   2. RSA-OAEP-SHA256 AES key unwrapping
 *   3. AES-256-GCM 128-bit authentication tag & AAD binding
 *
 * Any modification to ciphertext, IV, auth tag, wrapped key, or electionId causes rejection.
 */

const BallotDecryption = (() => {
  const decoder = new TextDecoder();

  async function decryptAesGcm({ ciphertextBase64, ivBase64, authTagBase64 }, aesKey, aadString = null) {
    const ciphertextBytes = CryptoHash.base64ToBytes(ciphertextBase64);
    const ivBytes = CryptoHash.base64ToBytes(ivBase64);
    const authTagBytes = CryptoHash.base64ToBytes(authTagBase64);

    if (ivBytes.length !== 12) {
      throw new Error(`Invalid AES-GCM IV length: expected 12 bytes, got ${ivBytes.length}.`);
    }
    if (authTagBytes.length !== 16) {
      throw new Error(`Invalid AES-GCM auth tag length: expected 16 bytes, got ${authTagBytes.length}.`);
    }

    // Recombine ciphertext || authTag for Web Crypto SubtleCrypto.decrypt
    const combined = new Uint8Array(ciphertextBytes.length + authTagBytes.length);
    combined.set(ciphertextBytes, 0);
    combined.set(authTagBytes, ciphertextBytes.length);

    const params = {
      name: "AES-GCM",
      iv: ivBytes,
      tagLength: 128,
    };
    if (aadString) {
      params.additionalData = new TextEncoder().encode(String(aadString));
    }

    const plaintextBuffer = await crypto.subtle.decrypt(params, aesKey, combined);
    return decoder.decode(plaintextBuffer);
  }

  async function decryptBallotEnvelope(envelope, rsaPrivateKey) {
    const { valid, recomputedHash } = await CryptoHash.verifyBallotIntegrityHash(
      envelope,
      envelope.ballotIntegrityHash
    );
    if (!valid) {
      throw new Error(`Integrity hash mismatch (expected ${envelope.ballotIntegrityHash}, got ${recomputedHash}).`);
    }

    const aesKey = await KeyManagement.unwrapAesKeyWithPrivateKey(
      envelope.wrappedKeyBase64,
      rsaPrivateKey
    );
    const aad = `VOTE_SYS_V1|ELECTION:${Number(envelope.electionId)}`;
    const plaintext = await decryptAesGcm(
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
      throw new Error("Decrypted ballot electionId does not match envelope.");
    }
    return parsed;
  }

  /**
   * Performs the entire decryption & tallying process locally inside the authorized
   * custodian's browser so the election private key NEVER leaves their device.
   */
  async function tallyBallotsLocally(electionId, ballots, candidates, privateKeyPem) {
    const rsaPrivateKey = await KeyManagement.importElectionPrivateKey(privateKeyPem);
    const candidateIds = candidates.map((c) => Number(c.id));
    const counts = new Map(candidateIds.map((id) => [id, 0]));
    let totalValidBallots = 0;
    let totalRejectedBallots = 0;
    const rejected = [];

    for (const b of ballots) {
      try {
        const envelope = {
          electionId: Number(b.electionId ?? electionId),
          ciphertextBase64: b.encryptedBallot,
          ivBase64: b.iv,
          authTagBase64: b.authTag,
          wrappedKeyBase64: b.wrappedAesKey,
          clientNonce: b.clientNonce,
          ballotIntegrityHash: b.ballotIntegrityHash,
        };
        const decoded = await decryptBallotEnvelope(envelope, rsaPrivateKey);
        const cId = Number(decoded.candidateId);
        if (!counts.has(cId)) {
          throw new Error(`Invalid candidate ID ${cId} in decrypted ballot.`);
        }
        counts.set(cId, counts.get(cId) + 1);
        totalValidBallots += 1;
      } catch (err) {
        totalRejectedBallots += 1;
        rejected.push({
          ballotIndex: b.ballotIndex,
          reason: err.message,
        });
      }
    }

    return {
      candidateIds,
      voteCounts: candidateIds.map((id) => counts.get(id) || 0),
      totalAcceptedBallots: ballots.length,
      totalValidBallots,
      totalRejectedBallots,
      rejected,
    };
  }

  return {
    decryptAesGcm,
    decryptBallotEnvelope,
    tallyBallotsLocally,
  };
})();
