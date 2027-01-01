/**
 * Digital Signatures Module (ECDSA via Ethers.js v6 & MetaMask).
 * Uses replay-protected single-use challenge nonces bound to wallet, action, chainId, and electionId.
 */

const DigitalSignatures = (() => {
  async function requestChallenge({ walletAddress, action = "WALLET_AUTH", chainId = 31337, electionId = 1, payloadHash = null }) {
    const res = await fetch(`${API_BASE_URL}/auth/challenge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress, action, chainId, electionId, payloadHash }),
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.challenge) {
      throw new Error(data.message || "Failed to generate signing challenge.");
    }
    return data.challenge;
  }

  async function signChallenge(challenge) {
    const wallet = WalletManager.getState();
    if (!wallet.connected || !wallet.signer) {
      await WalletManager.connect();
    }
    const activeSigner = WalletManager.getState().signer;
    const signature = await activeSigner.signMessage(challenge.message);
    const recovered = ethers.verifyMessage(challenge.message, signature);
    if (recovered.toLowerCase() !== challenge.walletAddress.toLowerCase()) {
      throw new Error("Local signature verification mismatch.");
    }
    return signature;
  }

  async function verifyWalletWithBackend({ epic = null, electionId = 1 } = {}) {
    const connected = await WalletManager.connect();
    const challenge = await requestChallenge({
      walletAddress: connected.address,
      action: "WALLET_AUTH",
      chainId: connected.chainId,
      electionId,
    });
    const signature = await signChallenge(challenge);

    const headers = { "Content-Type": "application/json" };
    if (currentAuthToken) headers["Authorization"] = `Bearer ${currentAuthToken}`;

    const res = await fetch(`${API_BASE_URL}/auth/verify-wallet`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        walletAddress: connected.address,
        nonce: challenge.nonce,
        signature,
        chainId: connected.chainId,
        epic,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || "Wallet signature verification failed.");
    }
    return data;
  }

  async function signBallotEnvelopeHash({ electionId, ballotIntegrityHash }) {
    const connected = await WalletManager.connect();
    const challenge = await requestChallenge({
      walletAddress: connected.address,
      action: "BALLOT_SUBMIT",
      chainId: connected.chainId,
      electionId,
      payloadHash: ballotIntegrityHash,
    });
    const signature = await signChallenge(challenge);
    return {
      signatureNonce: challenge.nonce,
      signature,
      chainId: connected.chainId,
      walletAddress: connected.address,
    };
  }

  async function signAdminAction(action, electionId = null, payloadHash = null) {
    const connected = await WalletManager.connect();
    const challenge = await requestChallenge({
      walletAddress: connected.address,
      action,
      chainId: connected.chainId,
      electionId,
      payloadHash,
    });
    const signature = await signChallenge(challenge);
    return {
      walletAddress: connected.address,
      signatureNonce: challenge.nonce,
      walletSignature: signature,
      chainId: connected.chainId,
    };
  }

  return {
    requestChallenge,
    signChallenge,
    verifyWalletWithBackend,
    signBallotEnvelopeHash,
    signAdminAction,
  };
})();
