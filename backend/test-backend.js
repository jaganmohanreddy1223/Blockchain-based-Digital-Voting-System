const fs = require('fs');
const path = require('path');
const os = require('os');
const { ethers } = require('ethers');

const tmpStorePath = path.join(os.tmpdir(), `voting_test_store_${Date.now()}.json`);
process.env.PERSISTENT_STORE_PATH = tmpStorePath;

const app = require('./server');
const cryptoService = require('./services/cryptoService');

let server;
const PORT = 5002;

function assert(cond, label, detail = '') {
  if (!cond) throw new Error(`${label} FAILED ❌ ${detail}`);
  console.log(`${label}: PASSED ✅`);
}

async function runTests() {
  console.log('--- Starting Classroom Blockchain Voting Integration Tests ---');
  if (typeof app.initServices === 'function') await app.initServices();
  server = app.listen(PORT);
  const baseUrl = `http://localhost:${PORT}/api/v1`;

  try {
    // 1. Health check & metadata
    const healthRes = await fetch(`${baseUrl}/health`);
    assert(healthRes.status === 200 && (await healthRes.json()).status === 'online', '[Test 1] Health Check');

    const schedRes = await fetch(`${baseUrl}/elections/schedule`);
    assert((await schedRes.json()).data.length === 4, '[Test 2] Election Schedule (4 phases)');

    const candRes = await fetch(`${baseUrl}/candidates`);
    const candJson = await candRes.json();
    assert(candRes.status === 200 && candJson.count === 0, '[Test 3] Candidate List Starts Empty (No Hardcoded Candidates)');

    // 2. Unique student -> AUTO-APPROVED immediately!
    const uniqueWallet = ethers.Wallet.createRandom();
    const studentId = 'CS2026-101';
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Aarav Sharma',
        epic: studentId,
        collegeName: 'ABC Engineering College',
        department: 'CSE-A',
        yearOfStudy: '4th Year',
        email: 'aarav.sharma@abc.edu',
        aadhaarLast4: 'pass1234',
        walletAddress: uniqueWallet.address,
        constituency: 'Classroom Election',
      }),
    });
    const regJson = await regRes.json();
    assert(
      regRes.status === 201 &&
      regJson.autoApproved === true &&
      regJson.voter.approvalStatus === 'approved' &&
      regJson.voter.isWhitelisted === true &&
      regJson.voter.approvedBy === 'auto_verify' &&
      regJson.voter.duplicateFlags.length === 0 &&
      !regJson.voter.credentialHash,
      '[Test 4] Unique Student Auto-Approved Automatically (Salted SHA-256 Only)'
    );

    // 3. Same Student ID -> still rejected (primary key uniqueness)
    const dupIdRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Completely Different',
        epic: studentId,
        email: 'diff@abc.edu',
        aadhaarLast4: 'pass1234',
      }),
    });
    assert(dupIdRes.status === 409, '[Test 5] Reject Duplicate Student ID');

    // 4. Duplicate FULL NAME (same college/dept ignored, fullName flagged) -> PENDING for Admin!
    const dupNameId = 'CS2026-102';
    const dupNameRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'aarav sharma',
        epic: dupNameId,
        collegeName: 'ABC Engineering College',
        department: 'CSE-A',
        email: 'aarav2@abc.edu',
        aadhaarLast4: 'pass1234',
      }),
    });
    const dupNameJson = await dupNameRes.json();
    assert(
      dupNameRes.status === 201 &&
      dupNameJson.autoApproved === false &&
      dupNameJson.voter.approvalStatus === 'pending' &&
      dupNameJson.duplicateFlags.some((f) => f.field === 'fullName' && f.matchedEpic === studentId),
      '[Test 6] Duplicate Full Name Flagged as Pending for Admin Review'
    );

    // 5. Duplicate EMAIL -> PENDING for Admin!
    const dupEmailId = 'CS2026-103';
    const dupEmailRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Priya Verma',
        epic: dupEmailId,
        collegeName: 'ABC Engineering College',
        department: 'CSE-A',
        email: 'AARAV.SHARMA@ABC.EDU',
        aadhaarLast4: 'pass1234',
      }),
    });
    const dupEmailJson = await dupEmailRes.json();
    assert(
      dupEmailRes.status === 201 &&
      dupEmailJson.autoApproved === false &&
      dupEmailJson.voter.approvalStatus === 'pending' &&
      dupEmailJson.duplicateFlags.some((f) => f.field === 'email' && f.matchedEpic === studentId),
      '[Test 7] Duplicate Email Flagged as Pending for Admin Review'
    );

    // 6. Duplicate WALLET -> PENDING for Admin!
    const dupWalletId = 'CS2026-104';
    const dupWalletRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Rohan Patel',
        epic: dupWalletId,
        collegeName: 'ABC Engineering College',
        department: 'CSE-A',
        email: 'rohan@abc.edu',
        walletAddress: uniqueWallet.address,
        aadhaarLast4: 'pass1234',
      }),
    });
    const dupWalletJson = await dupWalletRes.json();
    assert(
      dupWalletRes.status === 201 &&
      dupWalletJson.autoApproved === false &&
      dupWalletJson.voter.approvalStatus === 'pending' &&
      dupWalletJson.duplicateFlags.some((f) => f.field === 'walletAddress' && f.matchedEpic === studentId),
      '[Test 8] Duplicate Wallet Flagged as Pending for Admin Review'
    );

    // 7. Second completely unique classmate sharing SAME college/department -> AUTO-APPROVED!
    const classmateId = 'CS2026-105';
    const classmateRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Sneha Reddy',
        epic: classmateId,
        collegeName: 'ABC Engineering College',
        department: 'CSE-A',
        yearOfStudy: '4th Year',
        email: 'sneha.reddy@abc.edu',
        aadhaarLast4: 'pass5678',
      }),
    });
    const classmateJson = await classmateRes.json();
    assert(
      classmateRes.status === 201 && classmateJson.autoApproved === true && classmateJson.voter.approvalStatus === 'approved',
      '[Test 9] Unique Classmate Sharing College/Dept Is Still Auto-Approved'
    );

    // 8. Persistent store wrote records to disk
    assert(fs.existsSync(tmpStorePath), '[Test 10] Persistent Shared Store Written to Disk');

    // 9. Flagged student blocked from OTP login until admin approves
    const blockedOtpRes = await fetch(`${baseUrl}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ epic: dupNameId, aadhaarLast4: 'pass1234' }),
    });
    assert(blockedOtpRes.status === 403, '[Test 11] Flagged Duplicate Student Blocked Until Admin Approves');

    // 10. Auto-approved student can immediately request OTP & log in without admin action!
    const autoOtpRes = await fetch(`${baseUrl}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ epic: studentId, aadhaarLast4: 'pass1234' }),
    });
    assert(autoOtpRes.status === 200, '[Test 12] Auto-Approved Student Can Immediately Log In');

    const voterToken = (await (await fetch(`${baseUrl}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ epic: studentId, otp: '123456' }),
    })).json()).token;
    assert(Boolean(voterToken), '[Test 13] Auto-Approved Student Receives JWT');

    // 11. Admin sees ALL 3 flagged duplicate students in pending queue
    const adminUser = (process.env.ADMIN_USERNAME || 'admin').toLowerCase().trim();
    const adminPass = process.env.ADMIN_PASSWORD || 'Admin@1234';
    const superToken = (await (await fetch(`${baseUrl}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: adminUser, password: adminPass }),
    })).json()).token;
    assert(Boolean(superToken), '[Test 14] Admin Login');

    const pendingJson = await (await fetch(`${baseUrl}/admin/voters?status=pending`, {
      headers: { Authorization: `Bearer ${superToken}` },
    })).json();
    const pendingEpics = pendingJson.data.map((v) => v.epic);
    assert(
      pendingEpics.includes(dupNameId) &&
      pendingEpics.includes(dupEmailId) &&
      pendingEpics.includes(dupWalletId) &&
      !pendingEpics.includes(studentId) &&
      !pendingEpics.includes(classmateId),
      '[Test 15] Admin Pending Queue Lists ONLY Duplicate-Flagged Students'
    );

    // 12. Admin manually approves duplicate-name student -> now allowed to log in
    const appRes = await fetch(`${baseUrl}/admin/voters/${dupNameId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${superToken}` },
    });
    assert(appRes.status === 200, '[Test 16] Admin Approves Flagged Student');

    const postAppOtp = await fetch(`${baseUrl}/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ epic: dupNameId, aadhaarLast4: 'pass1234' }),
    });
    assert(postAppOtp.status === 200, '[Test 17] Approved Flagged Student Can Now Log In');

    // 13. Admin rejects duplicate-email student with reason
    const rejRes = await fetch(`${baseUrl}/admin/voters/${dupEmailId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superToken}` },
      body: JSON.stringify({ reason: 'Duplicate college email' }),
    });
    assert(rejRes.status === 200, '[Test 18] Admin Rejects Duplicate-Email Student');

    // 14. MetaMask ECDSA wallet verification + replay protection
    const attacker = ethers.Wallet.createRandom();
    const ch = (await (await fetch(`${baseUrl}/auth/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletAddress: uniqueWallet.address, action: 'WALLET_AUTH', chainId: 31337, electionId: 1 }),
    })).json()).challenge;
    const badSigRes = await fetch(`${baseUrl}/auth/verify-wallet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${voterToken}` },
      body: JSON.stringify({ walletAddress: uniqueWallet.address, nonce: ch.nonce, signature: await attacker.signMessage(ch.message), chainId: 31337 }),
    });
    assert(badSigRes.status === 401, '[Test 19] Invalid MetaMask Signature Rejected');

    const ch2 = (await (await fetch(`${baseUrl}/auth/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletAddress: uniqueWallet.address, action: 'WALLET_AUTH', chainId: 31337, electionId: 1 }),
    })).json()).challenge;
    const validSig = await uniqueWallet.signMessage(ch2.message);
    const goodWalletRes = await fetch(`${baseUrl}/auth/verify-wallet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${voterToken}` },
      body: JSON.stringify({ walletAddress: uniqueWallet.address, nonce: ch2.nonce, signature: validSig, chainId: 31337 }),
    });
    assert(goodWalletRes.status === 200, '[Test 20] MetaMask Wallet Verified via ECDSA');

    // 15. Share link + crypto checks
    const shareJson = await (await fetch(`${baseUrl}/elections/1/share`)).json();
    assert(shareJson.shareUrl.includes('?election=1'), '[Test 21] Shareable Public Election Link Endpoint');

    const kp = cryptoService.generateElectionKeyPair();
    const env = cryptoService.hybridEncryptBallot({ electionId: 1, candidateId: 1 }, kp.publicKeyPem);
    assert(
      cryptoService.verifyBallotIntegrityHash(env, env.ballotIntegrityHash) &&
      cryptoService.hybridDecryptBallot(env, kp.privateKeyPem).candidateId === 1,
      '[Test 22] Hybrid AES-256-GCM + RSA-OAEP-SHA256 + SHA-256 Verified'
    );

    console.log('\n--- ALL 22 AUTO-APPROVAL & DUPLICATE-FLAG TESTS PASSED ---');
  } catch (err) {
    console.error('Test execution failed:', err);
    process.exitCode = 1;
  } finally {
    if (server) server.close();
    try { fs.unlinkSync(tmpStorePath); } catch {}
    process.exit(process.exitCode || 0);
  }
}

runTests();
