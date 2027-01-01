const { ethers } = require('ethers');
const { VoterRepository } = require('../models/Voter');
const { AuditRepository } = require('../models/AuditLog');
const { getProvider, getManagedSigner, getContractAbi, getNetworkInfo } = require('../config/blockchain');
const ContractService = require('../services/contractService');
const cryptoService = require('../services/cryptoService');
const signatureService = require('../services/signatureService');

const getDerivationSecret = () =>
  process.env.JWT_SECRET || 'dev_only_voting_jwt_secret_change_in_env';

function deriveVoterSubmissionWallet(randomVoterId, provider) {
  const privHex = cryptoService.sha256Bytes32(
    'VOTE_SYS_V1|SUBMISSION_KEY|',
    `${getDerivationSecret()}|${randomVoterId}`
  );
  return new ethers.Wallet(privHex, provider);
}

const voteController = {
  /**
   * Direct encrypted ballot submission WITHOUT requiring MetaMask or manual whitelisting.
   * Browser still encrypts with AES-256-GCM + RSA-OAEP-SHA256 and hashes with SHA-256.
   * Server submits the encrypted envelope on-chain using the student's unique derived wallet.
   * POST /api/v1/vote/cast-encrypted
   */
  castEncryptedBallot: async (req, res, next) => {
    try {
      const {
        electionId = 1,
        encryptedBallot,
        iv,
        authTag,
        wrappedAesKey,
        ballotIntegrityHash,
        clientNonce,
      } = req.body;

      if (!encryptedBallot || !iv || !authTag || !wrappedAesKey || !ballotIntegrityHash || !clientNonce) {
        return res.status(400).json({
          success: false,
          message: 'Complete encrypted ballot envelope and SHA-256 integrity hash are required.',
        });
      }

      const eId = Number(electionId);
      const voter = await VoterRepository.findByEpic(req.voter.epic);
      if (!voter) {
        return res.status(404).json({ success: false, message: 'Student record not found.' });
      }
      const sanitized = VoterRepository.sanitizeVoter(voter);
      if (sanitized.approvalStatus !== 'approved') {
        return res.status(403).json({
          success: false,
          message: `Account is ${sanitized.approvalStatus}. Approval is required before voting.`,
        });
      }

      // 1. Recompute and strictly verify SHA-256 ballot integrity hash
      const envelope = {
        electionId: eId,
        ciphertextBase64: encryptedBallot,
        ivBase64: iv,
        authTagBase64: authTag,
        wrappedKeyBase64: wrappedAesKey,
        clientNonce,
      };
      if (!cryptoService.verifyBallotIntegrityHash(envelope, ballotIntegrityHash)) {
        return res.status(400).json({
          success: false,
          message: 'SHA-256 ballot integrity hash verification failed. Ballot rejected.',
        });
      }

      // 2. Check election is Active on smart contract
      const election = await ContractService.getElection(eId);
      if (election.status !== 'Active') {
        return res.status(403).json({
          success: false,
          message: `Election #${eId} is currently ${election.status}. Voting is only allowed while Active.`,
        });
      }

      // 3. Prepare salted SHA-256 voter commitment (zero PII)
      let commitmentInfo = VoterRepository.getCommitment(voter, eId);
      if (!commitmentInfo) {
        const created = cryptoService.createVoterCommitment(eId, voter.randomVoterId);
        commitmentInfo = {
          commitment: created.commitment,
          salt: created.salt,
          registeredOnChain: false,
        };
        await VoterRepository.setCommitment(voter.epic, eId, commitmentInfo);
      }

      // 4. Derive unique submission wallet for this voter (no MetaMask needed)
      const provider = getProvider();
      const authoritySigner = getManagedSigner();
      const netInfo = getNetworkInfo();
      if (!provider || !authoritySigner || !netInfo.contractAddress) {
        return res.status(503).json({
          success: false,
          message: 'Blockchain node or contract signer is unavailable.',
        });
      }

      const submissionWallet = deriveVoterSubmissionWallet(voter.randomVoterId, provider);
      const onChainStatus = await ContractService.getVoterStatus(eId, submissionWallet.address);
      if (onChainStatus.voted) {
        return res.status(403).json({
          success: false,
          message: 'Duplicate voting prevented: ballot already recorded on the blockchain.',
        });
      }

      // 5. Auto-register commitment on-chain if not yet registered (no manual whitelisting!)
      if (!onChainStatus.eligible) {
        await ContractService.registerVoterCommitment(eId, commitmentInfo.commitment, submissionWallet.address);
        commitmentInfo = { ...commitmentInfo, registeredOnChain: true };
        await VoterRepository.setCommitment(voter.epic, eId, commitmentInfo);
      }

      // 6. Fund gas from authority signer if needed (for local Hardhat node)
      const balance = await provider.getBalance(submissionWallet.address);
      const minBalance = ethers.parseEther('0.01');
      if (balance < minBalance) {
        const fundTx = await authoritySigner.sendTransaction({
          to: submissionWallet.address,
          value: ethers.parseEther('0.05'),
        });
        await fundTx.wait();
      }

      // 7. Submit encrypted ballot directly to DigitalBallot.sol
      const voterContract = new ethers.Contract(netInfo.contractAddress, getContractAbi(), submissionWallet);
      const tx = await voterContract.submitEncryptedBallot(
        eId,
        commitmentInfo.commitment,
        encryptedBallot,
        iv,
        authTag,
        wrappedAesKey,
        ballotIntegrityHash,
        clientNonce
      );
      const receipt = await tx.wait();

      let ballotIndex = 0;
      for (const log of receipt.logs || []) {
        try {
          const parsed = voterContract.interface.parseLog(log);
          if (parsed && parsed.name === 'EncryptedBallotSubmitted') {
            ballotIndex = Number(parsed.args.ballotIndex);
            break;
          }
        } catch {
          // ignore unrelated logs
        }
      }

      // 8. Save encrypted-only audit log (zero PII or plaintext choice)
      await AuditRepository.create({
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        electionId: eId,
        ballotIndex,
        ballotIntegrityHash,
        encryptedBallot,
        iv,
        authTag,
        wrappedAesKey,
        clientNonce,
        timestamp: new Date().toISOString(),
        status: 'confirmed',
      });

      // 9. Mark voter as voted off-chain (no link to ballot index or choice)
      await VoterRepository.markAsVoted(voter.epic, eId);

      return res.status(200).json({
        success: true,
        message: 'Encrypted ballot submitted and confirmed on the blockchain!',
        receipt: {
          electionId: eId,
          ballotIndex,
          transactionHash: receipt.hash,
          blockNumber: receipt.blockNumber,
          ballotIntegrityHash,
          status: 'confirmed',
        },
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      const msg = err.shortMessage || err.reason || err.message || 'Transaction failed.';
      if (msg.includes('Duplicate voting')) {
        return res.status(403).json({ success: false, message: msg });
      }
      next(err);
    }
  },

  /**
   * Records a verified encrypted ballot transaction receipt submitted via MetaMask.
   * NEVER accepts plaintext votes or links student identity with ballot choice.
   * POST /api/v1/vote/record-receipt
   */
  recordReceipt: async (req, res, next) => {
    try {
      const {
        txHash,
        electionId = 1,
        ballotIndex = 0,
        encryptedBallot,
        iv,
        authTag,
        wrappedAesKey,
        ballotIntegrityHash,
        clientNonce,
        signatureNonce,
        signature,
        chainId = 31337,
      } = req.body;

      if (!txHash || !encryptedBallot || !iv || !authTag || !wrappedAesKey || !ballotIntegrityHash || !clientNonce) {
        return res.status(400).json({
          success: false,
          message: 'Complete encrypted ballot envelope, integrity hash, and transaction hash are required.',
        });
      }

      const envelope = {
        electionId: Number(electionId),
        ciphertextBase64: encryptedBallot,
        ivBase64: iv,
        authTagBase64: authTag,
        wrappedKeyBase64: wrappedAesKey,
        clientNonce,
      };
      if (!cryptoService.verifyBallotIntegrityHash(envelope, ballotIntegrityHash)) {
        return res.status(400).json({
          success: false,
          message: 'SHA-256 ballot integrity hash verification failed. Submission rejected.',
        });
      }

      if (signatureNonce && signature && req.voter.voterAddress) {
        const sigCheck = signatureService.verifyAndConsumeChallenge({
          walletAddress: req.voter.voterAddress,
          nonce: signatureNonce,
          signature,
          expectedAction: 'BALLOT_SUBMIT',
          expectedChainId: chainId,
          expectedPayloadHash: ballotIntegrityHash,
        });
        if (!sigCheck.valid) {
          return res.status(401).json({ success: false, message: sigCheck.reason });
        }
      }

      const onChainTx = await ContractService.verifyTransactionOnChain(txHash);
      if (!onChainTx || onChainTx.status !== 'confirmed') {
        return res.status(400).json({
          success: false,
          message: 'Transaction hash could not be confirmed on the Ethereum blockchain.',
        });
      }

      const existing = await AuditRepository.findByIntegrityHash(ballotIntegrityHash);
      if (!existing) {
        await AuditRepository.create({
          txHash: onChainTx.txHash,
          blockNumber: onChainTx.blockNumber,
          electionId: Number(electionId),
          ballotIndex: Number(ballotIndex),
          ballotIntegrityHash,
          encryptedBallot,
          iv,
          authTag,
          wrappedAesKey,
          clientNonce,
          timestamp: new Date().toISOString(),
          status: 'confirmed',
        });
      }

      await VoterRepository.markAsVoted(req.voter.epic, Number(electionId));

      return res.status(200).json({
        success: true,
        message: 'Encrypted ballot receipt confirmed on-chain and logged.',
        receipt: {
          electionId: Number(electionId),
          transactionHash: onChainTx.txHash,
          blockNumber: onChainTx.blockNumber,
          ballotIntegrityHash,
          status: 'confirmed',
        },
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  /**
   * Independently verify a ballot transaction receipt & SHA-256 integrity hash.
   * GET /api/v1/vote/verify/:txHash
   */
  verifyReceipt: async (req, res, next) => {
    try {
      const { txHash } = req.params;
      const auditEntry = await AuditRepository.findByTxHash(txHash);

      let onChainTx = null;
      if (ContractService.isReady()) {
        try {
          onChainTx = await ContractService.verifyTransactionOnChain(txHash);
        } catch {
          onChainTx = null;
        }
      }

      if (!auditEntry && !onChainTx) {
        return res.status(404).json({
          success: false,
          message: 'Transaction hash not found on the blockchain or audit log.',
        });
      }

      let integrityValid = null;
      let recomputedHash = null;
      if (auditEntry) {
        recomputedHash = cryptoService.computeBallotIntegrityHash({
          electionId: Number(auditEntry.electionId),
          ciphertextBase64: auditEntry.encryptedBallot,
          ivBase64: auditEntry.iv,
          authTagBase64: auditEntry.authTag,
          wrappedKeyBase64: auditEntry.wrappedAesKey,
          clientNonce: auditEntry.clientNonce,
        });
        integrityValid = recomputedHash.toLowerCase() === String(auditEntry.ballotIntegrityHash).toLowerCase();
      }

      return res.status(200).json({
        success: true,
        verification: {
          txHash: onChainTx ? onChainTx.txHash : auditEntry.txHash,
          blockNumber: onChainTx ? onChainTx.blockNumber : auditEntry.blockNumber,
          onChainStatus: onChainTx ? onChainTx.status : 'unknown',
          electionId: auditEntry ? auditEntry.electionId : null,
          ballotIntegrityHash: auditEntry ? auditEntry.ballotIntegrityHash : null,
          recomputedIntegrityHash: recomputedHash,
          integrityValid,
          timestamp: auditEntry ? auditEntry.timestamp : null,
        },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Published election results (strictly sealed until closed & tallied on-chain).
   * Includes candidate-wise vote counts AND percentages.
   * GET /api/v1/vote/results/:electionId
   */
  getResults: async (req, res, next) => {
    try {
      const electionId = Number(req.query.electionId || req.params.electionId || 1);
      const [election, candidates, published] = await Promise.all([
        ContractService.getElection(electionId),
        ContractService.getCandidates(electionId),
        ContractService.getPublishedResults(electionId),
      ]);

      if (!published.isPublished) {
        return res.status(200).json({
          success: true,
          electionId,
          title: election.title,
          status: election.status,
          isPublished: false,
          totalAcceptedBallots: election.acceptedBallots,
          message: 'Results are sealed until the election closes and authorized decryption & tallying completes.',
          results: [],
        });
      }

      const totalValid = published.totalValidBallots;
      const candidateMap = new Map(candidates.map((c) => [c.id, c]));
      const results = published.candidateIds.map((cId, idx) => {
        const c = candidateMap.get(cId) || { id: cId, name: `Candidate ${cId}`, party: '', symbol: '' };
        const voteCount = published.voteCounts[idx];
        const percentage = totalValid > 0 ? Number(((voteCount / totalValid) * 100).toFixed(2)) : 0;
        return {
          id: cId,
          name: c.name,
          party: c.party,
          symbol: c.symbol,
          voteCount,
          percentage,
        };
      });

      return res.status(200).json({
        success: true,
        electionId,
        title: election.title,
        status: election.status,
        isPublished: true,
        totalAcceptedBallots: published.totalAcceptedBallots,
        totalValidBallots: published.totalValidBallots,
        totalRejectedBallots: published.totalRejectedBallots,
        resultsRecordHash: published.resultsRecordHash,
        publishedBy: published.publishedBy,
        publishedAt: published.publishedAt,
        results,
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },
};

module.exports = voteController;
