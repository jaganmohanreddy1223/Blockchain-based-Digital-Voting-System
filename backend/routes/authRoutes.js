const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');
const validateMiddleware = require('../middleware/validateMiddleware');

const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  return authMiddleware(req, res, next);
};

// Classroom student registration (defaults to pending approval)
router.post('/register', validateMiddleware.validateRegister, authController.register);

// Public approval status lookup (requires Student ID + verification secret)
router.post('/check-status', authController.checkRegistrationStatus);

// ECDSA Digital Signature Challenge & MetaMask Verification
router.post('/challenge', authController.issueChallenge);
router.post('/verify-wallet', optionalAuth, authController.verifyWallet);

// Request & Verify OTP for approved student
router.post('/request-otp', validateMiddleware.validateEpicRequest, authController.requestOtp);
router.post('/verify-otp', validateMiddleware.validateOtpVerification, authController.verifyOtp);

// Prepare & register salted SHA-256 voter commitment on-chain (zero PII)
router.post('/prepare-commitment', authMiddleware, authController.prepareCommitment);

// Get Authenticated Student Status (+ live on-chain eligibility)
router.get('/status', authMiddleware, authController.getStatus);

module.exports = router;
