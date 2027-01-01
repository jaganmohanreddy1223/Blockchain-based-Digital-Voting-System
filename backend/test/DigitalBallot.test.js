const { expect } = require('chai');
const { ethers } = require('hardhat');
const { time } = require('@nomicfoundation/hardhat-toolbox/network-helpers');
const cryptoService = require('../services/cryptoService');
const signatureService = require('../services/signatureService');

describe('DigitalBallot Smart Contract & Cryptography Security Suite', function () {
  let contract;
  let admin, voter1, voter2, voter3, attacker;
  let keyPair, wrongKeyPair;
  let startTime, endTime, electionId;

  const CANDIDATES = [
    { id: 1, name: 'ARUN SHARMA', party: 'NPA', symbol: 'E', city: 'New Delhi' },
    { id: 2, name: 'PRIYA NAIR', party: 'UDC', symbol: 'W', city: 'New Delhi' },
    { id: 3, name: 'RAJESH VERMA', party: 'DPF', symbol: 'S', city: 'New Delhi' },
  ];

  before(function () {
    keyPair = cryptoService.generateElectionKeyPair();
    wrongKeyPair = cryptoService.generateElectionKeyPair();
  });

  beforeEach(async function () {
    [admin, voter1, voter2, voter3, attacker] = await ethers.getSigners();
    const DigitalBallot = await ethers.getContractFactory('DigitalBallot');
    contract = await DigitalBallot.deploy(admin.address);
    await contract.waitForDeployment();

    const now = await time.latest();
    startTime = now + 60;
    endTime = startTime + 3600;
    electionId = 1;

    const recordHash = cryptoService.computeElectionRecordHash({
      electionId,
      title: 'Test Election 2026',
      startTime,
      endTime,
      publicKeyHash: keyPair.publicKeyHash,
    });

    await contract.createElection(
      'Test Election 2026',
      recordHash,
      keyPair.publicKeyPem,
      keyPair.publicKeyHash,
      startTime,
      endTime
    );

    for (const c of CANDIDATES) {
      const metaHash = cryptoService.computeCandidateMetadataHash(c);
      await contract.addCandidate(electionId, c.id, c.name, c.party, c.symbol, metaHash);
    }
  });

  // ==========================================================
  // 1. ACCESS CONTROL & ELECTION LIFECYCLE
  // ==========================================================
  it('1. Rejects unauthorized election creation and candidate registration', async function () {
    const fakeHash = cryptoService.sha256Bytes32('TEST|', 'fake');
    await expect(
      contract.connect(attacker).createElection('Evil', fakeHash, keyPair.publicKeyPem, keyPair.publicKeyHash, startTime, endTime)
    ).to.be.reverted;

    await expect(
      contract.connect(attacker).addCandidate(electionId, 99, 'Fake', 'Fake', 'X', fakeHash)
    ).to.be.reverted;
  });

  it('2. Supports candidate update/remove before voting and locks once voting begins', async function () {
    const newMeta = cryptoService.computeCandidateMetadataHash({ name: 'ARUN S.', party: 'NPA', symbol: 'E', city: 'Room 101' });
    await contract.updateCandidate(electionId, 1, 'ARUN S.', 'NPA', 'E', newMeta);
    let updated = await contract.getCandidate(electionId, 1);
    expect(updated.name).to.equal('ARUN S.');

    await contract.addCandidate(electionId, 9, 'Temp Candidate', 'TEMP', 'T', newMeta);
    await contract.removeCandidate(electionId, 9);
    const listBefore = await contract.getCandidates(electionId);
    expect(listBefore.some((c) => Number(c.id) === 9)).to.equal(false);

    await contract.startElection(electionId);
    const metaHash = cryptoService.computeCandidateMetadataHash({ name: 'Late', party: 'P', symbol: 'L', city: 'X' });
    await expect(
      contract.addCandidate(electionId, 4, 'Late Candidate', 'P', 'L', metaHash)
    ).to.be.revertedWith('Candidates are locked once voting begins');
    await expect(
      contract.updateCandidate(electionId, 1, 'Tampered', 'P', 'L', metaHash)
    ).to.be.revertedWith('Candidates are locked once voting begins');
    await expect(
      contract.removeCandidate(electionId, 1)
    ).to.be.revertedWith('Candidates are locked once voting begins');

    const newHash = cryptoService.sha256Bytes32('TEST|', 'newconfig');
    await expect(
      contract.updateElectionConfig(electionId, 'Tampered Title', newHash, startTime, endTime)
    ).to.be.revertedWith('Cannot modify election after voting has started');
  });

  // ==========================================================
  // 2. VOTER COMMITMENT REGISTRATION (ZERO PII ON-CHAIN)
  // ==========================================================
  it('3. Registers salted SHA-256 voter commitments and prevents duplicates', async function () {
    const { commitment } = cryptoService.createVoterCommitment(electionId, cryptoService.generateRandomHex(24));
    await contract.registerVoterCommitment(electionId, commitment, voter1.address);

    const status = await contract.getVoterStatus(electionId, voter1.address);
    expect(status.eligible).to.equal(true);
    expect(status.voted).to.equal(false);
    expect(status.commitment).to.equal(commitment);

    // Duplicate commitment rejected
    await expect(
      contract.registerVoterCommitment(electionId, commitment, voter2.address)
    ).to.be.revertedWith('Commitment already registered');

    // Duplicate wallet binding rejected
    const { commitment: c2 } = cryptoService.createVoterCommitment(electionId, cryptoService.generateRandomHex(24));
    await expect(
      contract.registerVoterCommitment(electionId, c2, voter1.address)
    ).to.be.revertedWith('Wallet already bound to a commitment');

    // Unauthorized registrar rejected
    const { commitment: c3 } = cryptoService.createVoterCommitment(electionId, cryptoService.generateRandomHex(24));
    await expect(
      contract.connect(attacker).registerVoterCommitment(electionId, c3, attacker.address)
    ).to.be.reverted;
  });

  // ==========================================================
  // 3. SHA-256, AES-256-GCM & RSA-OAEP CRYPTOGRAPHY TESTS
  // ==========================================================
  it('4. Encrypts, verifies SHA-256 integrity hash, and decrypts ballot via hybrid RSA-OAEP + AES-256-GCM', function () {
    const envelope = cryptoService.hybridEncryptBallot(
      { electionId, candidateId: 2 },
      keyPair.publicKeyPem
    );
    expect(cryptoService.verifyBallotIntegrityHash(envelope, envelope.ballotIntegrityHash)).to.equal(true);

    const decrypted = cryptoService.hybridDecryptBallot(envelope, keyPair.privateKeyPem);
    expect(decrypted.electionId).to.equal(electionId);
    expect(decrypted.candidateId).to.equal(2);
  });

  it('5. Detects corrupted ciphertext, tampered authTag, wrong AES key, and wrong RSA private key', function () {
    const envelope = cryptoService.hybridEncryptBallot(
      { electionId, candidateId: 1 },
      keyPair.publicKeyPem
    );

    // Corrupted ciphertext fails SHA-256 integrity hash
    const tamperedCipher = envelope.ciphertextBase64.slice(0, -2) + (envelope.ciphertextBase64.endsWith('AA') ? 'BB' : 'AA');
    expect(
      cryptoService.verifyBallotIntegrityHash(
        { ...envelope, ciphertextBase64: tamperedCipher },
        envelope.ballotIntegrityHash
      )
    ).to.equal(false);

    // Corrupted ciphertext also fails AES-256-GCM authentication tag validation
    const aesEnc = cryptoService.encryptAesGcm('{"candidateId":1}', null, `VOTE_SYS_V1|ELECTION:${electionId}`);
    const flippedCipher = Buffer.from(aesEnc.ciphertextBase64, 'base64');
    flippedCipher[0] ^= 0xff;
    expect(() =>
      cryptoService.decryptAesGcm(
        { ciphertextBase64: flippedCipher.toString('base64'), ivBase64: aesEnc.ivBase64, authTagBase64: aesEnc.authTagBase64 },
        aesEnc.key,
        `VOTE_SYS_V1|ELECTION:${electionId}`
      )
    ).to.throw();

    // Tampered authTag rejected
    const flippedTag = Buffer.from(aesEnc.authTagBase64, 'base64');
    flippedTag[0] ^= 0x01;
    expect(() =>
      cryptoService.decryptAesGcm(
        { ciphertextBase64: aesEnc.ciphertextBase64, ivBase64: aesEnc.ivBase64, authTagBase64: flippedTag.toString('base64') },
        aesEnc.key,
        `VOTE_SYS_V1|ELECTION:${electionId}`
      )
    ).to.throw();

    // Wrong AES key rejected
    const wrongAesKey = Buffer.alloc(32, 7);
    expect(() =>
      cryptoService.decryptAesGcm(aesEnc, wrongAesKey, `VOTE_SYS_V1|ELECTION:${electionId}`)
    ).to.throw();

    // Wrong AAD (replay across election IDs) rejected
    expect(() =>
      cryptoService.decryptAesGcm(aesEnc, aesEnc.key, `VOTE_SYS_V1|ELECTION:999`)
    ).to.throw();

    // Wrong RSA private key rejected
    expect(() =>
      cryptoService.hybridDecryptBallot(envelope, wrongKeyPair.privateKeyPem)
    ).to.throw();
  });

  // ==========================================================
  // 4. WEB CRYPTO API INTEROPERABILITY (BROWSER COMPATIBILITY)
  // ==========================================================
  it('6. Interoperates cleanly between Web Crypto API (browser) and Node crypto (backend)', async function () {
    const subtle = globalThis.crypto.subtle;
    // Import SPKI public key into Web Crypto
    const spkiClean = keyPair.publicKeyPem.replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s+/g, '');
    const spkiBuf = Buffer.from(spkiClean, 'base64');
    const pubCryptoKey = await subtle.importKey(
      'spki',
      spkiBuf,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      true,
      ['encrypt']
    );

    const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const nonce = cryptoService.generateRandomHex(16);
    const aad = `VOTE_SYS_V1|ELECTION:${electionId}`;
    const encBuffer = await subtle.encrypt(
      { name: 'AES-GCM', iv, tagLength: 128, additionalData: new TextEncoder().encode(aad) },
      aesKey,
      new TextEncoder().encode(JSON.stringify({ electionId, candidateId: 3, nonce, createdAt: 1700000000 }))
    );

    const combined = new Uint8Array(encBuffer);
    const ciphertextBase64 = Buffer.from(combined.slice(0, combined.length - 16)).toString('base64');
    const authTagBase64 = Buffer.from(combined.slice(combined.length - 16)).toString('base64');
    const ivBase64 = Buffer.from(iv).toString('base64');
    const rawAes = await subtle.exportKey('raw', aesKey);
    const wrappedAes = await subtle.encrypt({ name: 'RSA-OAEP' }, pubCryptoKey, rawAes);
    const wrappedKeyBase64 = Buffer.from(wrappedAes).toString('base64');

    const envelope = { electionId, ciphertextBase64, ivBase64, authTagBase64, wrappedKeyBase64, clientNonce: nonce };
    const ballotIntegrityHash = cryptoService.computeBallotIntegrityHash(envelope);

    // Backend decrypts browser-encrypted ballot cleanly!
    const decoded = cryptoService.hybridDecryptBallot({ ...envelope, ballotIntegrityHash }, keyPair.privateKeyPem);
    expect(decoded.candidateId).to.equal(3);
    expect(decoded.nonce).to.equal(nonce);
  });

  // ==========================================================
  // 5. ENCRYPTED BALLOT SUBMISSION & DUPLICATE VOTING GUARD
  // ==========================================================
  it('7. Accepts valid encrypted ballots, enforces time window, and blocks duplicate voting', async function () {
    const { commitment: c1 } = cryptoService.createVoterCommitment(electionId, cryptoService.generateRandomHex(24));
    const { commitment: c2 } = cryptoService.createVoterCommitment(electionId, cryptoService.generateRandomHex(24));
    await contract.registerVoterCommitment(electionId, c1, voter1.address);
    await contract.registerVoterCommitment(electionId, c2, voter2.address);
    await contract.startElection(electionId);

    const b1 = cryptoService.hybridEncryptBallot({ electionId, candidateId: 1 }, keyPair.publicKeyPem);

    // Before startTime -> rejected
    await expect(
      contract.connect(voter1).submitEncryptedBallot(
        electionId, c1, b1.ciphertextBase64, b1.ivBase64, b1.authTagBase64, b1.wrappedKeyBase64, b1.ballotIntegrityHash, b1.clientNonce
      )
    ).to.be.revertedWith('Voting period has not started yet');

    // Move into active voting window
    await time.increaseTo(startTime + 10);

    // Wrong wallet trying to use voter1's commitment -> rejected
    await expect(
      contract.connect(attacker).submitEncryptedBallot(
        electionId, c1, b1.ciphertextBase64, b1.ivBase64, b1.authTagBase64, b1.wrappedKeyBase64, b1.ballotIntegrityHash, b1.clientNonce
      )
    ).to.be.revertedWith('Wallet not authorized for this commitment');

    // Valid ballot submission by voter1
    await expect(
      contract.connect(voter1).submitEncryptedBallot(
        electionId, c1, b1.ciphertextBase64, b1.ivBase64, b1.authTagBase64, b1.wrappedKeyBase64, b1.ballotIntegrityHash, b1.clientNonce
      )
    )
      .to.emit(contract, 'EncryptedBallotSubmitted')
      .withArgs(electionId, 0, b1.ballotIntegrityHash, (ts) => ts > 0n);

    // Duplicate voting by voter1 -> rejected
    const b1Dup = cryptoService.hybridEncryptBallot({ electionId, candidateId: 2 }, keyPair.publicKeyPem);
    await expect(
      contract.connect(voter1).submitEncryptedBallot(
        electionId, c1, b1Dup.ciphertextBase64, b1Dup.ivBase64, b1Dup.authTagBase64, b1Dup.wrappedKeyBase64, b1Dup.ballotIntegrityHash, b1Dup.clientNonce
      )
    ).to.be.revertedWith('Duplicate voting prevented: commitment already used');

    // Replay of exact same ballotIntegrityHash by voter2 -> rejected
    await expect(
      contract.connect(voter2).submitEncryptedBallot(
        electionId, c2, b1.ciphertextBase64, b1.ivBase64, b1.authTagBase64, b1.wrappedKeyBase64, b1.ballotIntegrityHash, b1.clientNonce
      )
    ).to.be.revertedWith('Duplicate ballot integrity hash');

    // Move past endTime -> voting closed automatically
    await time.increaseTo(endTime + 10);
    const b2 = cryptoService.hybridEncryptBallot({ electionId, candidateId: 2 }, keyPair.publicKeyPem);
    await expect(
      contract.connect(voter2).submitEncryptedBallot(
        electionId, c2, b2.ciphertextBase64, b2.ivBase64, b2.authTagBase64, b2.wrappedKeyBase64, b2.ballotIntegrityHash, b2.clientNonce
      )
    ).to.be.revertedWith('Voting period has ended');
  });

  // ==========================================================
  // 6. FULL END-TO-END DECRYPTION, TALLY & RESULT PUBLICATION
  // ==========================================================
  it('8. Decrypts, verifies, tallies, and publishes immutable results only after election closes', async function () {
    const voters = [voter1, voter2, voter3];
    const choices = [1, 2, 1];
    const commitments = [];

    for (const v of voters) {
      const { commitment } = cryptoService.createVoterCommitment(electionId, cryptoService.generateRandomHex(24));
      await contract.registerVoterCommitment(electionId, commitment, v.address);
      commitments.push(commitment);
    }

    await contract.startElection(electionId);
    await time.increaseTo(startTime + 10);

    for (let i = 0; i < voters.length; i++) {
      const b = cryptoService.hybridEncryptBallot({ electionId, candidateId: choices[i] }, keyPair.publicKeyPem);
      await contract.connect(voters[i]).submitEncryptedBallot(
        electionId, commitments[i], b.ciphertextBase64, b.ivBase64, b.authTagBase64, b.wrappedKeyBase64, b.ballotIntegrityHash, b.clientNonce
      );
    }

    // Cannot publish while election is still active
    const earlyHash = cryptoService.sha256Bytes32('RESULTS|', 'early');
    await expect(
      contract.publishResults(electionId, [1, 2, 3], [2, 1, 0], 3, 0, earlyHash)
    ).to.be.revertedWith('Election must be closed before publishing results');

    // Close election
    await contract.closeElection(electionId);

    // Retrieve encrypted ballots & verify + decrypt
    const count = Number(await contract.getBallotCount(electionId));
    expect(count).to.equal(3);

    const tally = new Map([[1, 0], [2, 0], [3, 0]]);
    for (let i = 0; i < count; i++) {
      const b = await contract.getEncryptedBallot(electionId, i);
      const decoded = cryptoService.hybridDecryptBallot(
        {
          electionId: Number(b.electionId),
          ciphertextBase64: b.encryptedBallot,
          ivBase64: b.iv,
          authTagBase64: b.authTag,
          wrappedKeyBase64: b.wrappedAesKey,
          clientNonce: b.clientNonce,
          ballotIntegrityHash: b.ballotIntegrityHash,
        },
        keyPair.privateKeyPem
      );
      tally.set(decoded.candidateId, tally.get(decoded.candidateId) + 1);
    }

    const candidateIds = [1, 2, 3];
    const voteCounts = [tally.get(1), tally.get(2), tally.get(3)];
    expect(voteCounts).to.deep.equal([2, 1, 0]);

    const resultsHash = cryptoService.computeResultsRecordHash({
      electionId,
      candidateIds,
      voteCounts,
      totalAccepted: 3,
      totalValid: 3,
      totalRejected: 0,
    });

    // Unauthorized account cannot publish results
    await expect(
      contract.connect(attacker).publishResults(electionId, candidateIds, voteCounts, 3, 0, resultsHash)
    ).to.be.reverted;

    // Mismatched vote total rejected
    await expect(
      contract.publishResults(electionId, candidateIds, [1, 1, 0], 3, 0, resultsHash)
    ).to.be.revertedWith('Sum of candidate votes must equal total valid ballots');

    // Valid authorized publication succeeds
    await expect(
      contract.publishResults(electionId, candidateIds, voteCounts, 3, 0, resultsHash)
    ).to.emit(contract, 'ResultsPublished');

    const published = await contract.getPublishedResults(electionId);
    expect(published.isPublished).to.equal(true);
    expect(published.voteCounts.map(Number)).to.deep.equal([2, 1, 0]);
    expect(published.resultsRecordHash).to.equal(resultsHash);

    // Double result publication rejected (election status is now Tallied)
    await expect(
      contract.publishResults(electionId, candidateIds, voteCounts, 3, 0, resultsHash)
    ).to.be.revertedWith('Election must be closed before publishing results');
  });

  // ==========================================================
  // 7. DIGITAL SIGNATURE & REPLAY PROTECTION TESTS
  // ==========================================================
  it('9. Verifies ECDSA wallet signatures, rejects wrong signers and replay attacks', async function () {
    const ch = signatureService.issueChallenge({
      walletAddress: voter1.address,
      action: 'WALLET_AUTH',
      chainId: 31337,
      electionId,
    });

    // Forged signature from attacker rejected
    const badSig = await attacker.signMessage(ch.message);
    const badCheck = signatureService.verifyAndConsumeChallenge({
      walletAddress: voter1.address,
      nonce: ch.nonce,
      signature: badSig,
      expectedAction: 'WALLET_AUTH',
      expectedChainId: 31337,
    });
    expect(badCheck.valid).to.equal(false);

    // Valid signature from voter1 accepted
    const goodSig = await voter1.signMessage(ch.message);
    const goodCheck = signatureService.verifyAndConsumeChallenge({
      walletAddress: voter1.address,
      nonce: ch.nonce,
      signature: goodSig,
      expectedAction: 'WALLET_AUTH',
      expectedChainId: 31337,
    });
    expect(goodCheck.valid).to.equal(true);

    // Replay of same nonce + valid signature rejected
    const replayCheck = signatureService.verifyAndConsumeChallenge({
      walletAddress: voter1.address,
      nonce: ch.nonce,
      signature: goodSig,
      expectedAction: 'WALLET_AUTH',
      expectedChainId: 31337,
    });
    expect(replayCheck.valid).to.equal(false);
  });

  // ==========================================================
  // 8. KEYSTORE ENCRYPTION AT REST (AES-256-GCM + PBKDF2-SHA256)
  // ==========================================================
  it('10. Protects private key at rest with AES-256-GCM and rejects wrong passphrase', function () {
    const ks = cryptoService.encryptPrivateKeyAtRest(keyPair.privateKeyPem, 'StrongPass#2026');
    expect(() => cryptoService.decryptPrivateKeyAtRest(ks, 'WrongPass#9999')).to.throw();
    const recovered = cryptoService.decryptPrivateKeyAtRest(ks, 'StrongPass#2026');
    expect(recovered).to.equal(keyPair.privateKeyPem);
  });
});
