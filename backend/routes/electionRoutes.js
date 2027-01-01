const express = require('express');
const router = express.Router();
const electionController = require('../controllers/electionController');

router.get('/schedule', electionController.getSchedule);
router.get('/network', electionController.getNetwork);
router.get('/', electionController.listElections);
router.get('/:electionId/share', electionController.getShareInfo);
router.get('/:electionId/public-key', electionController.getPublicKey);
router.get('/:electionId/verify', electionController.verifyElection);
router.get('/:electionId', electionController.getElectionById);

module.exports = router;
