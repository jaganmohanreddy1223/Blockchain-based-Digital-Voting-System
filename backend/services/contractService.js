const { ethers } = require('ethers');
const {
  getReadContract,
  getWriteContract,
  getProvider,
  getIsLiveBlockchain,
  getNetworkInfo,
} = require('../config/blockchain');
const cryptoService = require('./cryptoService');

const STATUS_NAMES = ['Created', 'Active', 'Closed', 'Tallied'];

class BlockchainUnavailableError extends Error {
  constructor(message = 'Blockchain node or deployed DigitalBallot contract is unavailable. Start Hardhat node and deploy the contract first.') {
    super(message);
    this.name = 'BlockchainUnavailableError';
    this.statusCode = 503;
  }
}

function requireReadContract() {
  const c = getReadContract();
  if (!getIsLiveBlockchain() || !c) {
    throw new BlockchainUnavailableError();
  }
  return c;
}

function requireWriteContract() {
  const c = getWriteContract();
  if (!getIsLiveBlockchain() || !c) {
    throw new BlockchainUnavailableError(
      'Backend authority signer not configured. Set RPC_URL, CONTRACT_ADDRESS, and RELAYER_PRIVATE_KEY in backend/.env, or submit this transaction directly via MetaMask.'
    );
  }
  return c;
}

function formatElection(e, effectiveStatus = null) {
  const statusIdx = effectiveStatus !== null ? Number(effectiveStatus) : Number(e.status);
  return {
    id: Number(e.id),
    title: e.title,
    electionRecordHash: e.electionRecordHash,
    publicKeyPem: e.publicKeyPem,
    publicKeyHash: e.publicKeyHash,
    startTime: Number(e.startTime),
    endTime: Number(e.endTime),
    statusCode: statusIdx,
    status: STATUS_NAMES[statusIdx] || 'Unknown',
    rawStatus: STATUS_NAMES[Number(e.status)] || 'Unknown',
    acceptedBallots: Number(e.acceptedBallots),
    createdBy: e.createdBy,
    createdAt: Number(e.createdAt),
  };
}

const ContractService = {
  BlockchainUnavailableError,
  STATUS_NAMES,

  getNetworkInfo: async () => {
    const info = getNetworkInfo();
    if (getIsLiveBlockchain() && getProvider()) {
      try {
        const blockNumber = await getProvider().getBlockNumber();
        return { ...info, blockNumber };
      } catch (err) {
        return { ...info, error: err.message };
      }
    }
    return info;
  },

  isReady: () => getIsLiveBlockchain(),
  hasWriteSigner: () => Boolean(getWriteContract()),

  getElectionCount: async () => {
    const c = requireReadContract();
    return Number(await c.getElectionCount());
  },

  getElection: async (electionId) => {
    const c = requireReadContract();
    const [e, effective] = await Promise.all([
      c.getElection(Number(electionId)),
      c.getEffectiveStatus(Number(electionId)),
    ]);
    return formatElection(e, effective);
  },

  getAllElections: async () => {
    const c = requireReadContract();
    const count = Number(await c.getElectionCount());
    const list = [];
    for (let id = 1; id <= count; id++) {
      const [e, effective] = await Promise.all([
        c.getElection(id),
        c.getEffectiveStatus(id),
      ]);
      list.push(formatElection(e, effective));
    }
    return list;
  },

  getCandidates: async (electionId) => {
    const c = requireReadContract();
    const rows = await c.getCandidates(Number(electionId));
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      party: row.party,
      symbol: row.symbol,
      metadataHash: row.metadataHash,
      exists: Boolean(row.exists),
    }));
  },

  getVoterStatus: async (electionId, voterWallet) => {
    const c = requireReadContract();
    if (!voterWallet || !ethers.isAddress(voterWallet)) {
      return { eligible: false, voted: false, commitment: ethers.ZeroHash };
    }
    const [eligible, voted, commitment] = await c.getVoterStatus(Number(electionId), voterWallet);
    return {
      eligible: Boolean(eligible),
      voted: Boolean(voted),
      commitment,
    };
  },

  createElection: async ({ title, publicKeyPem, publicKeyHash, startTime, endTime }) => {
    const c = requireWriteContract();
    const nextId = Number(await c.nextElectionId());
    const recordHash = cryptoService.computeElectionRecordHash({
      electionId: nextId,
      title,
      startTime: Number(startTime),
      endTime: Number(endTime),
      publicKeyHash,
    });
    const tx = await c.createElection(
      title,
      recordHash,
      publicKeyPem,
      publicKeyHash,
      Number(startTime),
      Number(endTime)
    );
    const receipt = await tx.wait();
    return {
      electionId: nextId,
      electionRecordHash: recordHash,
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
    };
  },

  updateElectionConfig: async ({ electionId, title, startTime, endTime, publicKeyHash }) => {
    const c = requireWriteContract();
    const recordHash = cryptoService.computeElectionRecordHash({
      electionId: Number(electionId),
      title,
      startTime: Number(startTime),
      endTime: Number(endTime),
      publicKeyHash,
    });
    const tx = await c.updateElectionConfig(
      Number(electionId),
      title,
      recordHash,
      Number(startTime),
      Number(endTime)
    );
    const receipt = await tx.wait();
    return {
      electionRecordHash: recordHash,
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
    };
  },

  addCandidate: async ({ electionId, candidateId, name, party, symbol, city = '' }) => {
    const c = requireWriteContract();
    const metadataHash = cryptoService.computeCandidateMetadataHash({ name, party, symbol, city });
    const tx = await c.addCandidate(
      Number(electionId),
      Number(candidateId),
      name,
      party,
      symbol,
      metadataHash
    );
    const receipt = await tx.wait();
    return {
      metadataHash,
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
    };
  },

  updateCandidate: async ({ electionId, candidateId, name, party, symbol, city = '' }) => {
    const c = requireWriteContract();
    const metadataHash = cryptoService.computeCandidateMetadataHash({ name, party, symbol, city });
    const tx = await c.updateCandidate(
      Number(electionId),
      Number(candidateId),
      name,
      party,
      symbol,
      metadataHash
    );
    const receipt = await tx.wait();
    return {
      metadataHash,
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
    };
  },

  removeCandidate: async ({ electionId, candidateId }) => {
    const c = requireWriteContract();
    const tx = await c.removeCandidate(Number(electionId), Number(candidateId));
    const receipt = await tx.wait();
    return {
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
    };
  },

  startElection: async (electionId) => {
    const c = requireWriteContract();
    const tx = await c.startElection(Number(electionId));
    const receipt = await tx.wait();
    return { txHash: tx.hash, blockNumber: receipt.blockNumber };
  },

  closeElection: async (electionId) => {
    const c = requireWriteContract();
    const tx = await c.closeElection(Number(electionId));
    const receipt = await tx.wait();
    return { txHash: tx.hash, blockNumber: receipt.blockNumber };
  },

  registerVoterCommitment: async (electionId, commitment, voterWallet) => {
    const c = requireWriteContract();
    const tx = await c.registerVoterCommitment(Number(electionId), commitment, voterWallet);
    const receipt = await tx.wait();
    return { txHash: tx.hash, blockNumber: receipt.blockNumber };
  },

  revokeVoterCommitment: async (electionId, commitment, voterWallet) => {
    const c = requireWriteContract();
    const tx = await c.revokeVoterCommitment(Number(electionId), commitment, voterWallet);
    const receipt = await tx.wait();
    return { txHash: tx.hash, blockNumber: receipt.blockNumber };
  },

  getBallotCount: async (electionId) => {
    const c = requireReadContract();
    return Number(await c.getBallotCount(Number(electionId)));
  },

  getEncryptedBallots: async (electionId) => {
    const c = requireReadContract();
    const eId = Number(electionId);
    const count = Number(await c.getBallotCount(eId));
    const ballots = [];
    for (let i = 0; i < count; i++) {
      const b = await c.getEncryptedBallot(eId, i);
      const envelope = {
        electionId: Number(b.electionId),
        ciphertextBase64: b.encryptedBallot,
        ivBase64: b.iv,
        authTagBase64: b.authTag,
        wrappedKeyBase64: b.wrappedAesKey,
        clientNonce: b.clientNonce,
      };
      const recomputedHash = cryptoService.computeBallotIntegrityHash(envelope);
      const integrityValid = recomputedHash.toLowerCase() === b.ballotIntegrityHash.toLowerCase();
      ballots.push({
        ballotIndex: Number(b.ballotIndex),
        electionId: Number(b.electionId),
        encryptedBallot: b.encryptedBallot,
        iv: b.iv,
        authTag: b.authTag,
        wrappedAesKey: b.wrappedAesKey,
        ballotIntegrityHash: b.ballotIntegrityHash,
        recomputedIntegrityHash: recomputedHash,
        integrityValid,
        clientNonce: b.clientNonce,
        submittedAt: Number(b.submittedAt),
      });
    }
    return ballots;
  },

  verifyTransactionOnChain: async (txHash) => {
    const provider = getProvider();
    if (!getIsLiveBlockchain() || !provider) {
      throw new BlockchainUnavailableError();
    }
    const receipt = await provider.getTransactionReceipt(txHash);
    if (!receipt) return null;
    return {
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      status: receipt.status === 1 ? 'confirmed' : 'failed',
      gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : null,
      to: receipt.to,
    };
  },

  getPublishedResults: async (electionId) => {
    const c = requireReadContract();
    const r = await c.getPublishedResults(Number(electionId));
    if (!r.isPublished) {
      return { isPublished: false };
    }
    return {
      isPublished: true,
      candidateIds: r.candidateIds.map(Number),
      voteCounts: r.voteCounts.map(Number),
      totalAcceptedBallots: Number(r.totalAcceptedBallots),
      totalValidBallots: Number(r.totalValidBallots),
      totalRejectedBallots: Number(r.totalRejectedBallots),
      resultsRecordHash: r.resultsRecordHash,
      publishedBy: r.publishedBy,
      publishedAt: Number(r.publishedAt),
    };
  },

  publishResults: async ({ electionId, candidateIds, voteCounts, totalValidBallots, totalRejectedBallots, resultsRecordHash }) => {
    const c = requireWriteContract();
    const tx = await c.publishResults(
      Number(electionId),
      candidateIds.map(Number),
      voteCounts.map(Number),
      Number(totalValidBallots),
      Number(totalRejectedBallots),
      resultsRecordHash
    );
    const receipt = await tx.wait();
    return { txHash: tx.hash, blockNumber: receipt.blockNumber };
  },
};

module.exports = ContractService;
