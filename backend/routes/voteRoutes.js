const express = require('express');
const router = express.Router();
const voteController = require('../controllers/voteController');
const authMiddleware = require('../middleware/authMiddleware');

// Submit encrypted ballot directly (no MetaMask or manual whitelisting required)
router.post('/cast-encrypted', authMiddleware, voteController.castEncryptedBallot);

// Record & verify encrypted ballot transaction submitted directly via MetaMask
router.post('/record-receipt', authMiddleware, voteController.recordReceipt);

// Independently verify a ballot transaction & SHA-256 integrity hash
router.get('/verify/:txHash', voteController.verifyReceipt);

// View Published On-Chain Election Results (with percentages)
router.get('/results', voteController.getResults);
router.get('/results/:electionId', voteController.getResults);

module.exports = router;
