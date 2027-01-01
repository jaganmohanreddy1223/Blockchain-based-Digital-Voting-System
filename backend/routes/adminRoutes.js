const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { requireAdmin, requireRole } = require('../middleware/adminMiddleware');
const validateMiddleware = require('../middleware/validateMiddleware');

// Admin Authentication
router.post('/login', validateMiddleware.validateAdminLogin, adminController.login);

// Protected Admin Routes
router.use(requireAdmin);

router.get('/me', adminController.getOverview);

// Election & Candidate Management (locked once voting begins)
router.post('/elections', requireRole('super_admin', 'election_officer'), adminController.createElection);
router.post('/elections/:electionId/candidates', requireRole('super_admin', 'election_officer'), adminController.addCandidate);
router.put('/elections/:electionId/candidates/:candidateId', requireRole('super_admin', 'election_officer'), adminController.updateCandidate);
router.delete('/elections/:electionId/candidates/:candidateId', requireRole('super_admin', 'election_officer'), adminController.removeCandidate);
router.post('/elections/:electionId/start', requireRole('super_admin', 'election_officer'), adminController.startElection);
router.post('/elections/:electionId/close', requireRole('super_admin', 'election_officer'), adminController.closeElection);

// Encrypted Ballot Monitoring (read-only), Vote Count Preview & Authorized Result Declaration
router.get('/elections/:electionId/ballots', adminController.monitorBallots);
router.post('/elections/:electionId/preview-tally', requireRole('super_admin'), adminController.previewTally);
router.post('/elections/:electionId/tally-publish', requireRole('super_admin'), adminController.tallyAndPublishResults);

// Admin User Management
router.get('/users', adminController.listAdminUsers);
router.post('/users', requireRole('super_admin'), validateMiddleware.validateCreateAdminUser, adminController.createAdminUser);
router.patch('/users/:username', requireRole('super_admin'), validateMiddleware.validateUpdateAdminUser, adminController.updateAdminUser);
router.delete('/users/:username', requireRole('super_admin'), adminController.deleteAdminUser);

// Admin Student / Voter Approval & Management
router.get('/voters', adminController.listVoters);
router.post('/voters', requireRole('super_admin', 'election_officer'), validateMiddleware.validateRegister, adminController.createVoter);
router.post('/voters/:epic/approve', requireRole('super_admin', 'election_officer'), adminController.approveVoter);
router.post('/voters/:epic/reject', requireRole('super_admin', 'election_officer'), adminController.rejectVoter);
router.patch('/voters/:epic', requireRole('super_admin', 'election_officer'), validateMiddleware.validateAdminUpdateVoter, adminController.updateVoter);
router.post('/voters/:epic/register-onchain', requireRole('super_admin', 'election_officer'), adminController.registerVoterOnChain);
router.delete('/voters/:epic', requireRole('super_admin', 'election_officer'), adminController.deleteVoter);

module.exports = router;
