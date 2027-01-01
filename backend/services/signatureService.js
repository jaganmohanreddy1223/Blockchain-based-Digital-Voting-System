const crypto = require('crypto');
const { ethers } = require('ethers');

/**
 * Digital Signature & Replay Protection Service (ECDSA via Ethers.js v6).
 *
 * Used for:
 *   1. MetaMask wallet ownership verification
 *   2. Administrative action authentication
 *   3. Ballot submission envelope authentication (hashes only, never plaintext choice)
 *
 * IMPORTANT: A wallet signature proves control of an Ethereum private key only.
 * It does NOT by itself prove real-world voter eligibility.
 */

const NONCE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const nonceStore = new Map(); // nonce -> { walletAddress, action, chainId, electionId, timestamp, expiresAt, message }

function normalizeAddress(addr) {
  if (!addr || !ethers.isAddress(addr)) return null;
  return ethers.getAddress(addr); // EIP-55 checksummed
}

/**
 * Prunes expired nonces periodically on demand.
 */
function pruneExpiredNonces() {
  const now = Date.now();
  for (const [nonce, entry] of nonceStore.entries()) {
    if (now > entry.expiresAt) {
      nonceStore.delete(nonce);
    }
  }
}

/**
 * Builds the canonical EIP-191 signable challenge message.
 * Matches frontend `frontend/js/signatures.js` exactly.
 */
function buildChallengeMessage({ action, walletAddress, nonce, chainId, electionId, timestamp, payloadHash }) {
  const lines = [
    'BLOCKCHAIN DIGITAL VOTING SYSTEM - SIGNED AUTHORIZATION',
    `Action: ${action}`,
    `Wallet: ${walletAddress}`,
    `ChainId: ${chainId}`,
    `ElectionId: ${electionId !== undefined && electionId !== null ? electionId : 'N/A'}`,
    `Timestamp: ${timestamp}`,
    `Nonce: ${nonce}`,
  ];
  if (payloadHash) {
    lines.push(`PayloadHash: ${payloadHash}`);
  }
  lines.push('Notice: Wallet signature proves key ownership only, not real-world eligibility.');
  return lines.join('\n');
}

/**
 * Issues a single-use cryptographic challenge nonce bound to wallet, action, chain, and election.
 */
function issueChallenge({ walletAddress, action = 'WALLET_AUTH', chainId = 31337, electionId = null, payloadHash = null }) {
  pruneExpiredNonces();
  const normalized = normalizeAddress(walletAddress);
  if (!normalized) {
    throw new Error('Invalid Ethereum wallet address.');
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const timestamp = Math.floor(Date.now() / 1000);
  const expiresAt = Date.now() + NONCE_TTL_MS;

  const message = buildChallengeMessage({
    action,
    walletAddress: normalized,
    nonce,
    chainId: Number(chainId),
    electionId,
    timestamp,
    payloadHash,
  });

  nonceStore.set(nonce, {
    walletAddress: normalized,
    action,
    chainId: Number(chainId),
    electionId,
    timestamp,
    expiresAt,
    payloadHash,
    message,
    used: false,
  });

  return {
    nonce,
    message,
    walletAddress: normalized,
    action,
    chainId: Number(chainId),
    electionId,
    timestamp,
    expiresInSeconds: Math.floor(NONCE_TTL_MS / 1000),
  };
}

/**
 * Verifies an ECDSA signature against a previously issued single-use challenge nonce.
 * Rejects expired, unknown, already-consumed (replay), mismatched-address, or forged signatures.
 */
function verifyAndConsumeChallenge({ walletAddress, nonce, signature, expectedAction = null, expectedChainId = null, expectedPayloadHash = null }) {
  pruneExpiredNonces();
  const normalized = normalizeAddress(walletAddress);
  if (!normalized) {
    return { valid: false, reason: 'Invalid Ethereum wallet address.' };
  }
  if (!nonce || typeof nonce !== 'string') {
    return { valid: false, reason: 'Missing challenge nonce.' };
  }
  if (!signature || typeof signature !== 'string') {
    return { valid: false, reason: 'Missing digital signature.' };
  }

  const entry = nonceStore.get(nonce);
  if (!entry) {
    return { valid: false, reason: 'Challenge nonce not found or expired. Please request a new challenge.' };
  }
  if (entry.used) {
    nonceStore.delete(nonce);
    return { valid: false, reason: 'Replay detected: challenge nonce has already been used.' };
  }
  if (Date.now() > entry.expiresAt) {
    nonceStore.delete(nonce);
    return { valid: false, reason: 'Challenge nonce expired. Please sign a fresh challenge.' };
  }
  if (entry.walletAddress.toLowerCase() !== normalized.toLowerCase()) {
    return { valid: false, reason: 'Wallet address does not match challenge recipient.' };
  }
  if (expectedAction && entry.action !== expectedAction) {
    return { valid: false, reason: `Invalid signature action: expected ${expectedAction}.` };
  }
  if (expectedChainId !== null && Number(entry.chainId) !== Number(expectedChainId)) {
    return { valid: false, reason: `Chain ID mismatch: expected ${expectedChainId}, signed for ${entry.chainId}.` };
  }
  if (expectedPayloadHash && entry.payloadHash && entry.payloadHash.toLowerCase() !== expectedPayloadHash.toLowerCase()) {
    return { valid: false, reason: 'Signed payload hash does not match submitted payload.' };
  }

  let recoveredAddress;
  try {
    recoveredAddress = ethers.verifyMessage(entry.message, signature);
  } catch (err) {
    return { valid: false, reason: 'Malformed cryptographic signature.' };
  }

  if (recoveredAddress.toLowerCase() !== normalized.toLowerCase()) {
    return { valid: false, reason: 'Signature verification failed: signer does not match wallet address.' };
  }

  // Consume nonce immediately (single-use prevents replay attacks)
  entry.used = true;
  nonceStore.delete(nonce);

  return {
    valid: true,
    walletAddress: normalized,
    action: entry.action,
    chainId: entry.chainId,
    electionId: entry.electionId,
    timestamp: entry.timestamp,
    payloadHash: entry.payloadHash,
  };
}

/**
 * Stateless helper to verify an arbitrary signed message matches an expected address.
 */
function verifyMessageSignature(message, signature, expectedAddress) {
  const normalized = normalizeAddress(expectedAddress);
  if (!normalized || !message || !signature) return false;
  try {
    const recovered = ethers.verifyMessage(message, signature);
    return recovered.toLowerCase() === normalized.toLowerCase();
  } catch {
    return false;
  }
}

module.exports = {
  NONCE_TTL_MS,
  normalizeAddress,
  buildChallengeMessage,
  issueChallenge,
  verifyAndConsumeChallenge,
  verifyMessageSignature,
};
