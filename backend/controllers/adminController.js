const jwt = require('jsonwebtoken');
const { ethers } = require('ethers');
const { AdminUserRepository } = require('../models/AdminUser');
const { VoterRepository } = require('../models/Voter');
const { CandidateRepository } = require('../models/Candidate');
const ElectionKeyRepository = require('../models/ElectionKey');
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

function verifyAdminWalletSignatureIfProvided(body, expectedAction) {
  if (!body || !body.walletSignature || !body.signatureNonce || !body.walletAddress) {
    return { valid: true, skipped: true };
  }
  return signatureService.verifyAndConsumeChallenge({
    walletAddress: body.walletAddress,
    nonce: body.signatureNonce,
    signature: body.walletSignature,
    expectedAction,
    expectedChainId: body.chainId || 31337,
  });
}

const adminController = {
  login: async (req, res, next) => {
    try {
      const { username, password } = req.body;
      const admin = await AdminUserRepository.findByUsername(username);
      if (!admin || !AdminUserRepository.verifyPassword(password, admin.passwordHash)) {
        return res.status(401).json({ success: false, message: 'Invalid admin username or password.' });
      }
      if (!admin.isActive) {
        return res.status(403).json({ success: false, message: 'This admin account has been disabled.' });
      }
      const updated = await AdminUserRepository.updateByUsername(admin.username, { lastLoginAt: new Date().toISOString() });
      const token = jwt.sign(
        { type: 'admin', username: admin.username, role: admin.role, fullName: admin.fullName },
        getJwtSecret(),
        { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
      );
      return res.status(200).json({
        success: true,
        message: 'Admin authentication successful.',
        token,
        admin: updated || AdminUserRepository.sanitizeAdmin(admin),
      });
    } catch (err) {
      next(err);
    }
  },

  getOverview: async (req, res, next) => {
    try {
      const [voterStats, admins, candidates, network] = await Promise.all([
        VoterRepository.getStats(),
        AdminUserRepository.getAll(),
        CandidateRepository.getAll(),
        ContractService.getNetworkInfo(),
      ]);
      let electionCount = 0;
      if (ContractService.isReady()) {
        try {
          electionCount = await ContractService.getElectionCount();
        } catch {
          electionCount = 0;
        }
      }
      return res.status(200).json({
        success: true,
        admin: req.admin,
        network,
        stats: {
          ...voterStats,
          totalAdmins: admins.length,
          activeAdmins: admins.filter((a) => a.isActive).length,
          totalCandidates: candidates.length,
          totalElections: electionCount,
        },
      });
    } catch (err) {
      next(err);
    }
  },

  // ==========================================================
  // ELECTION & CANDIDATE MANAGEMENT (ON-CHAIN)
  // ==========================================================

  createElection: async (req, res, next) => {
    try {
      const sigCheck = verifyAdminWalletSignatureIfProvided(req.body, 'ADMIN_CREATE_ELECTION');
      if (!sigCheck.valid) return res.status(401).json({ success: false, message: sigCheck.reason });

      const { title, startTime, endTime, publicKeyPem: suppliedPubKey, keyPassphrase } = req.body;
      if (!title || !startTime || !endTime) {
        return res.status(400).json({ success: false, message: 'Title, startTime, and endTime are required.' });
      }

      let publicKeyPem = suppliedPubKey ? suppliedPubKey.trim() : null;
      let generatedPrivateKey = null;
      if (!publicKeyPem) {
        if (!keyPassphrase || String(keyPassphrase).length < 8) {
          return res.status(400).json({
            success: false,
            message: 'Provide either an election publicKeyPem or a keyPassphrase (min 8 chars) to encrypt the private keystore.',
          });
        }
        const kp = cryptoService.generateElectionKeyPair();
        publicKeyPem = kp.publicKeyPem;
        generatedPrivateKey = kp.privateKeyPem;
      }

      const publicKeyHash = cryptoService.computePublicKeyHash(publicKeyPem);
      const created = await ContractService.createElection({
        title: title.trim(),
        publicKeyPem,
        publicKeyHash,
        startTime: Number(startTime),
        endTime: Number(endTime),
      });

      let keystoreSaved = false;
      if (generatedPrivateKey) {
        const saved = ElectionKeyRepository.saveKeyPair(created.electionId, publicKeyPem, generatedPrivateKey, keyPassphrase);
        keystoreSaved = saved.keystoreSaved;
      }

      return res.status(201).json({
        success: true,
        message: `Election #${created.electionId} created on smart contract.`,
        election: {
          electionId: created.electionId,
          title: title.trim(),
          startTime: Number(startTime),
          endTime: Number(endTime),
          electionRecordHash: created.electionRecordHash,
          publicKeyHash,
          publicKeyPem,
          keystoreSaved,
          txHash: created.txHash,
          blockNumber: created.blockNumber,
        },
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  addCandidate: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const { candidateId, name, party, symbol, city = 'General', education = '—', affidavit = 'Verified' } = req.body;
      if (!candidateId || !name || !party || !symbol) {
        return res.status(400).json({ success: false, message: 'candidateId, name, party, and symbol are required.' });
      }
      const cleanName = name.trim();
      const cleanParty = party.trim();
      const cleanSymbol = symbol.trim();
      const cleanCity = (city || 'General').trim();

      const result = await ContractService.addCandidate({
        electionId,
        candidateId: Number(candidateId),
        name: cleanName,
        party: cleanParty,
        symbol: cleanSymbol,
        city: cleanCity,
      });

      const saved = await CandidateRepository.createOrUpdate({
        electionId,
        id: Number(candidateId),
        name: cleanName,
        party: cleanParty,
        symbol: cleanSymbol,
        city: cleanCity,
        education: String(education || '—').trim() || '—',
        affidavit: String(affidavit || 'Verified').trim() || 'Verified',
      });

      return res.status(201).json({
        success: true,
        message: `Candidate ${cleanName} added on-chain & published to Candidate List.`,
        data: { ...result, candidate: saved },
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  updateCandidate: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const candidateId = Number(req.params.candidateId);
      const { name, party, symbol, city = 'General', education = '—', affidavit = 'Verified' } = req.body;
      if (!name || !party || !symbol) {
        return res.status(400).json({ success: false, message: 'name, party, and symbol are required.' });
      }
      const cleanName = name.trim();
      const cleanParty = party.trim();
      const cleanSymbol = symbol.trim();
      const cleanCity = (city || 'General').trim();

      const result = await ContractService.updateCandidate({
        electionId,
        candidateId,
        name: cleanName,
        party: cleanParty,
        symbol: cleanSymbol,
        city: cleanCity,
      });

      await CandidateRepository.createOrUpdate({
        electionId,
        id: candidateId,
        name: cleanName,
        party: cleanParty,
        symbol: cleanSymbol,
        city: cleanCity,
        education: String(education || '—').trim() || '—',
        affidavit: String(affidavit || 'Verified').trim() || 'Verified',
      });

      return res.status(200).json({
        success: true,
        message: `Candidate #${candidateId} updated on-chain.`,
        data: result,
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  removeCandidate: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const candidateId = Number(req.params.candidateId);
      const result = await ContractService.removeCandidate({ electionId, candidateId });
      await CandidateRepository.remove(electionId, candidateId);
      return res.status(200).json({
        success: true,
        message: `Candidate #${candidateId} removed before voting started.`,
        data: result,
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  startElection: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const result = await ContractService.startElection(electionId);
      return res.status(200).json({ success: true, message: `Election #${electionId} is now ACTIVE.`, data: result });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  closeElection: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const result = await ContractService.closeElection(electionId);
      return res.status(200).json({ success: true, message: `Election #${electionId} is now CLOSED.`, data: result });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  monitorBallots: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const [election, ballots] = await Promise.all([
        ContractService.getElection(electionId),
        ContractService.getEncryptedBallots(electionId),
      ]);
      return res.status(200).json({
        success: true,
        electionId,
        status: election.status,
        hasKeystore: ElectionKeyRepository.hasEncryptedKeystore(electionId),
        totalAcceptedBallots: ballots.length,
        ballots,
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  /**
   * Decrypts accepted ballots for a CLOSED election to show candidate-wise counts
   * inside the Admin Dashboard BEFORE declaring final results publicly.
   * Strictly blocked while voting is Active or Created.
   * POST /api/v1/admin/elections/:electionId/preview-tally
   */
  previewTally: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const { privateKeyPem, keyPassphrase, useLocalKeystore } = req.body || {};

      const [election, candidates, ballots] = await Promise.all([
        ContractService.getElection(electionId),
        ContractService.getCandidates(electionId),
        ContractService.getEncryptedBallots(electionId),
      ]);

      if (election.status === 'Created' || (election.status === 'Active' && Math.floor(Date.now() / 1000) <= election.endTime)) {
        return res.status(400).json({
          success: false,
          message: 'Vote counts are sealed while voting is still open. Close/Stop voting first.',
        });
      }

      if (election.status === 'Tallied') {
        const published = await ContractService.getPublishedResults(electionId);
        const totalValid = published.totalValidBallots;
        const cMap = new Map(candidates.map((c) => [c.id, c]));
        return res.status(200).json({
          success: true,
          alreadyDeclared: true,
          tally: {
            electionId,
            status: 'Tallied',
            totalAcceptedBallots: published.totalAcceptedBallots,
            totalValidBallots: published.totalValidBallots,
            totalRejectedBallots: published.totalRejectedBallots,
            resultsRecordHash: published.resultsRecordHash,
            candidates: published.candidateIds.map((cId, i) => {
              const c = cMap.get(cId) || { id: cId, name: `Candidate ${cId}`, party: '', symbol: '' };
              const voteCount = published.voteCounts[i];
              return {
                id: cId,
                name: c.name,
                party: c.party,
                symbol: c.symbol,
                voteCount,
                percentage: totalValid > 0 ? Number(((voteCount / totalValid) * 100).toFixed(2)) : 0,
              };
            }),
          },
        });
      }

      let activePrivateKey = privateKeyPem ? String(privateKeyPem).trim() : null;
      if (!activePrivateKey && keyPassphrase) {
        activePrivateKey = ElectionKeyRepository.unlockPrivateKey(electionId, keyPassphrase);
      } else if (!activePrivateKey && useLocalKeystore && process.env.NODE_ENV !== 'production') {
        const devPass = process.env.ELECTION_KEY_PASSPHRASE || 'LocalDevElectionKey#2026';
        activePrivateKey = ElectionKeyRepository.unlockPrivateKey(electionId, devPass);
      }

      if (!activePrivateKey) {
        return res.status(400).json({
          success: false,
          message: 'Provide the election private key PEM or keystore passphrase to decrypt and count votes.',
        });
      }

      const candidateIds = candidates.map((c) => c.id);
      const voteCountMap = new Map(candidateIds.map((id) => [id, 0]));
      let totalValid = 0;
      let totalRejected = 0;
      const rejectedDetails = [];

      for (const b of ballots) {
        try {
          if (!b.integrityValid) throw new Error('SHA-256 ballot integrity hash mismatch.');
          const decoded = cryptoService.hybridDecryptBallot(
            {
              electionId: b.electionId,
              ciphertextBase64: b.encryptedBallot,
              ivBase64: b.iv,
              authTagBase64: b.authTag,
              wrappedKeyBase64: b.wrappedAesKey,
              clientNonce: b.clientNonce,
              ballotIntegrityHash: b.ballotIntegrityHash,
            },
            activePrivateKey
          );
          const cId = Number(decoded.candidateId);
          if (!voteCountMap.has(cId)) throw new Error(`Invalid candidate ID ${cId} in decrypted ballot.`);
          voteCountMap.set(cId, voteCountMap.get(cId) + 1);
          totalValid += 1;
        } catch (decryptErr) {
          totalRejected += 1;
          rejectedDetails.push({
            ballotIndex: b.ballotIndex,
            ballotIntegrityHash: b.ballotIntegrityHash,
            reason: decryptErr.message,
          });
        }
      }
      activePrivateKey = null;

      return res.status(200).json({
        success: true,
        alreadyDeclared: false,
        tally: {
          electionId,
          status: election.status,
          totalAcceptedBallots: ballots.length,
          totalValidBallots: totalValid,
          totalRejectedBallots: totalRejected,
          rejectedDetails,
          candidates: candidates.map((c) => {
            const voteCount = voteCountMap.get(c.id) || 0;
            return {
              id: c.id,
              name: c.name,
              party: c.party,
              symbol: c.symbol,
              voteCount,
              percentage: totalValid > 0 ? Number(((voteCount / totalValid) * 100).toFixed(2)) : 0,
            };
          }),
        },
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  tallyAndPublishResults: async (req, res, next) => {
    try {
      const electionId = Number(req.params.electionId);
      const { privateKeyPem, keyPassphrase, useLocalKeystore, precomputedResults } = req.body;

      const [election, candidates, ballots] = await Promise.all([
        ContractService.getElection(electionId),
        ContractService.getCandidates(electionId),
        ContractService.getEncryptedBallots(electionId),
      ]);

      if (election.status === 'Created' || (election.status === 'Active' && Math.floor(Date.now() / 1000) <= election.endTime)) {
        return res.status(400).json({
          success: false,
          message: 'Election must be closed before decrypting ballots and publishing results.',
        });
      }
      if (election.status === 'Tallied') {
        return res.status(409).json({
          success: false,
          message: 'Final results for this election have already been published immutably on-chain.',
        });
      }

      const candidateIds = candidates.map((c) => c.id);
      const voteCountMap = new Map(candidateIds.map((id) => [id, 0]));
      let totalValid = 0;
      let totalRejected = 0;
      const rejectedDetails = [];

      if (precomputedResults && Array.isArray(precomputedResults.voteCounts)) {
        totalValid = Number(precomputedResults.totalValidBallots || 0);
        totalRejected = Number(precomputedResults.totalRejectedBallots || 0);
        if (totalValid + totalRejected !== ballots.length) {
          return res.status(400).json({
            success: false,
            message: 'Tally totals do not match total accepted ballots on-chain.',
          });
        }
        precomputedResults.candidateIds.forEach((cId, i) => {
          voteCountMap.set(Number(cId), Number(precomputedResults.voteCounts[i] || 0));
        });
      } else {
        let activePrivateKey = privateKeyPem ? String(privateKeyPem).trim() : null;
        if (!activePrivateKey && keyPassphrase) {
          activePrivateKey = ElectionKeyRepository.unlockPrivateKey(electionId, keyPassphrase);
        } else if (!activePrivateKey && useLocalKeystore && process.env.NODE_ENV !== 'production') {
          const devPass = process.env.ELECTION_KEY_PASSPHRASE || 'LocalDevElectionKey#2026';
          activePrivateKey = ElectionKeyRepository.unlockPrivateKey(electionId, devPass);
        }
        if (!activePrivateKey) {
          return res.status(400).json({
            success: false,
            message: 'Provide the election private key PEM or keystore passphrase.',
          });
        }

        for (const b of ballots) {
          try {
            if (!b.integrityValid) throw new Error('SHA-256 ballot integrity hash mismatch.');
            const decoded = cryptoService.hybridDecryptBallot(
              {
                electionId: b.electionId,
                ciphertextBase64: b.encryptedBallot,
                ivBase64: b.iv,
                authTagBase64: b.authTag,
                wrappedKeyBase64: b.wrappedAesKey,
                clientNonce: b.clientNonce,
                ballotIntegrityHash: b.ballotIntegrityHash,
              },
              activePrivateKey
            );
            const cId = Number(decoded.candidateId);
            if (!voteCountMap.has(cId)) throw new Error(`Invalid candidate ID ${cId} in decrypted ballot.`);
            voteCountMap.set(cId, voteCountMap.get(cId) + 1);
            totalValid += 1;
          } catch (decryptErr) {
            totalRejected += 1;
            rejectedDetails.push({
              ballotIndex: b.ballotIndex,
              ballotIntegrityHash: b.ballotIntegrityHash,
              reason: decryptErr.message,
            });
          }
        }
        activePrivateKey = null;
      }

      const voteCounts = candidateIds.map((id) => voteCountMap.get(id) || 0);
      const resultsRecordHash = cryptoService.computeResultsRecordHash({
        electionId,
        candidateIds,
        voteCounts,
        totalAccepted: ballots.length,
        totalValid,
        totalRejected,
      });

      const published = await ContractService.publishResults({
        electionId,
        candidateIds,
        voteCounts,
        totalValidBallots: totalValid,
        totalRejectedBallots: totalRejected,
        resultsRecordHash,
      });

      return res.status(200).json({
        success: true,
        message: 'Election results decrypted, verified, and published immutably on-chain.',
        tally: {
          electionId,
          totalAcceptedBallots: ballots.length,
          totalValidBallots: totalValid,
          totalRejectedBallots: totalRejected,
          rejectedDetails,
          resultsRecordHash,
          txHash: published.txHash,
          blockNumber: published.blockNumber,
          candidates: candidates.map((c, i) => ({
            id: c.id,
            name: c.name,
            party: c.party,
            symbol: c.symbol,
            voteCount: voteCounts[i],
            percentage: totalValid > 0 ? Number(((voteCounts[i] / totalValid) * 100).toFixed(2)) : 0,
          })),
        },
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  // ==========================================================
  // ADMIN USER MANAGEMENT
  // ==========================================================

  listAdminUsers: async (req, res, next) => {
    try {
      const users = await AdminUserRepository.getAll();
      return res.status(200).json({ success: true, count: users.length, data: users });
    } catch (err) {
      next(err);
    }
  },

  createAdminUser: async (req, res, next) => {
    try {
      const { username, fullName, email, role, password } = req.body;
      const existing = await AdminUserRepository.findByUsername(username);
      if (existing) return res.status(409).json({ success: false, message: `Admin username "${username}" already exists.` });
      const created = await AdminUserRepository.create({ username, fullName, email, role, password });
      return res.status(201).json({ success: true, message: `Admin user "${created.username}" created.`, data: created });
    } catch (err) {
      next(err);
    }
  },

  updateAdminUser: async (req, res, next) => {
    try {
      const targetUsername = req.params.username.toLowerCase().trim();
      const target = await AdminUserRepository.findByUsername(targetUsername);
      if (!target) return res.status(404).json({ success: false, message: `Admin user "${targetUsername}" not found.` });

      const { fullName, email, role, isActive, password } = req.body;
      if (targetUsername === req.admin.username && isActive === false) {
        return res.status(400).json({ success: false, message: 'You cannot disable your own active admin session.' });
      }
      const removingSuper =
        target.role === 'super_admin' && target.isActive && ((role !== undefined && role !== 'super_admin') || isActive === false);
      if (removingSuper && (await AdminUserRepository.countActiveSuperAdmins()) <= 1) {
        return res.status(400).json({ success: false, message: 'At least one active super_admin account must remain.' });
      }

      const updates = {};
      if (fullName !== undefined) updates.fullName = fullName.trim();
      if (email !== undefined) updates.email = email.trim().toLowerCase();
      if (role !== undefined) updates.role = role;
      if (isActive !== undefined) updates.isActive = isActive;
      if (password !== undefined) updates.password = password;

      const updated = await AdminUserRepository.updateByUsername(targetUsername, updates);
      return res.status(200).json({ success: true, message: `Admin user "${targetUsername}" updated.`, data: updated });
    } catch (err) {
      next(err);
    }
  },

  deleteAdminUser: async (req, res, next) => {
    try {
      const targetUsername = req.params.username.toLowerCase().trim();
      if (targetUsername === req.admin.username) {
        return res.status(400).json({ success: false, message: 'You cannot delete your own active admin account.' });
      }
      const target = await AdminUserRepository.findByUsername(targetUsername);
      if (!target) return res.status(404).json({ success: false, message: `Admin user "${targetUsername}" not found.` });
      if (target.role === 'super_admin' && target.isActive && (await AdminUserRepository.countActiveSuperAdmins()) <= 1) {
        return res.status(400).json({ success: false, message: 'Cannot delete the last active super_admin account.' });
      }
      await AdminUserRepository.deleteByUsername(targetUsername);
      return res.status(200).json({ success: true, message: `Admin user "${targetUsername}" removed.` });
    } catch (err) {
      next(err);
    }
  },

  // ==========================================================
  // ADMIN STUDENT / VOTER APPROVAL & MANAGEMENT
  // ==========================================================

  listVoters: async (req, res, next) => {
    try {
      const { constituency, status, search } = req.query;
      const [voters, stats] = await Promise.all([
        VoterRepository.getAll({ constituency, status, search }),
        VoterRepository.getStats(),
      ]);
      return res.status(200).json({ success: true, count: voters.length, stats, data: voters });
    } catch (err) {
      next(err);
    }
  },

  createVoter: async (req, res, next) => {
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
        isWhitelisted,
        walletAddress,
      } = req.body;
      const cleanEpic = epic.toUpperCase().trim();
      const existing = await VoterRepository.findByEpic(cleanEpic);
      if (existing) {
        return res.status(409).json({ success: false, message: `Student with ID ${cleanEpic} already exists.` });
      }

      const { salt, hash } = cryptoService.hashVoterCredential(cleanEpic, aadhaarLast4);
      const approved = isWhitelisted !== undefined ? Boolean(isWhitelisted) : true;
      const normalizedWallet = walletAddress && ethers.isAddress(walletAddress) ? walletAddress.toLowerCase() : null;

      const created = await VoterRepository.createOrUpdate({
        epic: cleanEpic,
        fullName,
        collegeName,
        department: department || constituency,
        yearOfStudy,
        email,
        constituency,
        credentialSalt: salt,
        credentialHash: hash,
        randomVoterId: cryptoService.generateRandomHex(24),
        voterAddress: normalizedWallet,
        walletVerified: false,
        approvalStatus: approved ? 'approved' : 'pending',
        approvedBy: approved ? req.admin.username : '',
        approvedAt: approved ? new Date().toISOString() : null,
        isWhitelisted: approved,
        hasVoted: false,
        votedElections: [],
      });

      return res.status(201).json({
        success: true,
        message: `Student ${cleanEpic} enrolled (${approved ? 'approved' : 'pending'}).`,
        data: VoterRepository.sanitizeVoter(created),
      });
    } catch (err) {
      next(err);
    }
  },

  approveVoter: async (req, res, next) => {
    try {
      const cleanEpic = req.params.epic.toUpperCase().trim();
      const existing = await VoterRepository.findByEpic(cleanEpic);
      if (!existing) return res.status(404).json({ success: false, message: `Student ${cleanEpic} not found.` });

      const updated = await VoterRepository.updateByEpic(cleanEpic, {
        approvalStatus: 'approved',
        isWhitelisted: true,
        rejectionReason: '',
        approvedBy: req.admin.username,
        approvedAt: new Date().toISOString(),
      });

      return res.status(200).json({
        success: true,
        message: `Student ${cleanEpic} approved! They can now log in, connect MetaMask, and vote.`,
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  },

  rejectVoter: async (req, res, next) => {
    try {
      const cleanEpic = req.params.epic.toUpperCase().trim();
      const { reason = '' } = req.body || {};
      const existing = await VoterRepository.findByEpic(cleanEpic);
      if (!existing) return res.status(404).json({ success: false, message: `Student ${cleanEpic} not found.` });
      if (existing.hasVoted) {
        return res.status(409).json({ success: false, message: 'Cannot reject a student whose ballot is already recorded on-chain.' });
      }

      const updated = await VoterRepository.updateByEpic(cleanEpic, {
        approvalStatus: 'rejected',
        isWhitelisted: false,
        rejectionReason: String(reason || '').trim(),
      });

      // Revoke on-chain commitment if present
      const cInfo = VoterRepository.getCommitment(existing, 1);
      if (cInfo && cInfo.registeredOnChain && existing.voterAddress && ContractService.isReady() && ContractService.hasWriteSigner()) {
        try {
          await ContractService.revokeVoterCommitment(1, cInfo.commitment, existing.voterAddress);
          await VoterRepository.setCommitment(cleanEpic, 1, { ...cInfo, registeredOnChain: false });
        } catch (chainErr) {
          console.warn(`[Admin] Could not revoke commitment on-chain for ${cleanEpic}: ${chainErr.message}`);
        }
      }

      return res.status(200).json({
        success: true,
        message: `Student ${cleanEpic} rejected.`,
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  },

  updateVoter: async (req, res, next) => {
    try {
      const cleanEpic = req.params.epic.toUpperCase().trim();
      const existing = await VoterRepository.findByEpic(cleanEpic);
      if (!existing) return res.status(404).json({ success: false, message: `Student ${cleanEpic} not found.` });

      const { fullName, constituency, collegeName, department, yearOfStudy, isWhitelisted, approvalStatus, rejectionReason } = req.body;
      const updates = {};
      if (fullName !== undefined) updates.fullName = fullName.trim();
      if (constituency !== undefined) updates.constituency = constituency.trim();
      if (collegeName !== undefined) updates.collegeName = collegeName.trim();
      if (department !== undefined) updates.department = department.trim();
      if (yearOfStudy !== undefined) updates.yearOfStudy = yearOfStudy.trim();
      if (rejectionReason !== undefined) updates.rejectionReason = String(rejectionReason).trim();

      if (approvalStatus === 'approved' || isWhitelisted === true) {
        updates.approvalStatus = 'approved';
        updates.isWhitelisted = true;
        updates.rejectionReason = '';
        updates.approvedBy = req.admin.username;
        updates.approvedAt = new Date().toISOString();
      } else if (approvalStatus === 'rejected' || isWhitelisted === false) {
        updates.approvalStatus = 'rejected';
        updates.isWhitelisted = false;
      }

      const updated = await VoterRepository.updateByEpic(cleanEpic, updates);
      if (updates.isWhitelisted === false && existing.voterAddress && ContractService.isReady() && ContractService.hasWriteSigner()) {
        const cInfo = VoterRepository.getCommitment(existing, 1);
        if (cInfo && cInfo.registeredOnChain && !existing.hasVoted) {
          try {
            await ContractService.revokeVoterCommitment(1, cInfo.commitment, existing.voterAddress);
            await VoterRepository.setCommitment(cleanEpic, 1, { ...cInfo, registeredOnChain: false });
          } catch (chainErr) {
            console.warn(`[Admin] Revocation warning: ${chainErr.message}`);
          }
        }
      }
      return res.status(200).json({ success: true, message: `Student ${cleanEpic} updated.`, data: updated });
    } catch (err) {
      next(err);
    }
  },

  registerVoterOnChain: async (req, res, next) => {
    try {
      const cleanEpic = req.params.epic.toUpperCase().trim();
      const electionId = Number(req.body.electionId || 1);
      const voter = await VoterRepository.findByEpic(cleanEpic);
      if (!voter) return res.status(404).json({ success: false, message: 'Student not found.' });
      const sanitized = VoterRepository.sanitizeVoter(voter);
      if (sanitized.approvalStatus !== 'approved') {
        return res.status(400).json({ success: false, message: 'Student must be approved before registering on-chain.' });
      }
      if (!voter.voterAddress) {
        return res.status(400).json({ success: false, message: 'Student has not connected and verified MetaMask yet.' });
      }

      let cInfo = VoterRepository.getCommitment(voter, electionId);
      if (!cInfo) {
        const created = cryptoService.createVoterCommitment(electionId, voter.randomVoterId);
        cInfo = { commitment: created.commitment, salt: created.salt, registeredOnChain: false };
      }

      const result = await ContractService.registerVoterCommitment(electionId, cInfo.commitment, voter.voterAddress);
      await VoterRepository.setCommitment(cleanEpic, electionId, { ...cInfo, registeredOnChain: true });

      return res.status(200).json({
        success: true,
        message: `Student commitment registered on-chain for Election #${electionId} (zero PII exposed).`,
        commitment: cInfo.commitment,
        txHash: result.txHash,
      });
    } catch (err) {
      if (err.statusCode) return res.status(err.statusCode).json({ success: false, message: err.message });
      next(err);
    }
  },

  deleteVoter: async (req, res, next) => {
    try {
      const cleanEpic = req.params.epic.toUpperCase().trim();
      const existing = await VoterRepository.findByEpic(cleanEpic);
      if (!existing) return res.status(404).json({ success: false, message: `Student ${cleanEpic} not found.` });
      if (existing.hasVoted) {
        return res.status(409).json({ success: false, message: 'Cannot remove a student whose ballot has already been cast on-chain.' });
      }
      const cInfo = VoterRepository.getCommitment(existing, 1);
      if (cInfo && cInfo.registeredOnChain && existing.voterAddress && ContractService.isReady() && ContractService.hasWriteSigner()) {
        try {
          await ContractService.revokeVoterCommitment(1, cInfo.commitment, existing.voterAddress);
        } catch (err) {
          console.warn(`[Admin] Revocation warning: ${err.message}`);
        }
      }
      await VoterRepository.deleteByEpic(cleanEpic);
      return res.status(200).json({ success: true, message: `Student ${cleanEpic} removed from registry.` });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = adminController;
