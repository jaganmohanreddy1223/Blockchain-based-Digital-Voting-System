// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title DigitalBallot
 * @notice Tamper-evident, privacy-preserving digital voting contract using:
 *         - SHA-256 salted voter commitments (no PII stored on-chain)
 *         - Hybrid encrypted ballot envelopes (AES-256-GCM ciphertext/IV/authTag + RSA-OAEP wrapped AES key)
 *         - SHA-256 ballot integrity hashes stored immutably on-chain
 *         - Role-Based Access Control (OpenZeppelin AccessControl)
 *
 * PRIVACY & TRUST LIMITATIONS:
 *   1. Public blockchain transactions always reveal `msg.sender` (the submitting wallet address),
 *      gas fee metadata, and `block.timestamp`. Even without storing voter names/EPICs or
 *      plaintext choices, timing and wallet metadata remain publicly observable.
 *   2. AES-256-GCM is NOT homomorphic. Post-election tallying requires an authorized key holder
 *      (`TALLY_ROLE`) with the election RSA private key to decrypt accepted ballots and publish
 *      verifiable counts. Anyone can independently verify encrypted ballot integrity hashes and
 *      compare accepted ballot counts against published totals.
 */
contract DigitalBallot is AccessControl, ReentrancyGuard {
    bytes32 public constant ELECTION_ADMIN_ROLE = keccak256("ELECTION_ADMIN_ROLE");
    bytes32 public constant REGISTRAR_ROLE = keccak256("REGISTRAR_ROLE");
    bytes32 public constant TALLY_ROLE = keccak256("TALLY_ROLE");

    enum ElectionStatus {
        Created,
        Active,
        Closed,
        Tallied
    }

    struct Election {
        uint256 id;
        string title;
        bytes32 electionRecordHash;
        string publicKeyPem;
        bytes32 publicKeyHash;
        uint64 startTime;
        uint64 endTime;
        ElectionStatus status;
        uint256 acceptedBallots;
        address createdBy;
        uint64 createdAt;
    }

    struct Candidate {
        uint256 id;
        string name;
        string party;
        string symbol;
        bytes32 metadataHash;
        bool exists;
    }

    struct EncryptedBallot {
        uint256 ballotIndex;
        uint256 electionId;
        string encryptedBallot;   // Base64 AES-256-GCM ciphertext
        string iv;                // Base64 12-byte IV
        string authTag;           // Base64 16-byte GCM authentication tag
        string wrappedAesKey;     // Base64 RSA-OAEP-SHA256 wrapped AES-256 key
        bytes32 ballotIntegrityHash; // Domain-separated SHA-256 hash of canonical ballot envelope
        string clientNonce;       // Unique client nonce bound inside integrity hash
        uint64 submittedAt;
    }

    struct PublishedResults {
        uint256[] candidateIds;
        uint256[] voteCounts;
        uint256 totalAcceptedBallots;
        uint256 totalValidBallots;
        uint256 totalRejectedBallots;
        bytes32 resultsRecordHash;
        address publishedBy;
        uint64 publishedAt;
        bool isPublished;
    }

    uint256 public nextElectionId = 1;

    // electionId => Election
    mapping(uint256 => Election) public elections;

    // electionId => candidateId => Candidate
    mapping(uint256 => mapping(uint256 => Candidate)) private candidates;
    mapping(uint256 => uint256[]) private electionCandidateIds;

    // electionId => voterCommitment (salted SHA-256 bytes32) => eligible?
    mapping(uint256 => mapping(bytes32 => bool)) public isCommitmentEligible;
    // electionId => voterCommitment => already voted?
    mapping(uint256 => mapping(bytes32 => bool)) public hasCommitmentVoted;
    // electionId => wallet => authorized commitment (prevents commitment theft/front-running)
    mapping(uint256 => mapping(address => bytes32)) public walletCommitment;
    // electionId => wallet => already voted?
    mapping(uint256 => mapping(address => bool)) public hasWalletVoted;
    // electionId => ballotIntegrityHash => exists? (prevents exact ciphertext replay)
    mapping(uint256 => mapping(bytes32 => bool)) public ballotIntegrityExists;
    // electionId => append-only encrypted ballot records (cannot be edited or deleted)
    mapping(uint256 => EncryptedBallot[]) private electionBallots;
    // electionId => finalized tally results
    mapping(uint256 => PublishedResults) private electionResults;
    // electionId => candidateId => published vote count
    mapping(uint256 => mapping(uint256 => uint256)) public publishedCandidateVotes;

    // Events (NEVER emit personal voter info or plaintext ballot choices)
    event ElectionCreated(
        uint256 indexed electionId,
        bytes32 electionRecordHash,
        bytes32 publicKeyHash,
        uint64 startTime,
        uint64 endTime
    );
    event ElectionConfigured(
        uint256 indexed electionId,
        bytes32 electionRecordHash,
        uint64 startTime,
        uint64 endTime
    );
    event ElectionStatusChanged(uint256 indexed electionId, ElectionStatus status, uint64 timestamp);
    event CandidateAdded(uint256 indexed electionId, uint256 indexed candidateId, bytes32 metadataHash);
    event CandidateUpdated(uint256 indexed electionId, uint256 indexed candidateId, bytes32 metadataHash);
    event CandidateRemoved(uint256 indexed electionId, uint256 indexed candidateId);
    event VoterCommitmentRegistered(uint256 indexed electionId, bytes32 indexed voterCommitment);
    event VoterCommitmentRevoked(uint256 indexed electionId, bytes32 indexed voterCommitment);
    event EncryptedBallotSubmitted(
        uint256 indexed electionId,
        uint256 indexed ballotIndex,
        bytes32 indexed ballotIntegrityHash,
        uint64 timestamp
    );
    event ResultsPublished(
        uint256 indexed electionId,
        uint256 totalAcceptedBallots,
        uint256 totalValidBallots,
        uint256 totalRejectedBallots,
        bytes32 resultsRecordHash,
        address indexed publishedBy
    );

    modifier electionExists(uint256 electionId) {
        require(elections[electionId].id != 0, "Election does not exist");
        _;
    }

    constructor(address initialAdmin) {
        address admin = initialAdmin == address(0) ? msg.sender : initialAdmin;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ELECTION_ADMIN_ROLE, admin);
        _grantRole(REGISTRAR_ROLE, admin);
        _grantRole(TALLY_ROLE, admin);
    }

    // =========================================================
    // 1. ELECTION CREATION & CONFIGURATION
    // =========================================================

    function createElection(
        string calldata title,
        bytes32 electionRecordHash,
        string calldata publicKeyPem,
        bytes32 publicKeyHash,
        uint64 startTime,
        uint64 endTime
    ) external onlyRole(ELECTION_ADMIN_ROLE) returns (uint256 electionId) {
        require(bytes(title).length > 0, "Election title required");
        require(bytes(publicKeyPem).length > 0, "Election public key PEM required");
        require(publicKeyHash != bytes32(0), "Public key hash required");
        require(electionRecordHash != bytes32(0), "Election record hash required");
        require(endTime > startTime, "End time must be after start time");

        electionId = nextElectionId++;
        elections[electionId] = Election({
            id: electionId,
            title: title,
            electionRecordHash: electionRecordHash,
            publicKeyPem: publicKeyPem,
            publicKeyHash: publicKeyHash,
            startTime: startTime,
            endTime: endTime,
            status: ElectionStatus.Created,
            acceptedBallots: 0,
            createdBy: msg.sender,
            createdAt: uint64(block.timestamp)
        });

        emit ElectionCreated(electionId, electionRecordHash, publicKeyHash, startTime, endTime);
    }

    function updateElectionConfig(
        uint256 electionId,
        string calldata title,
        bytes32 electionRecordHash,
        uint64 startTime,
        uint64 endTime
    ) external onlyRole(ELECTION_ADMIN_ROLE) electionExists(electionId) {
        Election storage e = elections[electionId];
        require(e.status == ElectionStatus.Created, "Cannot modify election after voting has started");
        require(bytes(title).length > 0, "Election title required");
        require(electionRecordHash != bytes32(0), "Election record hash required");
        require(endTime > startTime, "End time must be after start time");

        e.title = title;
        e.electionRecordHash = electionRecordHash;
        e.startTime = startTime;
        e.endTime = endTime;

        emit ElectionConfigured(electionId, electionRecordHash, startTime, endTime);
    }

    function startElection(uint256 electionId)
        external
        onlyRole(ELECTION_ADMIN_ROLE)
        electionExists(electionId)
    {
        Election storage e = elections[electionId];
        require(e.status == ElectionStatus.Created, "Election already started or closed");
        require(electionCandidateIds[electionId].length >= 2, "At least 2 candidates required");
        require(block.timestamp <= e.endTime, "Election end time has already passed");

        e.status = ElectionStatus.Active;
        emit ElectionStatusChanged(electionId, ElectionStatus.Active, uint64(block.timestamp));
    }

    function closeElection(uint256 electionId)
        external
        onlyRole(ELECTION_ADMIN_ROLE)
        electionExists(electionId)
    {
        Election storage e = elections[electionId];
        require(e.status == ElectionStatus.Active, "Election is not active");

        e.status = ElectionStatus.Closed;
        emit ElectionStatusChanged(electionId, ElectionStatus.Closed, uint64(block.timestamp));
    }

    // =========================================================
    // 2. CANDIDATE MANAGEMENT (LOCKED ONCE VOTING BEGINS)
    // =========================================================

    function addCandidate(
        uint256 electionId,
        uint256 candidateId,
        string calldata name,
        string calldata party,
        string calldata symbol,
        bytes32 metadataHash
    ) external onlyRole(ELECTION_ADMIN_ROLE) electionExists(electionId) {
        Election storage e = elections[electionId];
        require(e.status == ElectionStatus.Created, "Candidates are locked once voting begins");
        require(block.timestamp < e.startTime || e.acceptedBallots == 0, "Cannot add candidates after voting starts");
        require(candidateId > 0, "Candidate ID must be positive");
        require(bytes(name).length > 0, "Candidate name required");
        require(!candidates[electionId][candidateId].exists, "Candidate ID already registered");

        candidates[electionId][candidateId] = Candidate({
            id: candidateId,
            name: name,
            party: party,
            symbol: symbol,
            metadataHash: metadataHash,
            exists: true
        });
        electionCandidateIds[electionId].push(candidateId);

        emit CandidateAdded(electionId, candidateId, metadataHash);
    }

    function updateCandidate(
        uint256 electionId,
        uint256 candidateId,
        string calldata name,
        string calldata party,
        string calldata symbol,
        bytes32 metadataHash
    ) external onlyRole(ELECTION_ADMIN_ROLE) electionExists(electionId) {
        Election storage e = elections[electionId];
        require(e.status == ElectionStatus.Created, "Candidates are locked once voting begins");
        require(candidates[electionId][candidateId].exists, "Candidate not found");
        require(bytes(name).length > 0, "Candidate name required");

        Candidate storage c = candidates[electionId][candidateId];
        c.name = name;
        c.party = party;
        c.symbol = symbol;
        c.metadataHash = metadataHash;

        emit CandidateUpdated(electionId, candidateId, metadataHash);
    }

    function removeCandidate(
        uint256 electionId,
        uint256 candidateId
    ) external onlyRole(ELECTION_ADMIN_ROLE) electionExists(electionId) {
        Election storage e = elections[electionId];
        require(e.status == ElectionStatus.Created, "Candidates are locked once voting begins");
        require(candidates[electionId][candidateId].exists, "Candidate not found");

        delete candidates[electionId][candidateId];
        uint256[] storage ids = electionCandidateIds[electionId];
        for (uint256 i = 0; i < ids.length; i++) {
            if (ids[i] == candidateId) {
                ids[i] = ids[ids.length - 1];
                ids.pop();
                break;
            }
        }

        emit CandidateRemoved(electionId, candidateId);
    }

    // =========================================================
    // 3. VOTER ELIGIBILITY (COMMITMENTS ONLY - ZERO PII ON-CHAIN)
    // =========================================================

    function registerVoterCommitment(
        uint256 electionId,
        bytes32 voterCommitment,
        address voterWallet
    ) external onlyRole(REGISTRAR_ROLE) electionExists(electionId) {
        _registerCommitment(electionId, voterCommitment, voterWallet);
    }

    function batchRegisterVoterCommitments(
        uint256 electionId,
        bytes32[] calldata commitments,
        address[] calldata wallets
    ) external onlyRole(REGISTRAR_ROLE) electionExists(electionId) {
        require(commitments.length == wallets.length, "Array length mismatch");
        require(commitments.length > 0 && commitments.length <= 200, "Invalid batch size");

        for (uint256 i = 0; i < commitments.length; i++) {
            _registerCommitment(electionId, commitments[i], wallets[i]);
        }
    }

    function _registerCommitment(
        uint256 electionId,
        bytes32 voterCommitment,
        address voterWallet
    ) internal {
        require(elections[electionId].status == ElectionStatus.Created || elections[electionId].status == ElectionStatus.Active, "Registration closed");
        require(voterCommitment != bytes32(0), "Invalid commitment hash");
        require(voterWallet != address(0), "Invalid voter wallet");
        require(!isCommitmentEligible[electionId][voterCommitment], "Commitment already registered");
        require(!hasCommitmentVoted[electionId][voterCommitment], "Commitment already voted");
        require(walletCommitment[electionId][voterWallet] == bytes32(0), "Wallet already bound to a commitment");

        isCommitmentEligible[electionId][voterCommitment] = true;
        walletCommitment[electionId][voterWallet] = voterCommitment;

        emit VoterCommitmentRegistered(electionId, voterCommitment);
    }

    function revokeVoterCommitment(
        uint256 electionId,
        bytes32 voterCommitment,
        address voterWallet
    ) external onlyRole(REGISTRAR_ROLE) electionExists(electionId) {
        require(isCommitmentEligible[electionId][voterCommitment], "Commitment not registered");
        require(!hasCommitmentVoted[electionId][voterCommitment], "Cannot revoke after vote cast");
        require(walletCommitment[electionId][voterWallet] == voterCommitment, "Wallet commitment mismatch");

        isCommitmentEligible[electionId][voterCommitment] = false;
        delete walletCommitment[electionId][voterWallet];

        emit VoterCommitmentRevoked(electionId, voterCommitment);
    }

    // =========================================================
    // 4. ENCRYPTED BALLOT SUBMISSION (APPEND-ONLY, IMMUTABLE)
    // =========================================================

    function submitEncryptedBallot(
        uint256 electionId,
        bytes32 voterCommitment,
        string calldata encryptedBallot,
        string calldata iv,
        string calldata authTag,
        string calldata wrappedAesKey,
        bytes32 ballotIntegrityHash,
        string calldata clientNonce
    ) external nonReentrant electionExists(electionId) returns (uint256 ballotIndex) {
        Election storage e = elections[electionId];

        require(e.status == ElectionStatus.Active, "Election is not active");
        require(block.timestamp >= e.startTime, "Voting period has not started yet");
        require(block.timestamp <= e.endTime, "Voting period has ended");

        // Strict eligibility & duplicate-voting prevention
        require(voterCommitment != bytes32(0), "Invalid voter commitment");
        require(isCommitmentEligible[electionId][voterCommitment], "Voter commitment is not eligible");
        require(walletCommitment[electionId][msg.sender] == voterCommitment, "Wallet not authorized for this commitment");
        require(!hasCommitmentVoted[electionId][voterCommitment], "Duplicate voting prevented: commitment already used");
        require(!hasWalletVoted[electionId][msg.sender], "Duplicate voting prevented: wallet already voted");

        // Envelope validation
        require(bytes(encryptedBallot).length > 0, "Encrypted ballot required");
        require(bytes(iv).length > 0, "Initialization vector required");
        require(bytes(authTag).length > 0, "Authentication tag required");
        require(bytes(wrappedAesKey).length > 0, "Wrapped AES key required");
        require(ballotIntegrityHash != bytes32(0), "Ballot integrity hash required");
        require(bytes(clientNonce).length > 0, "Client nonce required");
        require(!ballotIntegrityExists[electionId][ballotIntegrityHash], "Duplicate ballot integrity hash");

        // Mark used before appending (checks-effects-interactions)
        hasCommitmentVoted[electionId][voterCommitment] = true;
        hasWalletVoted[electionId][msg.sender] = true;
        ballotIntegrityExists[electionId][ballotIntegrityHash] = true;

        ballotIndex = electionBallots[electionId].length;
        electionBallots[electionId].push(
            EncryptedBallot({
                ballotIndex: ballotIndex,
                electionId: electionId,
                encryptedBallot: encryptedBallot,
                iv: iv,
                authTag: authTag,
                wrappedAesKey: wrappedAesKey,
                ballotIntegrityHash: ballotIntegrityHash,
                clientNonce: clientNonce,
                submittedAt: uint64(block.timestamp)
            })
        );
        e.acceptedBallots += 1;

        // Emit minimal event: NO plaintext candidate, NO voter identity, NO msg.sender paired with choice
        emit EncryptedBallotSubmitted(electionId, ballotIndex, ballotIntegrityHash, uint64(block.timestamp));
    }

    // =========================================================
    // 5. AUTHORIZED RESULT PUBLICATION
    // =========================================================

    function publishResults(
        uint256 electionId,
        uint256[] calldata candidateIds,
        uint256[] calldata voteCounts,
        uint256 totalValidBallots,
        uint256 totalRejectedBallots,
        bytes32 resultsRecordHash
    ) external onlyRole(TALLY_ROLE) electionExists(electionId) {
        Election storage e = elections[electionId];
        require(
            e.status == ElectionStatus.Closed || (e.status == ElectionStatus.Active && block.timestamp > e.endTime),
            "Election must be closed before publishing results"
        );
        require(!electionResults[electionId].isPublished, "Results already published");
        require(candidateIds.length == voteCounts.length, "Candidate/vote array mismatch");
        require(candidateIds.length > 0, "At least one candidate required");
        require(resultsRecordHash != bytes32(0), "Results record hash required");

        uint256 totalAccepted = electionBallots[electionId].length;
        require(
            totalValidBallots + totalRejectedBallots == totalAccepted,
            "Tallied plus rejected ballots must equal accepted ballots"
        );

        uint256 sumVotes = 0;
        for (uint256 i = 0; i < candidateIds.length; i++) {
            uint256 cId = candidateIds[i];
            require(candidates[electionId][cId].exists, "Invalid candidate ID in results");
            // Prevent duplicate candidate IDs in results array
            for (uint256 j = 0; j < i; j++) {
                require(candidateIds[j] != cId, "Duplicate candidate ID in results");
            }
            sumVotes += voteCounts[i];
            publishedCandidateVotes[electionId][cId] = voteCounts[i];
        }
        require(sumVotes == totalValidBallots, "Sum of candidate votes must equal total valid ballots");

        e.status = ElectionStatus.Tallied;
        electionResults[electionId] = PublishedResults({
            candidateIds: candidateIds,
            voteCounts: voteCounts,
            totalAcceptedBallots: totalAccepted,
            totalValidBallots: totalValidBallots,
            totalRejectedBallots: totalRejectedBallots,
            resultsRecordHash: resultsRecordHash,
            publishedBy: msg.sender,
            publishedAt: uint64(block.timestamp),
            isPublished: true
        });

        emit ElectionStatusChanged(electionId, ElectionStatus.Tallied, uint64(block.timestamp));
        emit ResultsPublished(
            electionId,
            totalAccepted,
            totalValidBallots,
            totalRejectedBallots,
            resultsRecordHash,
            msg.sender
        );
    }

    // =========================================================
    // 6. VIEW & VERIFICATION FUNCTIONS
    // =========================================================

    function getElection(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (Election memory)
    {
        return elections[electionId];
    }

    function getElectionCount() external view returns (uint256) {
        return nextElectionId - 1;
    }

    function getCandidates(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (Candidate[] memory list)
    {
        uint256[] storage ids = electionCandidateIds[electionId];
        list = new Candidate[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            list[i] = candidates[electionId][ids[i]];
        }
    }

    function getCandidate(uint256 electionId, uint256 candidateId)
        external
        view
        electionExists(electionId)
        returns (Candidate memory)
    {
        require(candidates[electionId][candidateId].exists, "Candidate not found");
        return candidates[electionId][candidateId];
    }

    function getVoterStatus(uint256 electionId, address voterWallet)
        external
        view
        electionExists(electionId)
        returns (bool eligible, bool voted, bytes32 commitment)
    {
        commitment = walletCommitment[electionId][voterWallet];
        eligible = commitment != bytes32(0) && isCommitmentEligible[electionId][commitment];
        voted = hasWalletVoted[electionId][voterWallet] || (commitment != bytes32(0) && hasCommitmentVoted[electionId][commitment]);
    }

    function getBallotCount(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (uint256)
    {
        return electionBallots[electionId].length;
    }

    function getEncryptedBallot(uint256 electionId, uint256 ballotIndex)
        external
        view
        electionExists(electionId)
        returns (EncryptedBallot memory)
    {
        require(ballotIndex < electionBallots[electionId].length, "Ballot index out of bounds");
        return electionBallots[electionId][ballotIndex];
    }

    function getPublishedResults(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (PublishedResults memory)
    {
        return electionResults[electionId];
    }

    function getEffectiveStatus(uint256 electionId)
        external
        view
        electionExists(electionId)
        returns (ElectionStatus)
    {
        Election storage e = elections[electionId];
        if (e.status == ElectionStatus.Active && block.timestamp > e.endTime) {
            return ElectionStatus.Closed;
        }
        return e.status;
    }
}
