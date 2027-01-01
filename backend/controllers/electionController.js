const os = require('os');
const { ScheduleRepository } = require('../models/ElectionSchedule');
const { AuditRepository } = require('../models/AuditLog');
const { getContractAbi } = require('../config/blockchain');
const ContractService = require('../services/contractService');

function getLanUrls(port, electionId) {
  const urls = [`http://localhost:${port}/?election=${electionId}`];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${port}/?election=${electionId}`);
      }
    }
  }
  return urls;
}

const electionController = {
  getSchedule: async (req, res, next) => {
    try {
      const schedule = await ScheduleRepository.getSchedule();
      return res.status(200).json({ success: true, data: schedule });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Return blockchain network metadata, contract address, and ABI for MetaMask clients.
   * GET /api/v1/elections/network
   */
  getNetwork: async (req, res, next) => {
    try {
      const info = await ContractService.getNetworkInfo();
      return res.status(200).json({
        success: true,
        network: info,
        abi: getContractAbi(),
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Generates shareable public election links for classmates on the same network or hosted domain.
   * GET /api/v1/elections/:electionId/share
   */
  getShareInfo: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId || 1);
      const port = process.env.PORT || 5000;
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
      const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${port}`;
      const primaryUrl = `${protocol}://${host}/?election=${electionId}`;
      const lanUrls = getLanUrls(port, electionId);
      const info = await ContractService.getNetworkInfo();

      return res.status(200).json({
        success: true,
        electionId,
        shareUrl: primaryUrl,
        lanUrls,
        contractAddress: info.contractAddress,
        chainId: info.chainId,
        networkName: info.networkName,
      });
    } catch (err) {
      next(err);
    }
  },

  listElections: async (req, res, next) => {
    try {
      const elections = await ContractService.getAllElections();
      return res.status(200).json({
        success: true,
        count: elections.length,
        data: elections,
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ success: false, message: err.message, data: [] });
      }
      next(err);
    }
  },

  getElectionById: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      if (!electionId || electionId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid election ID.' });
      }
      const [election, candidates, results] = await Promise.all([
        ContractService.getElection(electionId),
        ContractService.getCandidates(electionId),
        ContractService.getPublishedResults(electionId),
      ]);
      return res.status(200).json({
        success: true,
        election,
        candidates,
        results,
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ success: false, message: err.message });
      }
      next(err);
    }
  },

  getPublicKey: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const election = await ContractService.getElection(electionId);
      return res.status(200).json({
        success: true,
        electionId: election.id,
        title: election.title,
        publicKeyPem: election.publicKeyPem,
        publicKeyHash: election.publicKeyHash,
        algorithm: 'RSA-OAEP-SHA256',
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ success: false, message: err.message });
      }
      next(err);
    }
  },

  /**
   * Public Blockchain Verification & Audit Dashboard endpoint.
   * NEVER reveals student identities or plaintext ballot choices.
   * GET /api/v1/elections/:electionId/verify
   */
  verifyElection: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const [network, election, onChainBallots, results, auditLogs] = await Promise.all([
        ContractService.getNetworkInfo(),
        ContractService.getElection(electionId),
        ContractService.getEncryptedBallots(electionId),
        ContractService.getPublishedResults(electionId),
        AuditRepository.getByElection(electionId),
      ]);

      const txByIntegrityHash = new Map(
        auditLogs.map((a) => [String(a.ballotIntegrityHash).toLowerCase(), a.txHash])
      );

      const ballots = onChainBallots.map((b) => ({
        ballotIndex: b.ballotIndex,
        electionId: b.electionId,
        txHash: txByIntegrityHash.get(String(b.ballotIntegrityHash).toLowerCase()) || null,
        encryptedBallot: b.encryptedBallot,
        iv: b.iv,
        authTag: b.authTag,
        wrappedAesKey: b.wrappedAesKey,
        ballotIntegrityHash: b.ballotIntegrityHash,
        recomputedIntegrityHash: b.recomputedIntegrityHash,
        integrityValid: b.integrityValid,
        clientNonce: b.clientNonce,
        submittedAt: b.submittedAt,
      }));

      const allIntact = ballots.every((b) => b.integrityValid);

      return res.status(200).json({
        success: true,
        verification: {
          contractAddress: network.contractAddress,
          networkName: network.networkName,
          chainId: network.chainId,
          blockNumber: network.blockNumber || null,
          electionId: election.id,
          title: election.title,
          status: election.status,
          startTime: election.startTime,
          endTime: election.endTime,
          electionRecordHash: election.electionRecordHash,
          publicKeyHash: election.publicKeyHash,
          totalAcceptedBallots: ballots.length,
          allIntegrityHashesValid: allIntact,
          tamperedCount: ballots.filter((b) => !b.integrityValid).length,
          ballots,
          results,
          privacyNotice:
            'Encrypted ballots contain no student PII or plaintext choices. Public Ethereum transaction metadata (wallet address and timestamp) remains publicly observable.',
        },
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ success: false, message: err.message });
      }
      next(err);
    }
  },
};

module.exports = electionController;
