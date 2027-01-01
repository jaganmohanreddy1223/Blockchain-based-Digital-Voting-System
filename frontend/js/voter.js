/**
 * Classroom Student Registration, Approval Check, MetaMask Verification,
 * and Hybrid-Encrypted On-Chain Voting Workflow.
 */

let lastRegisteredEpic = "";
let lastRegisteredAadhaar = "";
let activeElectionId = sharedElectionId || 1;
let activeVoterData = null;
let activeVoterCommitment = null;
let activeElectionCandidates = [];
let lastReceiptTxHash = null;
let lastReceiptIntegrityHash = null;

function setWorkflowStatus(text, type = "info") {
  const el = document.getElementById("terminalWorkflowStatus");
  if (!el) return;
  el.textContent = text;
  el.className = `inline-alert ${type}`;
  el.classList.remove("hidden");
}

function getActiveElectionId() {
  const sel = document.getElementById("voterElectionSelect");
  return Number((sel && sel.value) || activeElectionId || sharedElectionId || 1);
}

async function loadSharedElectionBanner() {
  const banner = document.getElementById("sharedElectionBanner");
  if (!banner) return;
  const eId = sharedElectionId || 1;
  try {
    const res = await fetch(`${API_BASE_URL}/elections/${eId}`);
    const data = await res.json();
    if (!res.ok || !data.success) {
      banner.classList.add("hidden");
      return;
    }
    const e = data.election;
    const elInput = document.getElementById("verifyElectionIdInput");
    if (elInput) elInput.value = String(e.id);
    const statusCls = e.status === "Active" ? "badge-green" : e.status === "Tallied" ? "badge-purple" : "badge-amber";
    banner.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="font-size:0.74rem;text-transform:uppercase;font-weight:700;color:#4f46e5;">Active Classroom Election Link</div>
          <div style="font-size:1.05rem;font-weight:800;color:var(--eci-navy);">#${e.id}: ${escapeHtml(e.title)}</div>
          <div style="font-size:0.8rem;color:var(--text-muted);">${data.candidates.length} candidate(s) • ${e.acceptedBallots} encrypted ballot(s) cast</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="badge-pill ${statusCls}">${escapeHtml(e.status)}</span>
          ${e.status === "Tallied"
            ? `<button type="button" class="btn-sm btn-primary-sm" style="padding:7px 14px;" onclick="navigateTo('view-verify')">View Final Results</button>`
            : `<button type="button" class="btn-sm btn-primary-sm" style="padding:7px 14px;" onclick="navigateTo('view-register')">Register to Vote</button>`}
        </div>
      </div>
    `;
    banner.classList.remove("hidden");
  } catch {
    banner.classList.add("hidden");
  }
}

// ========================================================
// 1. STUDENT REGISTRATION (DEFAULTS TO PENDING APPROVAL)
// ========================================================
async function registerVoter(event) {
  event.preventDefault();

  const fullName = document.getElementById("regNameInput").value.trim();
  const epic = document.getElementById("regEpicInput").value.trim().toUpperCase();
  const collegeName = (document.getElementById("regCollegeInput")?.value || "").trim();
  const department = (document.getElementById("regDepartmentInput")?.value || "").trim();
  const yearOfStudy = (document.getElementById("regYearInput")?.value || "").trim();
  const email = (document.getElementById("regEmailInput")?.value || "").trim();
  const aadhaarLast4 = document.getElementById("regAadhaarInput").value.trim();
  const constituency = document.getElementById("regConstituencySelect")?.value || department || "Classroom Election";
  const walletAddress = (document.getElementById("regWalletInput")?.value || "").trim();

  if (!fullName || !epic || !aadhaarLast4) {
    return alert("Please fill in Full Name, Student ID / EPIC, and Verification PIN/Password.");
  }

  const submitBtn = document.getElementById("btnRegisterSubmit");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerText = "Submitting Registration...";
  }

  try {
    const payload = {
      fullName,
      epic,
      collegeName,
      department,
      yearOfStudy,
      email,
      aadhaarLast4,
      constituency,
      electionId: getActiveElectionId(),
    };
    if (walletAddress) payload.walletAddress = walletAddress;

    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();

    if (!response.ok || !result.success) {
      return alert(result.message || "Registration failed.");
    }

    lastRegisteredEpic = result.voter.epic;
    lastRegisteredAadhaar = aadhaarLast4;
    const box = document.getElementById("regSuccessBox");
    const heading = document.getElementById("regSuccessHeading");
    const isAuto = result.voter.approvalStatus === "approved";

    if (box) {
      box.style.background = isAuto ? "#ecfdf5" : "#fffbeb";
      box.style.borderColor = isAuto ? "#a7f3d0" : "#fcd34d";
      box.style.color = isAuto ? "#065f46" : "#92400e";
    }
    if (heading) {
      heading.innerText = isAuto
        ? "Registration Complete — Automatically Approved!"
        : "Registration Submitted — Pending Admin Review (Duplicate Field Detected)";
    }

    document.getElementById("regSuccessEpic").innerText = result.voter.epic;
    if (isAuto) {
      document.getElementById("regSuccessAddr").innerText =
        `Status: AUTO-APPROVED (No duplicate fields found) — proceed to login!`;
    } else {
      const flagSummary = (result.duplicateFlags || [])
        .map((f) => `${f.label} matches ${f.matchedEpic}`)
        .join("; ");
      document.getElementById("regSuccessAddr").innerText =
        `Status: PENDING ADMIN APPROVAL${flagSummary ? ` — ${flagSummary}` : ""}`;
    }
    document.getElementById("regSuccessBox").classList.remove("hidden");
    document.getElementById("registerForm").reset();
  } catch (err) {
    alert(`Registration failed: Backend unreachable at ${API_BASE_URL}. (${err.message})`);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerText = "Submit Registration for Approval";
    }
  }
}

async function fillRegWalletFromMetaMask() {
  try {
    const connected = await WalletManager.connect();
    const input = document.getElementById("regWalletInput");
    if (input) input.value = connected.address;
  } catch (err) {
    alert(err.message);
  }
}

function proceedToLoginFromRegister() {
  if (lastRegisteredEpic) {
    document.getElementById("loginEpicInput").value = lastRegisteredEpic;
  }
  if (lastRegisteredAadhaar) {
    document.getElementById("loginAadhaarInput").value = lastRegisteredAadhaar;
  }
  document.getElementById("regSuccessBox").classList.add("hidden");
  navigateTo("view-login");
}

// ========================================================
// 2. APPROVAL STATUS CHECK
// ========================================================
async function checkStudentApprovalStatus() {
  const epic = (document.getElementById("loginEpicInput")?.value || "").trim().toUpperCase();
  const aadhaarLast4 = (document.getElementById("loginAadhaarInput")?.value || "").trim();
  const box = document.getElementById("studentApprovalStatusBox");
  if (!box) return;

  if (!epic || !aadhaarLast4) {
    box.className = "inline-alert error";
    box.textContent = "Enter your Student ID / EPIC and Verification PIN/Secret first.";
    box.classList.remove("hidden");
    return;
  }

  box.className = "inline-alert info";
  box.textContent = "Checking registration approval status...";
  box.classList.remove("hidden");

  try {
    const res = await fetch(`${API_BASE_URL}/auth/check-status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ epic, aadhaarLast4, electionId: sharedElectionId || 1 }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      box.className = "inline-alert error";
      box.textContent = data.message || "Could not check status.";
      return;
    }
    const v = data.voter;
    const votedText = (data.onChainStatus && data.onChainStatus.voted) || v.hasVoted ? "Yes — Ballot Recorded" : "Not Voted Yet";
    if (v.approvalStatus === "approved") {
      box.className = "inline-alert success";
      box.innerHTML = `<strong>APPROVED</strong> — You are eligible to vote! Voted: <strong>${votedText}</strong>. Proceed with OTP or MetaMask sign-in.`;
    } else if (v.approvalStatus === "rejected") {
      box.className = "inline-alert error";
      box.innerHTML = `<strong>REJECTED</strong>${v.rejectionReason ? ` — Reason: ${escapeHtml(v.rejectionReason)}` : ""}. Contact your classroom administrator.`;
    } else {
      const flagSummary = Array.isArray(v.duplicateFlags) && v.duplicateFlags.length > 0
        ? ` Reason: Duplicate ${[...new Set(v.duplicateFlags.map((f) => f.label))].join(", ")}.`
        : "";
      box.className = "inline-alert info";
      box.innerHTML = `<strong>PENDING APPROVAL</strong> — Your registration (${escapeHtml(v.epic)}) is awaiting administrator review.${escapeHtml(flagSummary)}`;
    }
  } catch (err) {
    box.className = "inline-alert error";
    box.textContent = err.message || "Backend unreachable.";
  }
}

// ========================================================
// 3. LOGIN (OTP + METAMASK ECDSA SIGNATURE)
// ========================================================
async function requestOtp() {
  const epic = document.getElementById("loginEpicInput").value.trim().toUpperCase();
  const aadhaarLast4 = (document.getElementById("loginAadhaarInput")?.value || "").trim();
  if (!epic) return alert("Please enter your registered Student ID / EPIC.");

  const sendBtn = document.getElementById("btnSendOtp");
  if (sendBtn) {
    sendBtn.disabled = true;
    sendBtn.innerText = "Checking Approval...";
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/request-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ epic, aadhaarLast4 }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      return alert(result.message || "Verification failed.");
    }

    currentElectorEpic = epic;
    document.getElementById("authStepId").classList.add("hidden");
    document.getElementById("authStepOtp").classList.remove("hidden");
    const demoNote = result.demoOtp ? `\n\n(Development Demo OTP: ${result.demoOtp})` : "";
    alert(`${result.message}${demoNote}`);
  } catch {
    alert(`Cannot reach backend server at ${API_BASE_URL}.`);
  } finally {
    if (sendBtn) {
      sendBtn.disabled = false;
      sendBtn.innerText = "Send 6-Digit OTP";
    }
  }
}

async function verifyAndProceedToTerminal() {
  const otp = document.getElementById("loginOtpInput").value.trim();
  if (!otp) return alert("Please enter the 6-digit OTP.");

  const verifyBtn = document.getElementById("btnVerifyOtp");
  if (verifyBtn) {
    verifyBtn.disabled = true;
    verifyBtn.innerText = "Verifying OTP...";
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ epic: currentElectorEpic, otp }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      return alert(result.message || "OTP verification failed.");
    }

    currentAuthToken = result.token;
    sessionStorage.setItem("voting_jwt_token", currentAuthToken);
    completeVoterLogin(result.voter);
  } catch (err) {
    alert(`OTP verification failed: ${err.message}`);
  } finally {
    if (verifyBtn) {
      verifyBtn.disabled = false;
      verifyBtn.innerText = "Verify & Launch Dashboard";
    }
  }
}

async function loginWithMetaMaskSignature() {
  const epic = (document.getElementById("loginEpicInput")?.value || "").trim().toUpperCase() || null;
  const btn = document.getElementById("btnMetaMaskLogin");
  if (btn) {
    btn.disabled = true;
    btn.innerText = "Awaiting MetaMask Signature...";
  }

  try {
    const result = await DigitalSignatures.verifyWalletWithBackend({ epic, electionId: activeElectionId });
    currentAuthToken = result.token;
    currentElectorEpic = result.voter.epic;
    sessionStorage.setItem("voting_jwt_token", currentAuthToken);
    completeVoterLogin(result.voter);
  } catch (err) {
    alert(err.message || "MetaMask authentication failed.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerText = "Sign In with MetaMask";
    }
  }
}

async function connectAndVerifyVoterWallet() {
  const btn = document.getElementById("btnDashConnectWallet");
  if (btn) {
    btn.disabled = true;
    btn.innerText = "Requesting Signature...";
  }

  try {
    const result = await DigitalSignatures.verifyWalletWithBackend({
      epic: currentElectorEpic,
      electionId: getActiveElectionId(),
    });
    currentAuthToken = result.token;
    sessionStorage.setItem("voting_jwt_token", currentAuthToken);
    activeVoterData = result.voter;
    updateVoterDashboard(activeVoterData);

    await prepareVoterCommitment();
    await loadElectionForTerminal(getActiveElectionId());
    alert("MetaMask wallet verified via ECDSA signature and salted SHA-256 commitment registered on-chain!");
  } catch (err) {
    alert(`Wallet verification failed: ${err.message}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerText = "Connect & Verify MetaMask";
    }
  }
}

async function prepareVoterCommitment() {
  if (!currentAuthToken) return null;
  const eId = getActiveElectionId();
  const res = await fetch(`${API_BASE_URL}/auth/prepare-commitment`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${currentAuthToken}`,
    },
    body: JSON.stringify({ electionId: eId }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || "Failed to prepare on-chain voter commitment.");
  }
  activeVoterCommitment = data.voterCommitment;
  if (data.hasVotedOnChain) hasCastVote = true;
  updateVoterDashboard(activeVoterData, lastReceiptTxHash, data);
  return data;
}

// ========================================================
// 4. DASHBOARD & ELECTION LOADING
// ========================================================
function updateVoterDashboard(voterData, txHash = null, commitmentInfo = null) {
  if (voterData) {
    activeVoterData = voterData;
    const setEl = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.innerText = val;
    };
    setEl("dashVoterName", voterData.fullName || "Verified Student");
    setEl("dashVoterEpic", (voterData.epic || currentElectorEpic || "-").toUpperCase());
    setEl("dashVoterConstituency", voterData.department || voterData.constituency || "Classroom");
    setEl("dashVoterCollege", voterData.collegeName || "—");
    setEl("dashVoterAddress", voterData.voterAddress || "Not Linked Yet");

    const wlBadge = document.getElementById("dashWhitelistBadge");
    if (wlBadge) {
      if (voterData.approvalStatus !== "approved") {
        wlBadge.innerText = String(voterData.approvalStatus || "PENDING").toUpperCase();
        wlBadge.style.color = voterData.approvalStatus === "rejected" ? "#dc2626" : "#b45309";
      } else {
        wlBadge.innerText = voterData.approvedBy === "auto_verify" ? "AUTO-APPROVED — READY TO VOTE" : "APPROVED — READY TO VOTE";
        wlBadge.style.color = "#16a34a";
      }
    }
  }

  if (commitmentInfo && commitmentInfo.voterCommitment) {
    const cEl = document.getElementById("dashCommitmentHash");
    if (cEl) {
      cEl.innerText = `${commitmentInfo.voterCommitment.slice(0, 18)}...${commitmentInfo.voterCommitment.slice(-8)}`;
      cEl.title = commitmentInfo.voterCommitment;
    }
    const chainEl = document.getElementById("dashOnChainEligible");
    if (chainEl) {
      chainEl.innerText = commitmentInfo.registeredOnChain ? "Registered On-Chain" : "Pending On-Chain Sync";
      chainEl.style.color = commitmentInfo.registeredOnChain ? "#16a34a" : "#b45309";
    }
  }

  const statusEl = document.getElementById("dashBallotStatus");
  if (statusEl) {
    statusEl.innerText = hasCastVote ? "Ballot Cast & Sealed On-Chain" : "Pending — Ready to Vote";
    statusEl.style.color = hasCastVote ? "#16a34a" : "#4f46e5";
  }

  if (txHash) {
    lastReceiptTxHash = txHash;
    const txEl = document.getElementById("dashTxHash");
    const rowEl = document.getElementById("dashReceiptRow");
    if (txEl) txEl.innerText = txHash;
    if (rowEl) rowEl.classList.remove("hidden");
  }

  if (lastReceiptIntegrityHash) {
    const ihEl = document.getElementById("dashIntegrityHash");
    if (ihEl) ihEl.innerText = lastReceiptIntegrityHash;
  }
}

async function refreshVoterStatus() {
  if (!currentAuthToken) return;
  try {
    const eId = getActiveElectionId();
    const res = await fetch(`${API_BASE_URL}/auth/status?electionId=${eId}`, {
      headers: { Authorization: `Bearer ${currentAuthToken}` },
    });
    const data = await res.json();
    if (!res.ok || !data.success) return;

    activeVoterData = data.voter;
    activeVoterCommitment = data.voterCommitment;
    hasCastVote = Boolean(
      (data.onChainStatus && data.onChainStatus.voted) ||
      (Array.isArray(data.voter.votedElections) && data.voter.votedElections.includes(eId))
    );
    updateVoterDashboard(data.voter, lastReceiptTxHash, {
      voterCommitment: data.voterCommitment,
      registeredOnChain: Boolean(data.onChainStatus && data.onChainStatus.eligible),
      hasVotedOnChain: Boolean(data.onChainStatus && data.onChainStatus.voted),
    });
    document.querySelectorAll(".evm-btn").forEach((b) => { b.disabled = hasCastVote; });
  } catch (err) {
    console.warn("Could not refresh student status:", err);
  }
}

async function loadVoterElectionsList() {
  const select = document.getElementById("voterElectionSelect");
  if (!select) return;
  try {
    const res = await fetch(`${API_BASE_URL}/elections`);
    const data = await res.json();
    if (!res.ok || !data.success || !Array.isArray(data.data) || data.data.length === 0) return;

    select.innerHTML = data.data
      .map((e) => `<option value="${e.id}">#${e.id}: ${escapeHtml(e.title)} (${escapeHtml(e.status)})</option>`)
      .join("");
    const preferred = data.data.some((e) => e.id === sharedElectionId) ? sharedElectionId : data.data[0].id;
    activeElectionId = preferred;
    select.value = String(activeElectionId);
  } catch (err) {
    console.warn("Elections list unavailable:", err.message);
  }
}

async function loadElectionForTerminal(electionId = null) {
  const eId = Number(electionId || getActiveElectionId());
  activeElectionId = eId;
  const ballotTable = document.getElementById("ballotTableContainer");
  const termTitle = document.getElementById("termActiveTitle");
  const termSub = document.getElementById("termActiveSub");
  const badge = document.getElementById("termEligibleBadge");

  try {
    const res = await fetch(`${API_BASE_URL}/elections/${eId}`);
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || "Could not load election from blockchain.");

    const e = data.election;
    activeElectionCandidates = data.candidates || [];

    if (termTitle) termTitle.innerText = `ELECTION #${e.id}: ${e.title.toUpperCase()}`;
    if (termSub) {
      const startStr = new Date(e.startTime * 1000).toLocaleString();
      const endStr = new Date(e.endTime * 1000).toLocaleString();
      termSub.innerText = `Status: ${e.status} | Window: ${startStr} → ${endStr} | Accepted Encrypted Ballots: ${e.acceptedBallots}`;
    }
    if (badge) {
      badge.innerText = e.status === "Active" ? (hasCastVote ? "ALREADY VOTED" : "ACTIVE") : e.status.toUpperCase();
      badge.style.background = e.status === "Active" && !hasCastVote ? "#10b981" : "#64748b";
    }

    if (ballotTable && activeElectionCandidates.length > 0) {
      ballotTable.innerHTML = activeElectionCandidates.map((c, idx) => {
        const serial = String(idx + 1).padStart(2, "0");
        const disabledAttr = (hasCastVote || e.status !== "Active") ? "disabled" : "";
        return `
          <div class="ballot-row">
            <div class="col-serial">${serial}</div>
            <div class="col-name-party">
              <h4>${escapeHtml(c.name)}</h4>
              <p>${escapeHtml(c.party)}</p>
            </div>
            <div class="col-symbol">${escapeHtml(c.symbol)}</div>
            <div class="col-led"><span id="led-${c.id}" class="vote-led"></span></div>
            <div class="col-button">
              <button class="evm-btn" id="btnVote${c.id}" ${disabledAttr}
                onclick="castEvmVote(${c.id}, '${escapeHtml(c.name).replace(/'/g, "\\'")}', '${escapeHtml(c.symbol).replace(/'/g, "\\'")}')">
                VOTE
              </button>
            </div>
          </div>
        `;
      }).join("");
    }

    // Show clear reason directly above the ballot unit when VOTE buttons are disabled
    if (e.status === "Created") {
      setWorkflowStatus(
        `Voting is NOT open yet for Election #${e.id} (status: Created). Ask the Admin to go to Admin Portal → Elections & Candidates → click "Open Voting".`,
        "info"
      );
    } else if (e.status === "Closed" || e.status === "Tallied") {
      setWorkflowStatus(`Voting has ended for Election #${e.id} (status: ${e.status}).`, "info");
    } else if (hasCastVote) {
      setWorkflowStatus(`You have already cast your encrypted ballot in Election #${e.id}.`, "success");
    } else {
      document.getElementById("terminalWorkflowStatus")?.classList.add("hidden");
    }
  } catch (err) {
    setWorkflowStatus(`Blockchain unavailable: ${err.message}`, "error");
  }
}

function completeVoterLogin(voterData) {
  isVoterLoggedIn = true;
  currentElectorEpic = voterData.epic;
  activeVoterData = voterData;
  hasCastVote = Boolean(voterData.hasVoted);

  ["navHomeItem", "navDatesItem", "navCandidatesItem", "navHowItem"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
  const homeView = document.getElementById("view-home");
  if (homeView) homeView.classList.add("hidden");

  document.getElementById("navDashboardItem")?.classList.remove("hidden");
  document.getElementById("navAdminBtn")?.classList.add("hidden");
  document.getElementById("navRegisterBtn")?.classList.add("hidden");
  document.getElementById("navLoginBtn")?.classList.add("hidden");
  document.getElementById("voterBadge")?.classList.remove("hidden");
  document.getElementById("electorIdBadge").innerText = `ID: ${currentElectorEpic.toUpperCase()}`;
  document.getElementById("navTerminal")?.classList.remove("hidden");

  updateVoterDashboard(voterData);
  loadVoterElectionsList().then(() => {
    refreshVoterStatus();
    loadElectionForTerminal(getActiveElectionId());
  });
  navigateTo("view-dashboard");
}

function handleLogout() {
  isVoterLoggedIn = false;
  currentElectorEpic = null;
  currentAuthToken = null;
  activeVoterData = null;
  activeVoterCommitment = null;
  lastReceiptTxHash = null;
  lastReceiptIntegrityHash = null;
  hasCastVote = false;
  sessionStorage.removeItem("voting_jwt_token");
  KeyManagement.clearPublicKeyCache();

  ["navHomeItem", "navDatesItem", "navCandidatesItem", "navHowItem"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.remove("hidden");
  });
  document.getElementById("view-home")?.classList.remove("hidden");
  document.getElementById("navDashboardItem")?.classList.add("hidden");
  document.getElementById("dashReceiptRow")?.classList.add("hidden");
  document.getElementById("navAdminBtn")?.classList.remove("hidden");
  document.getElementById("navRegisterBtn")?.classList.remove("hidden");
  document.getElementById("navLoginBtn")?.classList.remove("hidden");
  document.getElementById("voterBadge")?.classList.add("hidden");
  document.getElementById("navTerminal")?.classList.add("hidden");
  document.getElementById("loginEpicInput").value = "";
  document.getElementById("loginOtpInput").value = "";
  document.getElementById("authStepId")?.classList.remove("hidden");
  document.getElementById("authStepOtp")?.classList.add("hidden");
  document.getElementById("studentApprovalStatusBox")?.classList.add("hidden");

  navigateTo("view-home");
}

// ========================================================
// 5. HYBRID-ENCRYPTED ON-CHAIN BALLOT SUBMISSION (NO METAMASK)
// ========================================================
async function castEvmVote(candidateId, name, symbol) {
  const eId = getActiveElectionId();

  if (hasCastVote) {
    alert("Duplicate voting prevented: You have already cast a ballot in this election.");
    return;
  }

  const confirmed = confirm(
    `Confirm your encrypted vote for:\n\nCandidate: ${name} ${symbol}\nElection: #${eId}\n\nYour choice will be encrypted locally using AES-256-GCM and wrapped with the election RSA-OAEP-SHA256 public key BEFORE submitting to the blockchain.`
  );
  if (!confirmed) return;

  const evmButtons = document.querySelectorAll(".evm-btn");
  evmButtons.forEach((b) => { b.disabled = true; });
  const led = document.getElementById(`led-${candidateId}`);
  if (led) led.classList.add("glow-red");

  try {
    setWorkflowStatus("Step 1/4: Fetching & SHA-256 verifying election RSA-OAEP public key...", "info");
    const pubKeyEntry = await KeyManagement.fetchElectionPublicKey(eId);

    setWorkflowStatus("Step 2/4: Encrypting ballot with AES-256-GCM & wrapping key with RSA-OAEP-SHA256...", "info");
    const envelope = await BallotEncryption.encryptBallotForElection({
      electionId: eId,
      candidateId,
      rsaPublicKey: pubKeyEntry.cryptoKey,
    });

    setWorkflowStatus("Step 3/4: Recording encrypted ballot immutably on the blockchain...", "info");
    const voteRes = await fetch(`${API_BASE_URL}/vote/cast-encrypted`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${currentAuthToken}`,
      },
      body: JSON.stringify({
        electionId: eId,
        encryptedBallot: envelope.ciphertextBase64,
        iv: envelope.ivBase64,
        authTag: envelope.authTagBase64,
        wrappedAesKey: envelope.wrappedKeyBase64,
        ballotIntegrityHash: envelope.ballotIntegrityHash,
        clientNonce: envelope.clientNonce,
      }),
    });
    const voteData = await voteRes.json();
    if (!voteRes.ok || !voteData.success) {
      throw new Error(voteData.message || "Encrypted ballot submission failed.");
    }

    const receipt = voteData.receipt;
    lastReceiptTxHash = receipt.transactionHash;
    lastReceiptIntegrityHash = receipt.ballotIntegrityHash;

    setWorkflowStatus(
      `Step 4/4: Ballot confirmed on blockchain! Block #${receipt.blockNumber} | Tx: ${receipt.transactionHash.slice(0, 18)}...`,
      "success"
    );

    document.getElementById("slipSerial").innerText = `#${receipt.ballotIndex}`;
    document.getElementById("slipCandidate").innerText = "ENCRYPTED (AES-256-GCM)";
    document.getElementById("slipSymbol").innerText = "🔒";
    document.getElementById("slipTxHash").innerText = `${receipt.transactionHash.slice(0, 26)}...`;
    const slipHashEl = document.getElementById("slipIntegrityHash");
    if (slipHashEl) slipHashEl.innerText = `${receipt.ballotIntegrityHash.slice(0, 26)}...`;

    document.getElementById("receiptSlip").classList.add("printed");
    document.getElementById("receiptTimerDisplay").classList.remove("hidden");

    hasCastVote = true;
    updateVoterDashboard(activeVoterData, receipt.transactionHash, { voterCommitment: activeVoterCommitment });

    let secondsLeft = 7;
    document.getElementById("slipCountdown").innerText = secondsLeft;
    const interval = setInterval(() => {
      secondsLeft--;
      document.getElementById("slipCountdown").innerText = secondsLeft;
      if (secondsLeft <= 0) {
        clearInterval(interval);
        document.getElementById("receiptSlip").classList.remove("printed");
        document.getElementById("receiptTimerDisplay").classList.add("hidden");
        if (led) led.classList.remove("glow-red");
      }
    }, 1000);
  } catch (err) {
    if (led) led.classList.remove("glow-red");
    if (!hasCastVote) evmButtons.forEach((b) => { b.disabled = false; });
    const cleanMsg = err.shortMessage || err.reason || err.message || "Transaction rejected.";
    setWorkflowStatus(`Ballot submission failed: ${cleanMsg}`, "error");
    alert(`Ballot submission failed:\n${cleanMsg}`);
  }
}

async function verifyMyLastBallot() {
  const eId = getActiveElectionId();
  const elInput = document.getElementById("verifyElectionIdInput");
  if (elInput) elInput.value = String(eId);
  if (lastReceiptTxHash) {
    const txInput = document.getElementById("verifyTxHashInput");
    if (txInput) txInput.value = lastReceiptTxHash;
  }
  navigateTo("view-verify");
  await VerificationDashboard.loadVerification(eId);
  if (lastReceiptTxHash) VerificationDashboard.verifySingleTxHash();
}
