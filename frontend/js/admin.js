// ========================================================
// ADMIN PORTAL: AUTH, USER MANAGEMENT & VOTER MANAGEMENT
// ========================================================
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showAdminAlert(elementId, message, type = "info") {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message;
  el.className = `inline-alert ${type}`;
  el.classList.remove("hidden");
}

function hideAdminAlert(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.classList.add("hidden");
  el.textContent = "";
}

function formatRoleLabel(role) {
  if (role === "super_admin") return "Super Admin";
  if (role === "election_officer") return "Election Officer";
  if (role === "auditor") return "Auditor";
  return role || "Admin";
}

function getRoleBadgeClass(role) {
  if (role === "super_admin") return "badge-purple";
  if (role === "election_officer") return "badge-blue";
  return "badge-slate";
}

function canManageVoters() {
  return currentAdmin && (currentAdmin.role === "super_admin" || currentAdmin.role === "election_officer");
}

function canManageAdmins() {
  return currentAdmin && currentAdmin.role === "super_admin";
}

async function adminFetch(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (currentAdminToken) {
    headers["Authorization"] = `Bearer ${currentAdminToken}`;
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && isAdminLoggedIn) {
    handleAdminLogout("Your admin session expired. Please sign in again.");
    throw new Error(data.message || "Admin session expired.");
  }

  return { response, data };
}

function updateAdminNavHighlight() {
  const votersBtn = document.getElementById("navAdminVotersBtn");
  const usersBtn = document.getElementById("navAdminUsersBtn");
  if (votersBtn) votersBtn.classList.toggle("active", activeAdminTab === "voters");
  if (usersBtn) usersBtn.classList.toggle("active", activeAdminTab === "users");
}

function applyAdminRolePermissions() {
  const voterEditor = canManageVoters();
  const adminEditor = canManageAdmins();

  const btnCreateVoter = document.getElementById("btnToggleCreateVoter");
  const voterNotice = document.getElementById("voterRoleNotice");
  if (btnCreateVoter) btnCreateVoter.classList.toggle("hidden", !voterEditor);
  if (voterNotice) voterNotice.classList.toggle("hidden", voterEditor);
  if (!voterEditor) toggleCreateVoterCard(false);

  const btnCreateUser = document.getElementById("btnToggleCreateUser");
  const adminNotice = document.getElementById("adminRoleNotice");
  if (btnCreateUser) btnCreateUser.classList.toggle("hidden", !adminEditor);
  if (adminNotice) adminNotice.classList.toggle("hidden", adminEditor);
  if (!adminEditor) toggleCreateUserCard(false);
}

function completeAdminLogin(adminData, stats = null) {
  isAdminLoggedIn = true;
  currentAdmin = adminData;

  ["navHomeItem", "navDatesItem", "navCandidatesItem", "navHowItem"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
  const homeView = document.getElementById("view-home");
  if (homeView) homeView.classList.add("hidden");

  document.getElementById("navAdminVotersItem").classList.remove("hidden");
  document.getElementById("navAdminUsersItem").classList.remove("hidden");
  if (document.getElementById("navAdminBtn")) document.getElementById("navAdminBtn").classList.add("hidden");
  if (document.getElementById("navRegisterBtn")) document.getElementById("navRegisterBtn").classList.add("hidden");
  document.getElementById("navLoginBtn").classList.add("hidden");

  document.getElementById("adminBadge").classList.remove("hidden");
  document.getElementById("adminIdentityBadge").innerText = `ADMIN: ${adminData.username.toUpperCase()}`;

  document.getElementById("adminHeaderName").innerText = adminData.fullName || adminData.username;
  document.getElementById("adminHeaderMeta").innerText = `@${adminData.username}${adminData.email ? ` • ${adminData.email}` : ""}`;
  const roleBadge = document.getElementById("adminHeaderRoleBadge");
  roleBadge.innerText = formatRoleLabel(adminData.role).toUpperCase();
  roleBadge.className = `badge-pill ${getRoleBadgeClass(adminData.role)}`;

  if (stats) updateAdminOverviewStats(stats);
  applyAdminRolePermissions();
  navigateTo("view-admin");
  openAdminTab(activeAdminTab || "voters");
}

async function handleAdminLogin(event) {
  event.preventDefault();
  hideAdminAlert("adminLoginAlert");

  const username = document.getElementById("adminUsernameInput").value.trim().toLowerCase();
  const password = document.getElementById("adminPasswordInput").value;
  const submitBtn = document.getElementById("btnAdminLoginSubmit");

  if (!username || !password) {
    return showAdminAlert("adminLoginAlert", "Username and password are required.", "error");
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerText = "Authenticating...";
  }

  try {
    await resolveApiBaseUrl(false);
    const response = await fetch(`${API_BASE_URL}/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const result = await response.json();

    if (!response.ok || !result.success) {
      return showAdminAlert("adminLoginAlert", result.message || "Admin authentication failed.", "error");
    }

    currentAdminToken = result.token;
    sessionStorage.setItem("admin_jwt_token", currentAdminToken);
    document.getElementById("adminPasswordInput").value = "";
    completeAdminLogin(result.admin);
    await loadAdminOverview();
  } catch (err) {
    updateApiStatusUI(false, API_BASE_URL);
    showAdminAlert("adminLoginAlert", `Unable to reach backend server at ${API_BASE_URL}. Ensure the backend API is running on port 5000.`, "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerText = "Sign In to Admin Console";
    }
  }
}

function handleAdminLogout(noticeMessage = null) {
  isAdminLoggedIn = false;
  currentAdmin = null;
  currentAdminToken = null;
  adminVotersCache = [];
  adminUsersCache = [];
  sessionStorage.removeItem("admin_jwt_token");

  ["navHomeItem", "navDatesItem", "navCandidatesItem", "navHowItem"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove("hidden");
  });
  const homeView = document.getElementById("view-home");
  if (homeView) homeView.classList.remove("hidden");

  document.getElementById("navAdminVotersItem").classList.add("hidden");
  document.getElementById("navAdminUsersItem").classList.add("hidden");
  document.getElementById("adminBadge").classList.add("hidden");

  if (document.getElementById("navAdminBtn")) document.getElementById("navAdminBtn").classList.remove("hidden");
  if (document.getElementById("navRegisterBtn")) document.getElementById("navRegisterBtn").classList.remove("hidden");
  document.getElementById("navLoginBtn").classList.remove("hidden");

  closeEditVoterModal();
  closeEditAdminModal();
  hideAdminAlert("adminVoterAlert");
  hideAdminAlert("adminUserAlert");

  if (noticeMessage) {
    navigateTo("view-admin-login");
    showAdminAlert("adminLoginAlert", noticeMessage, "error");
  } else {
    navigateTo("view-home");
  }
}

function openAdminTab(tab) {
  const valid = ["voters", "users", "elections", "tally"];
  activeAdminTab = valid.includes(tab) ? tab : "voters";

  const panels = {
    voters: "adminPanelVoters",
    users: "adminPanelUsers",
    elections: "adminPanelElections",
    tally: "adminPanelTally",
  };
  const tabs = {
    voters: "tabBtnVoters",
    users: "tabBtnUsers",
    elections: "tabBtnElections",
    tally: "tabBtnTally",
  };

  Object.keys(panels).forEach((key) => {
    const p = document.getElementById(panels[key]);
    const b = document.getElementById(tabs[key]);
    if (p) p.classList.toggle("hidden", key !== activeAdminTab);
    if (b) b.classList.toggle("active", key === activeAdminTab);
  });
  updateAdminNavHighlight();

  if (activeAdminTab === "voters") loadAdminVoters();
  else if (activeAdminTab === "users") loadAdminUsers();
  else if (activeAdminTab === "elections") AdminElections.loadElections();
  else if (activeAdminTab === "tally") {
    AdminElections.loadElections().then(() => AdminElections.loadBallotsMonitor());
  }
}

function updateAdminOverviewStats(stats) {
  if (stats) {
    document.getElementById("statTotalVoters").innerText = stats.totalVoters ?? 0;
    const pendingEl = document.getElementById("statPendingApprovals");
    if (pendingEl) pendingEl.innerText = stats.pendingApprovals ?? 0;
    document.getElementById("statWhitelistedVoters").innerText = stats.approvedVoters ?? stats.whitelistedVoters ?? 0;
    document.getElementById("statSuspendedVoters").innerText = stats.rejectedVoters ?? stats.suspendedVoters ?? 0;
    document.getElementById("statVotesCast").innerText = stats.votesCast ?? 0;
    document.getElementById("statActiveAdmins").innerText =
      stats.activeAdmins !== undefined && stats.totalAdmins !== undefined
        ? `${stats.activeAdmins} / ${stats.totalAdmins}`
        : (stats.activeAdmins ?? 0);
  }
}

async function loadAdminOverview() {
  try {
    const { response, data } = await adminFetch("/admin/me");
    if (response.ok && data.success) {
      currentAdmin = data.admin;
      document.getElementById("adminHeaderName").innerText = currentAdmin.fullName || currentAdmin.username;
      document.getElementById("adminHeaderMeta").innerText = `@${currentAdmin.username}${currentAdmin.email ? ` • ${currentAdmin.email}` : ""}`;
      const roleBadge = document.getElementById("adminHeaderRoleBadge");
      roleBadge.innerText = formatRoleLabel(currentAdmin.role).toUpperCase();
      roleBadge.className = `badge-pill ${getRoleBadgeClass(currentAdmin.role)}`;
      updateAdminOverviewStats(data.stats);
      applyAdminRolePermissions();
    }
  } catch (err) {
    console.error("Failed to load admin overview:", err);
  }
}

async function refreshAdminConsole() {
  await loadAdminOverview();
  if (activeAdminTab === "voters") {
    await loadAdminVoters();
  } else if (activeAdminTab === "users") {
    await loadAdminUsers();
  } else if (activeAdminTab === "elections") {
    await AdminElections.loadElections();
  } else if (activeAdminTab === "tally") {
    await AdminElections.loadElections();
    await AdminElections.loadBallotsMonitor();
  }
}

// ---------- Admin Voter Management ----------
function toggleCreateVoterCard(forceState) {
  const card = document.getElementById("adminCreateVoterCard");
  if (!card) return;
  const shouldShow = forceState !== undefined ? forceState : card.classList.contains("hidden");
  card.classList.toggle("hidden", !shouldShow);
}

function resetVoterFilters() {
  document.getElementById("voterSearchInput").value = "";
  document.getElementById("voterConstituencyFilter").value = "all";
  document.getElementById("voterStatusFilter").value = "";
  loadAdminVoters();
}

async function loadAdminVoters() {
  const tbody = document.getElementById("adminVotersTableBody");
  if (!tbody) return;

  const search = document.getElementById("voterSearchInput").value.trim();
  const constituency = document.getElementById("voterConstituencyFilter").value;
  const status = document.getElementById("voterStatusFilter").value;

  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (constituency && constituency !== "all") params.set("constituency", constituency);
  if (status) params.set("status", status);

  try {
    const query = params.toString() ? `?${params.toString()}` : "";
    const { response, data } = await adminFetch(`/admin/voters${query}`);
    if (!response.ok || !data.success) {
      return showAdminAlert("adminVoterAlert", data.message || "Failed to load voters.", "error");
    }
    adminVotersCache = data.data || [];
    if (data.stats) updateAdminOverviewStats({ ...data.stats });
    renderAdminVotersTable(adminVotersCache);
  } catch (err) {
    showAdminAlert("adminVoterAlert", err.message || "Error fetching voters.", "error");
  }
}

function renderAdminVotersTable(voters) {
  const tbody = document.getElementById("adminVotersTableBody");
  const editable = canManageVoters();

  if (!voters.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No voters match the current filters.</td></tr>`;
    return;
  }

  tbody.innerHTML = voters.map(v => {
    const epicEsc = escapeHtml(v.epic);
    const nameEsc = escapeHtml(v.fullName || "—");
    const collegeInfo = [v.collegeName, v.department, v.yearOfStudy].filter(Boolean).join(" • ") || v.constituency || "—";
    const constEsc = escapeHtml(collegeInfo);
    const status = v.approvalStatus || (v.isWhitelisted ? "approved" : "pending");
    const dupFlags = Array.isArray(v.duplicateFlags) ? v.duplicateFlags : [];
    const dupHtml = dupFlags.length > 0
      ? `<div style="margin-top:4px;font-size:0.7rem;color:#92400e;background:#fef3c7;border:1px solid #fcd34d;border-radius:4px;padding:2px 6px;display:inline-block;">
           ⚠ Duplicate: ${dupFlags.map((f) => `${escapeHtml(f.label)} (${escapeHtml(f.matchedEpic)})`).join(", ")}
         </div>`
      : "";

    const whitelistBadge = status === "approved"
      ? `<span class="badge-pill badge-green">${v.approvedBy === "auto_verify" ? "Auto-Approved" : "Approved"}</span>`
      : status === "rejected"
      ? `<span class="badge-pill badge-red" title="${escapeHtml(v.rejectionReason || "")}">Rejected</span>`
      : `<span class="badge-pill badge-amber">Pending Review</span>`;

    const ballotBadge = v.hasVoted
      ? `<span class="badge-pill badge-green">Voted</span>`
      : `<span class="badge-pill badge-blue">Not Voted</span>`;

    const actionBtns = [];
    if (status !== "approved") {
      actionBtns.push(`<button type="button" class="btn-sm btn-success-sm" onclick="approveAdminVoter('${epicEsc}')">Approve</button>`);
    }
    if (status !== "rejected" && !v.hasVoted) {
      actionBtns.push(`<button type="button" class="btn-sm btn-warn-sm" onclick="rejectAdminVoter('${epicEsc}')">Reject</button>`);
    }
    actionBtns.push(`<button type="button" class="btn-sm btn-outline-sm" onclick="openEditVoterModal('${epicEsc}')">Edit</button>`);
    actionBtns.push(
      v.hasVoted
        ? `<button type="button" class="btn-sm btn-danger-sm" disabled title="Cannot delete a student who has already voted">Delete</button>`
        : `<button type="button" class="btn-sm btn-danger-sm" onclick="deleteAdminVoter('${epicEsc}')">Delete</button>`
    );

    const actionsHtml = editable
      ? `<div class="action-btn-group">${actionBtns.join("")}</div>`
      : `<span class="badge-pill badge-slate">Read-Only</span>`;

    return `
      <tr>
        <td style="font-family: monospace; font-weight: 700; color: var(--eci-navy);">${epicEsc}</td>
        <td>${nameEsc}${v.email ? `<div style="font-size:0.72rem;color:var(--text-muted);">${escapeHtml(v.email)}</div>` : ""}${dupHtml}</td>
        <td style="font-size:0.8rem;">${constEsc}</td>
        <td style="font-size: 0.78rem; color: var(--text-muted);">Salted SHA-256</td>
        <td>${whitelistBadge}</td>
        <td>${ballotBadge}</td>
        <td>${actionsHtml}</td>
      </tr>
    `;
  }).join("");
}

async function adminCreateVoter(event) {
  event.preventDefault();
  hideAdminAlert("adminVoterAlert");

  const fullName = document.getElementById("adminNewVoterName").value.trim();
  const epic = document.getElementById("adminNewVoterEpic").value.trim().toUpperCase();
  const aadhaarLast4 = document.getElementById("adminNewVoterAadhaar").value.trim();
  const constituency = document.getElementById("adminNewVoterConstituency").value;
  const isWhitelisted = document.getElementById("adminNewVoterWhitelist").checked;
  const submitBtn = document.getElementById("btnAdminCreateVoterSubmit");

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerText = "Enrolling...";
  }

  try {
    const { response, data } = await adminFetch("/admin/voters", {
      method: "POST",
      body: JSON.stringify({ fullName, epic, aadhaarLast4, constituency, isWhitelisted }),
    });

    if (!response.ok || !data.success) {
      return showAdminAlert("adminVoterAlert", data.message || "Failed to enroll voter.", "error");
    }

    document.getElementById("adminCreateVoterForm").reset();
    document.getElementById("adminNewVoterWhitelist").checked = true;
    toggleCreateVoterCard(false);
    showAdminAlert("adminVoterAlert", data.message || `Voter ${epic} enrolled successfully.`, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminVoterAlert", err.message || "Failed to enroll voter.", "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerText = "Enroll Voter";
    }
  }
}

function openEditVoterModal(epic) {
  const voter = adminVotersCache.find(v => v.epic === epic);
  if (!voter) return;
  hideAdminAlert("editVoterModalAlert");
  document.getElementById("editVoterEpicInput").value = voter.epic;
  document.getElementById("editVoterEpicLabel").innerText = voter.epic;
  document.getElementById("editVoterNameInput").value = voter.fullName || "";
  document.getElementById("editVoterConstituencyInput").value = voter.constituency || "New Delhi";
  document.getElementById("editVoterWhitelistInput").checked = Boolean(voter.isWhitelisted);
  document.getElementById("editVoterModal").classList.remove("hidden");
}

function closeEditVoterModal() {
  const modal = document.getElementById("editVoterModal");
  if (modal) modal.classList.add("hidden");
  hideAdminAlert("editVoterModalAlert");
}

async function submitEditVoter(event) {
  event.preventDefault();
  hideAdminAlert("adminVoterAlert");
  hideAdminAlert("editVoterModalAlert");

  const epic = document.getElementById("editVoterEpicInput").value;
  const fullName = document.getElementById("editVoterNameInput").value.trim();
  const constituency = document.getElementById("editVoterConstituencyInput").value;
  const isWhitelisted = document.getElementById("editVoterWhitelistInput").checked;
  const saveBtn = document.getElementById("btnSaveVoterEdit");

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerText = "Saving...";
  }

  try {
    const { response, data } = await adminFetch(`/admin/voters/${encodeURIComponent(epic)}`, {
      method: "PATCH",
      body: JSON.stringify({ fullName, constituency, isWhitelisted }),
    });

    if (!response.ok || !data.success) {
      return showAdminAlert("editVoterModalAlert", data.message || "Failed to update voter.", "error");
    }

    closeEditVoterModal();
    showAdminAlert("adminVoterAlert", data.message || `Voter ${epic} updated.`, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("editVoterModalAlert", err.message || "Failed to update voter.", "error");
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerText = "Save Changes";
    }
  }
}

async function toggleVoterWhitelist(epic, makeWhitelisted) {
  hideAdminAlert("adminVoterAlert");
  try {
    const { response, data } = await adminFetch(`/admin/voters/${encodeURIComponent(epic)}`, {
      method: "PATCH",
      body: JSON.stringify({ isWhitelisted: makeWhitelisted }),
    });

    if (!response.ok || !data.success) {
      return showAdminAlert("adminVoterAlert", data.message || "Failed to update voter status.", "error");
    }

    showAdminAlert(
      "adminVoterAlert",
      `Voter ${epic} ${makeWhitelisted ? "whitelisted" : "suspended"} successfully.`,
      "success"
    );
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminVoterAlert", err.message || "Failed to update voter status.", "error");
  }
}

async function deleteAdminVoter(epic) {
  if (!confirm(`Remove voter ${epic} from the electoral registry? This revokes whitelist eligibility.`)) {
    return;
  }
  hideAdminAlert("adminVoterAlert");
  try {
    const { response, data } = await adminFetch(`/admin/voters/${encodeURIComponent(epic)}`, {
      method: "DELETE",
    });

    if (!response.ok || !data.success) {
      return showAdminAlert("adminVoterAlert", data.message || "Failed to delete voter.", "error");
    }

    showAdminAlert("adminVoterAlert", data.message || `Voter ${epic} deleted.`, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminVoterAlert", err.message || "Failed to delete voter.", "error");
  }
}

// ---------- Admin User Management ----------
function toggleCreateUserCard(forceState) {
  const card = document.getElementById("adminCreateUserCard");
  if (!card) return;
  const shouldShow = forceState !== undefined ? forceState : card.classList.contains("hidden");
  card.classList.toggle("hidden", !shouldShow);
}

async function loadAdminUsers() {
  const tbody = document.getElementById("adminUsersTableBody");
  if (!tbody) return;
  try {
    const { response, data } = await adminFetch("/admin/users");
    if (!response.ok || !data.success) {
      return showAdminAlert("adminUserAlert", data.message || "Failed to load admin users.", "error");
    }
    adminUsersCache = data.data || [];
    renderAdminUsersTable(adminUsersCache);
  } catch (err) {
    showAdminAlert("adminUserAlert", err.message || "Error loading admin users.", "error");
  }
}

function renderAdminUsersTable(users) {
  const tbody = document.getElementById("adminUsersTableBody");
  const isSuperAdmin = canManageAdmins();

  if (!users.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">No admin accounts found.</td></tr>`;
    return;
  }

  tbody.innerHTML = users.map(u => {
    const userEsc = escapeHtml(u.username);
    const nameEsc = escapeHtml(u.fullName || "—");
    const emailEsc = escapeHtml(u.email || "—");
    const isSelf = currentAdmin && u.username === currentAdmin.username;
    const selfTag = isSelf ? ` <span class="badge-pill badge-amber">You</span>` : "";
    const roleBadge = `<span class="badge-pill ${getRoleBadgeClass(u.role)}">${escapeHtml(formatRoleLabel(u.role))}</span>`;
    const statusBadge = u.isActive
      ? `<span class="badge-pill badge-green">Active</span>`
      : `<span class="badge-pill badge-red">Disabled</span>`;
    const lastLogin = u.lastLoginAt ? escapeHtml(new Date(u.lastLoginAt).toLocaleString()) : "Never";

    const toggleBtn = u.isActive
      ? `<button type="button" class="btn-sm btn-warn-sm" ${isSelf ? 'disabled title="Cannot disable your own active session"' : `onclick="toggleAdminUserActive('${userEsc}', false)"`}>Disable</button>`
      : `<button type="button" class="btn-sm btn-success-sm" onclick="toggleAdminUserActive('${userEsc}', true)">Enable</button>`;

    const deleteBtn = `<button type="button" class="btn-sm btn-danger-sm" ${isSelf ? 'disabled title="Cannot delete your own active account"' : `onclick="deleteAdminUser('${userEsc}')"`}>Delete</button>`;

    const actionsHtml = isSuperAdmin
      ? `<div class="action-btn-group">
           <button type="button" class="btn-sm btn-outline-sm" onclick="openEditAdminModal('${userEsc}')">Edit</button>
           ${toggleBtn}
           ${deleteBtn}
         </div>`
      : `<span class="badge-pill badge-slate">Read-Only</span>`;

    return `
      <tr>
        <td style="font-family: monospace; font-weight: 700; color: var(--eci-navy);">${userEsc}${selfTag}</td>
        <td>${nameEsc}</td>
        <td>${emailEsc}</td>
        <td>${roleBadge}</td>
        <td>${statusBadge}</td>
        <td style="font-size: 0.8rem; color: var(--text-muted);">${lastLogin}</td>
        <td>${actionsHtml}</td>
      </tr>
    `;
  }).join("");
}

async function adminCreateUser(event) {
  event.preventDefault();
  hideAdminAlert("adminUserAlert");

  const username = document.getElementById("newAdminUsername").value.trim().toLowerCase();
  const fullName = document.getElementById("newAdminFullName").value.trim();
  const email = document.getElementById("newAdminEmail").value.trim();
  const role = document.getElementById("newAdminRole").value;
  const password = document.getElementById("newAdminPassword").value;
  const submitBtn = document.getElementById("btnAdminCreateUserSubmit");

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerText = "Creating...";
  }

  try {
    const { response, data } = await adminFetch("/admin/users", {
      method: "POST",
      body: JSON.stringify({ username, fullName, email, role, password }),
    });

    if (!response.ok || !data.success) {
      return showAdminAlert("adminUserAlert", data.message || "Failed to create admin user.", "error");
    }

    document.getElementById("adminCreateUserForm").reset();
    toggleCreateUserCard(false);
    showAdminAlert("adminUserAlert", data.message || `Admin user "${username}" created.`, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminUserAlert", err.message || "Failed to create admin user.", "error");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerText = "Create Admin Account";
    }
  }
}

function openEditAdminModal(username) {
  const user = adminUsersCache.find(u => u.username === username);
  if (!user) return;
  hideAdminAlert("editAdminModalAlert");
  document.getElementById("editAdminUsernameInput").value = user.username;
  document.getElementById("editAdminUsernameLabel").innerText = user.username;
  document.getElementById("editAdminFullNameInput").value = user.fullName || "";
  document.getElementById("editAdminEmailInput").value = user.email || "";
  document.getElementById("editAdminRoleInput").value = user.role || "election_officer";
  document.getElementById("editAdminPasswordInput").value = "";
  document.getElementById("editAdminActiveInput").checked = Boolean(user.isActive);
  document.getElementById("editAdminActiveInput").disabled = Boolean(currentAdmin && user.username === currentAdmin.username);
  document.getElementById("editAdminModal").classList.remove("hidden");
}

function closeEditAdminModal() {
  const modal = document.getElementById("editAdminModal");
  if (modal) modal.classList.add("hidden");
  hideAdminAlert("editAdminModalAlert");
}

async function submitEditAdmin(event) {
  event.preventDefault();
  hideAdminAlert("adminUserAlert");
  hideAdminAlert("editAdminModalAlert");

  const username = document.getElementById("editAdminUsernameInput").value;
  const fullName = document.getElementById("editAdminFullNameInput").value.trim();
  const email = document.getElementById("editAdminEmailInput").value.trim();
  const role = document.getElementById("editAdminRoleInput").value;
  const isActive = document.getElementById("editAdminActiveInput").checked;
  const password = document.getElementById("editAdminPasswordInput").value;
  const saveBtn = document.getElementById("btnSaveAdminEdit");

  const payload = { fullName, email, role, isActive };
  if (password && password.length > 0) {
    payload.password = password;
  }

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerText = "Saving...";
  }

  try {
    const { response, data } = await adminFetch(`/admin/users/${encodeURIComponent(username)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });

    if (!response.ok || !data.success) {
      return showAdminAlert("editAdminModalAlert", data.message || "Failed to update admin user.", "error");
    }

    closeEditAdminModal();
    showAdminAlert("adminUserAlert", data.message || `Admin user "${username}" updated.`, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("editAdminModalAlert", err.message || "Failed to update admin user.", "error");
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerText = "Save Changes";
    }
  }
}

async function toggleAdminUserActive(username, makeActive) {
  hideAdminAlert("adminUserAlert");
  try {
    const { response, data } = await adminFetch(`/admin/users/${encodeURIComponent(username)}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: makeActive }),
    });

    if (!response.ok || !data.success) {
      return showAdminAlert("adminUserAlert", data.message || "Failed to update admin status.", "error");
    }

    showAdminAlert(
      "adminUserAlert",
      `Admin user "${username}" ${makeActive ? "enabled" : "disabled"}.`,
      "success"
    );
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminUserAlert", err.message || "Failed to update admin status.", "error");
  }
}

async function deleteAdminUser(username) {
  if (!confirm(`Permanently remove admin account "${username}"?`)) {
    return;
  }
  hideAdminAlert("adminUserAlert");
  try {
    const { response, data } = await adminFetch(`/admin/users/${encodeURIComponent(username)}`, {
      method: "DELETE",
    });

    if (!response.ok || !data.success) {
      return showAdminAlert("adminUserAlert", data.message || "Failed to delete admin user.", "error");
    }

    showAdminAlert("adminUserAlert", data.message || `Admin user "${username}" removed.`, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminUserAlert", err.message || "Failed to delete admin user.", "error");
  }
}

async function restoreAdminSessionIfPresent() {
  if (!currentAdminToken) return;
  try {
    await resolveApiBaseUrl(false);
    const { response, data } = await adminFetch("/admin/me");
    if (response.ok && data.success && data.admin) {
      completeAdminLogin(data.admin, data.stats);
    } else {
      sessionStorage.removeItem("admin_jwt_token");
      currentAdminToken = null;
    }
  } catch (err) {
    console.warn("Could not restore admin session:", err);
  }
}




async function approveAdminVoter(epic) {
  hideAdminAlert("adminVoterAlert");
  try {
    const { response, data } = await adminFetch(`/admin/voters/${encodeURIComponent(epic)}/approve`, { method: "POST" });
    if (!response.ok || !data.success) return showAdminAlert("adminVoterAlert", data.message || "Approval failed.", "error");
    showAdminAlert("adminVoterAlert", data.message, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminVoterAlert", err.message, "error");
  }
}

async function rejectAdminVoter(epic) {
  const reason = prompt(`Optional reason for rejecting ${epic}:`, "Not on eligible student roster");
  if (reason === null) return;
  hideAdminAlert("adminVoterAlert");
  try {
    const { response, data } = await adminFetch(`/admin/voters/${encodeURIComponent(epic)}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
    if (!response.ok || !data.success) return showAdminAlert("adminVoterAlert", data.message || "Rejection failed.", "error");
    showAdminAlert("adminVoterAlert", data.message, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminVoterAlert", err.message, "error");
  }
}

async function registerVoterCommitmentOnChain(epic) {
  const electionId = Number(prompt("Enter Election ID to register this student's salted SHA-256 commitment on-chain:", "1"));
  if (!electionId || isNaN(electionId)) return;
  hideAdminAlert("adminVoterAlert");
  try {
    const { response, data } = await adminFetch(`/admin/voters/${encodeURIComponent(epic)}/register-onchain`, {
      method: "POST",
      body: JSON.stringify({ electionId }),
    });
    if (!response.ok || !data.success) return showAdminAlert("adminVoterAlert", data.message || "On-chain registration failed.", "error");
    showAdminAlert("adminVoterAlert", `${data.message} Commitment: ${data.commitment.slice(0, 18)}...`, "success");
    await refreshAdminConsole();
  } catch (err) {
    showAdminAlert("adminVoterAlert", err.message, "error");
  }
}
