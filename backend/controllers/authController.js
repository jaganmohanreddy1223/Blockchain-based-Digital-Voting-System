const jwt = require('jsonwebtoken');
const { ethers } = require('ethers');
const { VoterRepository } = require('../models/Voter');
const OtpService = require('../services/otpService');
const ContractService = require('../services/contractService');
const cryptoService = require('../services/cryptoService');
const signatureService = require('../services/signatureService');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set (minimum 16 characters) in production.');
    }
    return 'dev_only_voting_jwt_secret_change_in_env';
  }
  return secret;
};

const authController = {
  /**
   * Student registration with college details.
   * Defaults to approvalStatus='pending' (requires admin approval before voting).
   * Sensitive secrets are stored ONLY as salted SHA-256 hashes.
   * POST /api/v1/auth/register
   */
  register: async (req, res, next) => {
    try {
      const {
        fullName,
        epic,
        aadhaarLast4,
        constituency,
        collegeName = '',
        department = '',
        yearOfStudy = '',
        email = '',
        walletAddress,
        electionId = 1,
      } = req.body;
      const cleanEpic = epic.toUpperCase().trim();
      const cleanEmail = String(email || '').trim().toLowerCase();

      const existing = await VoterRepository.findByEpic(cleanEpic);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Student ID / EPIC ${cleanEpic} is already registered. Check your approval status or log in.`,
        });
      }

      let normalizedWallet = null;
      if (walletAddress) {
        if (!ethers.isAddress(walletAddress)) {
          return res.status(400).json({ success: false, message: 'Invalid Ethereum wallet address format.' });
        }
        normalizedWallet = walletAddress.toLowerCase();
      }

      // Check for common/duplicate identifying fields against existing users.
      // No duplicates -> auto-approve! Any duplicate -> hold as pending for admin review.
      const duplicateFlags = await VoterRepository.findDuplicateFields({
        fullName,
        email: cleanEmail,
        walletAddress: normalizedWallet,
      });

      const hasDuplicates = duplicateFlags.length > 0;
      const approvalStatus = hasDuplicates ? 'pending' : 'approved';
      const uniqueFlagLabels = [...new Set(duplicateFlags.map((f) => f.label))];

      const { salt, hash } = cryptoService.hashVoterCredential(cleanEpic, aadhaarLast4);
      const randomVoterId = cryptoService.generateRandomHex(24);

      const voter = await VoterRepository.createOrUpdate({
        epic: cleanEpic,
        fullName,
        collegeName: collegeName || '',
        department: department || constituency || '',
        yearOfStudy: yearOfStudy || '',
        email: cleanEmail,
        constituency: constituency || department || 'Classroom Election',
        registeredElectionId: Number(electionId || 1),
        credentialSalt: salt,
        credentialHash: hash,
        randomVoterId,
        voterAddress: normalizedWallet,
        walletVerified: false,
        approvalStatus,
        rejectionReason: '',
        approvedBy: hasDuplicates ? '' : 'auto_verify',
        approvedAt: hasDuplicates ? null : new Date().toISOString(),
        duplicateFlags,
        isWhitelisted: !hasDuplicates,
        hasVoted: false,
        votedElections: [],
      });

      const message = hasDuplicates
        ? `Duplicate field(s) detected (${uniqueFlagLabels.join(', ')}). Your registration is pending manual approval in the Admin Portal.`
        : 'Registration successful and automatically approved! No duplicate fields found — you can log in and vote now.';

      return res.status(201).json({
        success: true,
        autoApproved: !hasDuplicates,
        duplicateFlags,
        message,
        voter: VoterRepository.sanitizeVoter(voter),
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Lets a student check their registration approval status using ID + secret.
   * POST /api/v1/auth/check-status
   */
  checkRegistrationStatus: async (req, res, next) => {
    try {
      const { epic, aadhaarLast4, electionId = 1 } = req.body;
      const cleanEpic = String(epic || '').toUpperCase().trim();
      if (!cleanEpic || !aadhaarLast4) {
        return res.status(400).json({ success: false, message: 'Student ID / EPIC and verification PIN/secret are required.' });
      }
      const voter = await VoterRepository.findByEpic(cleanEpic);
      if (!voter) {
        return res.status(404).json({ success: false, message: `No registration found for ${cleanEpic}.` });
      }
      const ok = cryptoService.verifyVoterCredential(cleanEpic, aadhaarLast4, voter.credentialSalt, voter.credentialHash);
      if (!ok) {
        return res.status(401).json({ success: false, message: 'Invalid verification PIN / secret.' });
      }
      const sanitized = VoterRepository.sanitizeVoter(voter);
      let onChainStatus = null;
      if (ContractService.isReady() && voter.voterAddress) {
        try {
          onChainStatus = await ContractService.getVoterStatus(Number(electionId || 1), voter.voterAddress);
        } catch {
          onChainStatus = null;
        }
      }
      return res.status(200).json({
        success: true,
        voter: sanitized,
        onChainStatus,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Issues a single-use cryptographic challenge nonce for MetaMask ECDSA signature verification.
   * POST /api/v1/auth/challenge
   */
  issueChallenge: async (req, res, next) => {
    try {
      const { walletAddress, action = 'WALLET_AUTH', chainId = 31337, electionId = 1, payloadHash = null } = req.body;
      if (!walletAddress || !ethers.isAddress(walletAddress)) {
        return res.status(400).json({ success: false, message: 'A valid Ethereum wallet address is required.' });
      }
      const challenge = signatureService.issueChallenge({
        walletAddress,
        action,
        chainId,
        electionId,
        payloadHash,
      });
      return res.status(200).json({ success: true, challenge });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Verifies MetaMask wallet ownership using a signed single-use challenge nonce.
   * Only APPROVED students can complete wallet authentication.
   * POST /api/v1/auth/verify-wallet
   */
  verifyWallet: async (req, res, next) => {
    try {
      const { walletAddress, nonce, signature, chainId = 31337, epic } = req.body;
      const check = signatureService.verifyAndConsumeChallenge({
        walletAddress,
        nonce,
        signature,
        expectedAction: 'WALLET_AUTH',
        expectedChainId: chainId,
      });
      if (!check.valid) {
        return res.status(401).json({ success: false, message: check.reason });
      }

      const lowerWallet = check.walletAddress.toLowerCase();
      let voter = null;
      if (req.voter && req.voter.epic) {
        voter = await VoterRepository.findByEpic(req.voter.epic);
      } else if (epic) {
        voter = await VoterRepository.findByEpic(epic);
      } else {
        voter = await VoterRepository.findByWallet(lowerWallet);
      }

      if (!voter) {
        return res.status(403).json({
          success: false,
          message: 'Wallet signature verified, but no registered student is linked to this wallet. Register and wait for admin approval first.',
        });
      }

      const sanitizedBefore = VoterRepository.sanitizeVoter(voter);
      if (sanitizedBefore.approvalStatus === 'pending') {
        return res.status(403).json({
          success: false,
          message: 'Your registration is still PENDING administrator approval.',
        });
      }
      if (sanitizedBefore.approvalStatus === 'rejected') {
        return res.status(403).json({
          success: false,
          message: `Your registration was REJECTED${voter.rejectionReason ? `: ${voter.rejectionReason}` : '.'}`,
        });
      }

      const walletOwner = await VoterRepository.findByWallet(lowerWallet);
      if (walletOwner && walletOwner.epic !== voter.epic) {
        return res.status(409).json({
          success: false,
          message: 'This MetaMask wallet is already linked to another registered student.',
        });
      }
      if (voter.voterAddress && voter.voterAddress.toLowerCase() !== lowerWallet) {
        return res.status(403).json({
          success: false,
          message: 'A different MetaMask wallet is already linked to this student account.',
        });
      }

      await VoterRepository.updateByEpic(voter.epic, {
        voterAddress: lowerWallet,
        walletVerified: true,
      });
      const updated = await VoterRepository.findByEpic(voter.epic);

      const token = jwt.sign(
        {
          type: 'voter',
          epic: updated.epic,
          voterAddress: updated.voterAddress,
          walletVerified: true,
          constituency: updated.constituency,
        },
        getJwtSecret(),
        { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
      );

      return res.status(200).json({
        success: true,
        message: 'MetaMask wallet ownership cryptographically verified.',
        token,
        voter: VoterRepository.sanitizeVoter(updated),
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Request OTP for an approved registered student.
   * POST /api/v1/auth/request-otp
   */
  requestOtp: async (req, res, next) => {
    try {
      const { epic, aadhaarLast4 } = req.body;
      const cleanEpic = epic.toUpperCase().trim();

      const voter = await VoterRepository.findByEpic(cleanEpic);
      if (!voter) {
        return res.status(404).json({
          success: false,
          message: `No registered student found for ID ${cleanEpic}. Please register first.`,
        });
      }

      if (aadhaarLast4 && voter.credentialSalt && voter.credentialHash) {
        const ok = cryptoService.verifyVoterCredential(cleanEpic, aadhaarLast4, voter.credentialSalt, voter.credentialHash);
        if (!ok) {
          return res.status(401).json({
            success: false,
            message: 'Verification failed. Check your Student ID / EPIC and registration secret/PIN.',
          });
        }
      }

      const sanitized = VoterRepository.sanitizeVoter(voter);
      if (sanitized.approvalStatus === 'pending') {
        return res.status(403).json({
          success: false,
          approvalStatus: 'pending',
          message: 'Your registration is awaiting administrator verification and approval.',
        });
      }
      if (sanitized.approvalStatus === 'rejected') {
        return res.status(403).json({
          success: false,
          approvalStatus: 'rejected',
          message: `Your registration was rejected by the administrator${voter.rejectionReason ? `: ${voter.rejectionReason}` : '.'}`,
        });
      }

      const otpDetails = OtpService.generateOtp(cleanEpic);
      const responseBody = {
        success: true,
        message: '6-digit OTP generated for approved student.',
        epic: cleanEpic,
        expiresInSeconds: otpDetails.expiresInSeconds,
      };
      if (process.env.ALLOW_DEMO_OTP === 'true' || process.env.NODE_ENV !== 'production') {
        responseBody.demoOtp = otpDetails.demoOtp;
      }
      return res.status(200).json(responseBody);
    } catch (err) {
      next(err);
    }
  },

  /**
   * Verify OTP and issue voter session JWT token.
   * POST /api/v1/auth/verify-otp
   */
  verifyOtp: async (req, res, next) => {
    try {
      const { epic, otp } = req.body;
      const cleanEpic = epic.toUpperCase().trim();

      const verification = OtpService.verifyOtp(cleanEpic, otp);
      if (!verification.valid) {
        return res.status(400).json({ success: false, message: verification.message });
      }

      const voter = await VoterRepository.findByEpic(cleanEpic);
      if (!voter) {
        return res.status(404).json({ success: false, message: 'Student registry record not found.' });
      }

      const sanitized = VoterRepository.sanitizeVoter(voter);
      if (sanitized.approvalStatus !== 'approved') {
        return res.status(403).json({
          success: false,
          message: `Student account is ${sanitized.approvalStatus}. Administrator approval is required.`,
        });
      }

      const token = jwt.sign(
        {
          type: 'voter',
          epic: voter.epic,
          voterAddress: voter.voterAddress || null,
          walletVerified: Boolean(voter.walletVerified),
          constituency: voter.constituency,
        },
        getJwtSecret(),
        { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
      );

      return res.status(200).json({
        success: true,
        message: 'Student authenticated. Connect and verify MetaMask to vote.',
        token,
        voter: sanitized,
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * Generates a salted SHA-256 voter commitment (zero PII) and registers it
   * on the DigitalBallot smart contract bound to the student's verified wallet.
   * POST /api/v1/auth/prepare-commitment
   */
  prepareCommitment: async (req, res, next) => {
    try {
      const electionId = Number(req.body.electionId || 1);
      const voter = await VoterRepository.findByEpic(req.voter.epic);
      if (!voter) return res.status(404).json({ success: false, message: 'Student record not found.' });

      const sanitized = VoterRepository.sanitizeVoter(voter);
      if (sanitized.approvalStatus !== 'approved') {
        return res.status(403).json({ success: false, message: 'Administrator approval is required before voting.' });
      }
      if (!voter.voterAddress || !voter.walletVerified) {
        return res.status(400).json({
          success: false,
          message: 'Please connect and sign with MetaMask to verify wallet ownership first.',
        });
      }

      let commitmentInfo = VoterRepository.getCommitment(voter, electionId);
      if (!commitmentInfo) {
        const created = cryptoService.createVoterCommitment(electionId, voter.randomVoterId);
        commitmentInfo = {
          commitment: created.commitment,
          salt: created.salt,
          registeredOnChain: false,
        };
        await VoterRepository.setCommitment(voter.epic, electionId, commitmentInfo);
      }

      let txHash = null;
      let onChainStatus = null;
      if (ContractService.isReady()) {
        onChainStatus = await ContractService.getVoterStatus(electionId, voter.voterAddress);
        if (onChainStatus.eligible) {
          if (!commitmentInfo.registeredOnChain) {
            commitmentInfo.registeredOnChain = true;
            await VoterRepository.setCommitment(voter.epic, electionId, commitmentInfo);
          }
        } else if (ContractService.hasWriteSigner()) {
          const reg = await ContractService.registerVoterCommitment(
            electionId,
            commitmentInfo.commitment,
            voter.voterAddress
          );
          txHash = reg.txHash;
          commitmentInfo.registeredOnChain = true;
          await VoterRepository.setCommitment(voter.epic, electionId, commitmentInfo);
          onChainStatus = await ContractService.getVoterStatus(electionId, voter.voterAddress);
        }
      }

      return res.status(200).json({
        success: true,
        electionId,
        voterCommitment: commitmentInfo.commitment,
        walletAddress: voter.voterAddress,
        registeredOnChain: Boolean(onChainStatus ? onChainStatus.eligible : commitmentInfo.registeredOnChain),
        hasVotedOnChain: Boolean(onChainStatus ? onChainStatus.voted : false),
        txHash,
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  /**
   * Return authenticated student status + live on-chain eligibility.
   * GET /api/v1/auth/status?electionId=1
   */
  getStatus: async (req, res, next) => {
    try {
      const electionId = Number(req.query.electionId || 1);
      const voter = await VoterRepository.findByEpic(req.voter.epic);
      if (!voter) return res.status(404).json({ success: false, message: 'Student record not found.' });

      const commitmentInfo = VoterRepository.getCommitment(voter, electionId);
      let onChainStatus = { eligible: false, voted: false, commitment: null, available: false };
      if (ContractService.isReady() && voter.voterAddress) {
        try {
          const s = await ContractService.getVoterStatus(electionId, voter.voterAddress);
          onChainStatus = { ...s, available: true };
        } catch (err) {
          onChainStatus.error = err.message;
        }
      }

      return res.status(200).json({
        success: true,
        voter: VoterRepository.sanitizeVoter(voter),
        electionId,
        voterCommitment: commitmentInfo ? commitmentInfo.commitment : null,
        onChainStatus,
      });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = authController;
