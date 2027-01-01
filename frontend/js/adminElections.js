/**
 * Admin Election Lifecycle, Shareable Public Link Generator,
 * Candidate Management (Add/Edit/Delete before voting starts),
 * Encrypted Ballot Monitoring, and Authorized Decryption & Result Publication.
 */

const AdminElections = (() => {
  let electionsCache = [];
  let selectedElectionId = 1;

  function showAlert(id, msg, type = "info") {
    showAdminAlert(id, msg, type);
  }

  function formatTimestamp(ts) {
    if (!ts) return "—";
    return new Date(Number(ts) * 1000).toLocaleString();
  }

  async function loadElections() {
    const tbody = document.getElementById("adminElectionsTableBody");
    const selectEls = [
      document.getElementById("adminCandElectionSelect"),
      document.getElementById("adminMonitorElectionSelect"),
      document.getElementById("adminTallyElectionSelect"),
    ].filter(Boolean);

    try {
      const res = await fetch(`${API_BASE_URL}/elections`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Could not load elections from blockchain.");

      electionsCache = data.data || [];
      if (electionsCache.length > 0 && !electionsCache.some((e) => e.id === selectedElectionId)) {
        selectedElectionId = electionsCache[0].id;
      }

      selectEls.forEach((sel) => {
        if (!electionsCache.length) {
          sel.innerHTML = `<option value="">No elections deployed</option>`;
        } else {
          sel.innerHTML = electionsCache
            .map((e) => `<option value="${e.id}">#${e.id}: ${escapeHtml(e.title)} (${escapeHtml(e.status)})</option>`)
            .join("");
          sel.value = String(selectedElectionId);
        }
      });

      if (tbody) {
        if (!electionsCache.length) {
          tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.25rem;">No elections created on the smart contract yet.</td></tr>`;
        } else {
          const canEdit = canManageVoters();
          tbody.innerHTML = electionsCache.map((e) => {
            const badgeCls =
              e.status === "Active" ? "badge-green" :
              e.status === "Closed" ? "badge-amber" :
              e.status === "Tallied" ? "badge-purple" : "badge-blue";

            const btns = [`<button type="button" class="btn-sm btn-outline-sm" onclick="AdminElections.showShareLink(${e.id})">Share Link</button>`];
            if (canEdit) {
              if (e.status === "Created") {
                btns.push(`<button type="button" class="btn-sm btn-success-sm" onclick="AdminElections.startElection(${e.id})">Open Voting</button>`);
              }
              if (e.status === "Active") {
                btns.push(`<button type="button" class="btn-sm btn-warn-sm" onclick="AdminElections.closeElection(${e.id})">Stop Voting</button>`);
              }
              if (e.status === "Closed") {
                btns.push(`<button type="button" class="btn-sm btn-primary-sm" onclick="AdminElections.inspectBallots(${e.id})">View Votes &amp; Declare</button>`);
              } else if (e.status === "Tallied") {
                btns.push(`<button type="button" class="btn-sm btn-primary-sm" onclick="AdminElections.inspectBallots(${e.id})">View Results</button>`);
              } else {
                btns.push(`<button type="button" class="btn-sm btn-outline-sm" onclick="AdminElections.inspectBallots(${e.id})">Monitor</button>`);
              }
            }

            return `
              <tr>
                <td><strong>#${e.id}</strong></td>
                <td><strong>${escapeHtml(e.title)}</strong><div style="font-size:0.72rem;color:var(--text-muted);font-family:monospace;">Key: ${escapeHtml(e.publicKeyHash.slice(0, 14))}...</div></td>
                <td><span class="badge-pill ${badgeCls}">${escapeHtml(e.status)}</span></td>
                <td style="font-size:0.78rem;">${escapeHtml(formatTimestamp(e.startTime))}<br/>→ ${escapeHtml(formatTimestamp(e.endTime))}</td>
                <td><strong>${e.acceptedBallots}</strong></td>
                <td><div class="action-btn-group">${btns.join("")}</div></td>
              </tr>
            `;
          }).join("");
        }
      }

      if (selectedElectionId) {
        await loadCandidatesForAdmin(selectedElectionId);
      }
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#991b1b;padding:1.25rem;">${escapeHtml(err.message)}</td></tr>`;
      }
    }
  }

  async function loadCandidatesForAdmin(electionId = null) {
    const sel = document.getElementById("adminCandElectionSelect");
    const eId = Number(electionId || (sel && sel.value) || selectedElectionId || 1);
    const tbody = document.getElementById("adminCandidatesTableBody");
    if (!tbody || !eId) return;
    selectedElectionId = eId;

    try {
      const res = await fetch(`${API_BASE_URL}/elections/${eId}`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Unable to fetch candidates.");

      const locked = data.election.status !== "Created";
      const nextIdInput = document.getElementById("newCandId");
      if (nextIdInput && !nextIdInput.value) {
        const maxId = data.candidates.reduce((m, c) => Math.max(m, Number(c.id || 0)), 0);
        nextIdInput.value = String(maxId + 1);
      }

      if (!data.candidates.length) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.25rem;">No candidates added to Election #${eId} yet. Use the <strong>Add New Candidate</strong> form above to add candidates before opening voting.</td></tr>`;
        return;
      }

      tbody.innerHTML = data.candidates.map((c) => {
        const actions = locked || !canManageVoters()
          ? `<span class="badge-pill badge-slate">${locked ? "Locked" : "Read-Only"}</span>`
          : `<div class="action-btn-group">
               <button type="button" class="btn-sm btn-outline-sm" onclick="AdminElections.editCandidate(${eId}, ${c.id}, '${escapeHtml(c.name).replace(/'/g, "\\'")}', '${escapeHtml(c.party).replace(/'/g, "\\'")}', '${escapeHtml(c.symbol).replace(/'/g, "\\'")}')">Edit</button>
               <button type="button" class="btn-sm btn-danger-sm" onclick="AdminElections.deleteCandidate(${eId}, ${c.id})">Remove</button>
             </div>`;
        return `
          <tr>
            <td><strong>#${c.id}</strong></td>
            <td>${escapeHtml(c.name)}</td>
            <td>${escapeHtml(c.party)}</td>
            <td style="font-size:1.3rem;">${escapeHtml(c.symbol)}</td>
            <td>${actions}</td>
          </tr>
        `;
      }).join("");
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#991b1b;padding:1rem;">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function showShareLink(electionId) {
    const box = document.getElementById("adminShareLinkBox");
    if (!box) return;
    try {
      const res = await fetch(`${API_BASE_URL}/elections/${electionId}/share`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Could not generate share link.");

      const lanList = (data.lanUrls || []).map((u) => `
        <div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap;">
          <code style="background:#fff;padding:4px 8px;border:1px solid var(--border);border-radius:4px;font-size:0.8rem;">${escapeHtml(u)}</code>
          <button type="button" class="btn-sm btn-outline-sm" onclick="navigator.clipboard.writeText('${escapeHtml(u)}'); alert('Copied link!');">Copy</button>
        </div>
      `).join("");

      box.innerHTML = `
        <div style="font-weight:800;margin-bottom:4px;">Public Shareable Classroom Link — Election #${electionId}</div>
        <div style="font-size:0.82rem;margin-bottom:6px;">Send one of these links to classmates (use your Wi-Fi/LAN IP URL for other devices on the same network):</div>
        ${lanList}
        <div style="margin-top:8px;font-size:0.75rem;color:var(--text-muted);font-family:monospace;">
          Contract: ${escapeHtml(data.contractAddress || "—")} | Network: ${escapeHtml(data.networkName || "—")} (chainId: ${escapeHtml(data.chainId ?? "—")})
        </div>
      `;
      box.classList.remove("hidden");
    } catch (err) {
      showAlert("adminElectionAlert", err.message, "error");
    }
  }

  async function createElection(event) {
    event.preventDefault();
    hideAdminAlert("adminElectionAlert");

    const title = document.getElementById("newElectionTitle").value.trim();
    const startTime = Math.floor(new Date(document.getElementById("newElectionStart").value).getTime() / 1000);
    const endTime = Math.floor(new Date(document.getElementById("newElectionEnd").value).getTime() / 1000);
    const pubKeyPem = document.getElementById("newElectionPublicKey").value.trim();
    const keyPassphrase = document.getElementById("newElectionKeyPassphrase").value;

    if (!title || isNaN(startTime) || isNaN(endTime) || endTime <= startTime) {
      return showAlert("adminElectionAlert", "Enter a valid title and ensure end time is after start time.", "error");
    }

    const btn = document.getElementById("btnCreateElectionSubmit");
    if (btn) {
      btn.disabled = true;
      btn.innerText = "Creating On-Chain...";
    }

    try {
      const payload = { title, startTime, endTime };
      if (pubKeyPem) payload.publicKeyPem = pubKeyPem;
      else payload.keyPassphrase = keyPassphrase;

      const { response, data } = await adminFetch("/admin/elections", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!response.ok || !data.success) return showAlert("adminElectionAlert", data.message || "Failed to create election.", "error");

      document.getElementById("adminCreateElectionForm").reset();
      selectedElectionId = data.election.electionId;
      showAlert("adminElectionAlert", `Election #${data.election.electionId} created on smart contract!`, "success");
      await loadElections();
      await showShareLink(data.election.electionId);
    } catch (err) {
      showAlert("adminElectionAlert", err.message || "Failed to create election.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = "Create Election on Smart Contract";
      }
    }
  }

  async function addCandidate(event) {
    event.preventDefault();
    hideAdminAlert("adminElectionAlert");

    const electionId = Number(document.getElementById("adminCandElectionSelect").value);
    const candidateId = Number(document.getElementById("newCandId").value);
    const name = document.getElementById("newCandName").value.trim();
    const party = document.getElementById("newCandParty").value.trim();
    const symbol = document.getElementById("newCandSymbol").value.trim();
    const city = document.getElementById("newCandCity").value.trim() || "General";
    const education = (document.getElementById("newCandEducation")?.value || "").trim() || "—";
    const affidavit = (document.getElementById("newCandAffidavit")?.value || "").trim() || "Verified";

    if (!electionId || !candidateId || !name || !party || !symbol) {
      return showAlert("adminElectionAlert", "All required candidate fields must be filled.", "error");
    }
    try {
      const { response, data } = await adminFetch(`/admin/elections/${electionId}/candidates`, {
        method: "POST",
        body: JSON.stringify({ candidateId, name, party, symbol, city, education, affidavit }),
      });
      if (!response.ok || !data.success) return showAlert("adminElectionAlert", data.message || "Failed to add candidate.", "error");
      document.getElementById("adminAddCandidateForm").reset();
      showAlert("adminElectionAlert", data.message, "success");
      await loadCandidatesForAdmin(electionId);
      if (typeof filterCandidates === "function") filterCandidates();
    } catch (err) {
      showAlert("adminElectionAlert", err.message, "error");
    }
  }

  async function editCandidate(electionId, candidateId, oldName, oldParty, oldSymbol) {
    const name = prompt("Candidate Name:", oldName);
    if (!name) return;
    const party = prompt("Party / Affiliation:", oldParty);
    if (!party) return;
    const symbol = prompt("Symbol:", oldSymbol);
    if (!symbol) return;

    try {
      const { response, data } = await adminFetch(`/admin/elections/${electionId}/candidates/${candidateId}`, {
        method: "PUT",
        body: JSON.stringify({ name: name.trim(), party: party.trim(), symbol: symbol.trim() }),
      });
      if (!response.ok || !data.success) return showAlert("adminElectionAlert", data.message || "Update failed.", "error");
      showAlert("adminElectionAlert", data.message, "success");
      await loadCandidatesForAdmin(electionId);
      if (typeof filterCandidates === "function") filterCandidates();
    } catch (err) {
      showAlert("adminElectionAlert", err.message, "error");
    }
  }

  async function deleteCandidate(electionId, candidateId) {
    if (!confirm(`Remove Candidate #${candidateId} from Election #${electionId}?`)) return;
    try {
      const { response, data } = await adminFetch(`/admin/elections/${electionId}/candidates/${candidateId}`, {
        method: "DELETE",
      });
      if (!response.ok || !data.success) return showAlert("adminElectionAlert", data.message || "Delete failed.", "error");
      showAlert("adminElectionAlert", data.message, "success");
      await loadCandidatesForAdmin(electionId);
      if (typeof filterCandidates === "function") filterCandidates();
    } catch (err) {
      showAlert("adminElectionAlert", err.message, "error");
    }
  }

  async function startElection(electionId) {
    if (!confirm(`Open Voting for Election #${electionId}? Candidates will be permanently locked on the smart contract.`)) return;
    try {
      const { response, data } = await adminFetch(`/admin/elections/${electionId}/start`, { method: "POST" });
      if (!response.ok || !data.success) return showAlert("adminElectionAlert", data.message || "Could not start election.", "error");
      showAlert("adminElectionAlert", data.message, "success");
      await loadElections();
    } catch (err) {
      showAlert("adminElectionAlert", err.message, "error");
    }
  }

  async function closeElection(electionId, redirectToTally = false) {
    if (!confirm(`Stop/Close voting for Election #${electionId}? No more ballots will be accepted and candidate-wise vote counts will unlock.`)) return;
    try {
      const { response, data } = await adminFetch(`/admin/elections/${electionId}/close`, { method: "POST" });
      if (!response.ok || !data.success) return showAlert("adminElectionAlert", data.message || "Could not close election.", "error");
      showAlert("adminElectionAlert", data.message, "success");
      showAlert("adminTallyAlert", `Voting stopped for Election #${electionId}! Click "Count Votes (Preview)" below to view each candidate's votes and declare final results.`, "success");
      await loadElections();
      if (redirectToTally) {
        openAdminTab("tally");
        await loadBallotsMonitor(electionId);
      }
    } catch (err) {
      showAlert("adminElectionAlert", err.message, "error");
    }
  }

  function renderAdminVoteCounts(tally, isDeclared) {
    const body = document.getElementById("adminVoteCountBody");
    const badge = document.getElementById("adminVoteCountStatusBadge");
    if (!body) return;

    if (badge) {
      badge.innerText = isDeclared ? "RESULTS DECLARED" : "PREVIEW (NOT DECLARED YET)";
      badge.className = `badge-pill ${isDeclared ? "badge-purple" : "badge-amber"}`;
    }

    const sorted = [...(tally.candidates || [])].sort((a, b) => b.voteCount - a.voteCount);
    const maxVotes = sorted.length > 0 ? sorted[0].voteCount : 0;
    const COLORS = ["#4f46e5", "#10b981", "#f59e0b", "#0ea5e9", "#ec4899", "#8b5cf6"];

    const rowsHtml = sorted.map((c, i) => {
      const color = COLORS[i % COLORS.length];
      const pct = c.percentage !== undefined ? c.percentage : (tally.totalValidBallots > 0 ? Number(((c.voteCount / tally.totalValidBallots) * 100).toFixed(2)) : 0);
      const winTag = c.voteCount > 0 && c.voteCount === maxVotes
        ? ` <span class="badge-pill badge-green" style="font-size:0.68rem;">${isDeclared ? "WINNER" : "LEADING"}</span>`
        : "";
      return `
        <tr>
          <td><strong>#${c.id}</strong></td>
          <td><span style="font-size:1.15rem;margin-right:6px;">${escapeHtml(c.symbol)}</span><strong>${escapeHtml(c.name)}</strong>${winTag}</td>
          <td>${escapeHtml(c.party)}</td>
          <td style="font-size:1rem;font-weight:800;color:${color};">${c.voteCount}</td>
          <td style="min-width:150px;">
            <div style="display:flex;justify-content:space-between;font-size:0.78rem;font-weight:700;margin-bottom:3px;">
              <span>${pct}%</span>
            </div>
            <div style="background:#e2e8f0;border-radius:999px;height:10px;overflow:hidden;">
              <div style="background:${color};height:100%;width:${pct}%;"></div>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    const declareBtnHtml = isDeclared
      ? `<div style="margin-top:12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
           <span class="badge-pill badge-green">Final results are declared &amp; visible to all students!</span>
           <button type="button" class="btn-sm btn-outline-sm" onclick="navigateTo('view-verify')">Open Public Results Page</button>
         </div>`
      : `<div style="margin-top:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
           <button type="button" class="btn-sm btn-success-sm" style="padding:10px 18px;font-size:0.88rem;" onclick="AdminElections.declareResultsNow(${tally.electionId})">📢 Declare &amp; Publish Final Results</button>
           <span style="font-size:0.78rem;color:var(--text-muted);">Once declared, results are permanently recorded on the blockchain and visible to every student.</span>
         </div>`;

    body.innerHTML = `
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:12px;font-size:0.84rem;">
        <span><strong>Total Accepted Ballots:</strong> ${tally.totalAcceptedBallots}</span>
        <span><strong>Valid Counted:</strong> ${tally.totalValidBallots}</span>
        <span><strong>Rejected/Corrupted:</strong> ${tally.totalRejectedBallots}</span>
      </div>
      <div class="table-responsive" style="margin-bottom:0;">
        <table class="eci-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Candidate</th>
              <th>Party</th>
              <th>Votes</th>
              <th>Vote Share</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${declareBtnHtml}
      ${tally.resultsRecordHash ? `<div style="margin-top:10px;font-family:monospace;font-size:0.72rem;color:var(--text-muted);word-break:break-all;"><strong>Results SHA-256 Hash:</strong> ${escapeHtml(tally.resultsRecordHash)}</div>` : ""}
    `;
  }

  async function previewVoteCounts(electionId) {
    hideAdminAlert("adminTallyAlert");
    const body = document.getElementById("adminVoteCountBody");
    const passInput = document.getElementById("tallyKeyPassphrase");
    const passphrase = passInput ? passInput.value : "";

    if (body) body.innerHTML = `<p style="color:var(--text-muted);">Decrypting accepted ballots, validating SHA-256 &amp; AES-256-GCM tags, and counting votes...</p>`;

    try {
      const payload = passphrase ? { keyPassphrase: passphrase } : { useLocalKeystore: true };
      const { response, data } = await adminFetch(`/admin/elections/${electionId}/preview-tally`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!response.ok || !data.success) throw new Error(data.message || "Could not decrypt & count votes.");
      renderAdminVoteCounts(data.tally, Boolean(data.alreadyDeclared));
    } catch (err) {
      if (body) body.innerHTML = `<p style="color:#991b1b;font-weight:600;">${escapeHtml(err.message)}</p>`;
      showAlert("adminTallyAlert", err.message, "error");
    }
  }

  async function declareResultsNow(electionId) {
    if (!confirm(`Declare and permanently publish the final results for Election #${electionId}?\n\nAll students will immediately be able to view the final vote counts and charts.`)) {
      return;
    }
    hideAdminAlert("adminTallyAlert");
    const passInput = document.getElementById("tallyKeyPassphrase");
    const passphrase = passInput ? passInput.value : "";

    try {
      const payload = passphrase ? { keyPassphrase: passphrase } : { useLocalKeystore: true };
      const { response, data } = await adminFetch(`/admin/elections/${electionId}/tally-publish`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!response.ok || !data.success) throw new Error(data.message || "Result declaration failed.");

      showAlert("adminTallyAlert", `Final results declared on-chain for Election #${electionId}! Block #${data.tally.blockNumber}`, "success");
      renderAdminVoteCounts(data.tally, true);
      await loadElections();
      await loadBallotsMonitor(electionId);
    } catch (err) {
      showAlert("adminTallyAlert", err.message, "error");
    }
  }

  async function inspectBallots(electionId = null) {
    const sel = document.getElementById("adminMonitorElectionSelect");
    const eId = Number(electionId || (sel && sel.value) || selectedElectionId || 1);
    if (sel) sel.value = String(eId);
    const tSel = document.getElementById("adminTallyElectionSelect");
    if (tSel) tSel.value = String(eId);
    openAdminTab("tally");
    await loadBallotsMonitor(eId);
  }

  async function loadBallotsMonitor(electionId = null) {
    const sel = document.getElementById("adminMonitorElectionSelect");
    const eId = Number(electionId || (sel && sel.value) || selectedElectionId || 1);
    const tSel = document.getElementById("adminTallyElectionSelect");
    if (tSel) tSel.value = String(eId);
    const tbody = document.getElementById("adminBallotsMonitorBody");
    const meta = document.getElementById("adminTallyElectionMeta");
    const quick = document.getElementById("adminQuickTallyActions");
    const countBody = document.getElementById("adminVoteCountBody");
    const countBadge = document.getElementById("adminVoteCountStatusBadge");

    try {
      const { response, data } = await adminFetch(`/admin/elections/${eId}/ballots`);
      if (!response.ok || !data.success) throw new Error(data.message || "Failed to retrieve encrypted ballots.");
      if (meta) {
        meta.innerHTML = `Election <strong>#${eId}</strong> | Status: <strong>${escapeHtml(data.status)}</strong> | Total Accepted Encrypted Ballots: <strong>${data.totalAcceptedBallots}</strong> | Protected Keystore: <strong>${data.hasKeystore ? "Present" : "Use Local PEM"}</strong>`;
      }

      if (quick) {
        if (data.status === "Active") {
          quick.innerHTML = `<button type="button" class="btn-sm btn-warn-sm" style="padding:8px 14px;" onclick="AdminElections.closeElection(${eId}, true)">⏹ Stop Voting &amp; Unlock Counts</button>`;
        } else if (data.status === "Closed") {
          quick.innerHTML = `
            <button type="button" class="btn-sm btn-primary-sm" style="padding:8px 14px;" onclick="AdminElections.previewVoteCounts(${eId})">🔍 Count Votes (Preview)</button>
            <button type="button" class="btn-sm btn-success-sm" style="padding:8px 14px;" onclick="AdminElections.declareResultsNow(${eId})">📢 Declare Results</button>
          `;
        } else if (data.status === "Tallied") {
          quick.innerHTML = `<button type="button" class="btn-sm btn-outline-sm" style="padding:8px 14px;" onclick="navigateTo('view-verify')">Open Public Results</button>`;
        } else {
          quick.innerHTML = "";
        }
      }

      if (countBody && countBadge) {
        if (data.status === "Created") {
          countBadge.innerText = "NOT STARTED";
          countBadge.className = "badge-pill badge-blue";
          countBody.innerHTML = `<p style="color:var(--text-muted);">Voting has not started yet. Add candidates and click <strong>Open Voting</strong> in the Elections &amp; Candidates tab.</p>`;
        } else if (data.status === "Active") {
          countBadge.innerText = "SEALED WHILE VOTING IS OPEN";
          countBadge.className = "badge-pill badge-amber";
          countBody.innerHTML = `
            <p style="margin-bottom:10px;"><strong>${data.totalAcceptedBallots}</strong> encrypted ballot(s) have been cast so far. Individual candidate counts stay cryptographically sealed until voting stops.</p>
            <button type="button" class="btn-sm btn-warn-sm" style="padding:8px 14px;" onclick="AdminElections.closeElection(${eId}, true)">⏹ Stop Voting &amp; View Candidate Vote Counts</button>
          `;
        } else if (data.status === "Closed") {
          countBadge.innerText = "READY TO COUNT & DECLARE";
          countBadge.className = "badge-pill badge-green";
          countBody.innerHTML = `
            <p style="margin-bottom:10px;">Voting is stopped! Click <strong>Count Votes (Preview)</strong> to decrypt and inspect how many votes each candidate received, then click <strong>Declare Results</strong>.</p>
            <div class="action-btn-group">
              <button type="button" class="btn-sm btn-primary-sm" style="padding:9px 16px;" onclick="AdminElections.previewVoteCounts(${eId})">🔍 Count Votes (Preview)</button>
              <button type="button" class="btn-sm btn-success-sm" style="padding:9px 16px;" onclick="AdminElections.declareResultsNow(${eId})">📢 Declare &amp; Publish Results</button>
            </div>
          `;
        } else if (data.status === "Tallied") {
          // Automatically display declared results inside Admin Dashboard!
          const res = await fetch(`${API_BASE_URL}/vote/results/${eId}`);
          const pub = await res.json();
          if (res.ok && pub.success && pub.isPublished) {
            renderAdminVoteCounts({
              electionId: eId,
              totalAcceptedBallots: pub.totalAcceptedBallots,
              totalValidBallots: pub.totalValidBallots,
              totalRejectedBallots: pub.totalRejectedBallots,
              resultsRecordHash: pub.resultsRecordHash,
              candidates: pub.results,
            }, true);
          }
        }
      }

      if (!tbody) return;
      if (!data.ballots.length) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1rem;">No encrypted ballots submitted yet.</td></tr>`;
        return;
      }
      tbody.innerHTML = data.ballots.map((b) => `
        <tr>
          <td><strong>#${b.ballotIndex}</strong></td>
          <td style="font-family:monospace;font-size:0.74rem;" title="${escapeHtml(b.ballotIntegrityHash)}">${escapeHtml(b.ballotIntegrityHash.slice(0, 18))}...</td>
          <td style="font-family:monospace;font-size:0.74rem;">${escapeHtml(b.encryptedBallot.slice(0, 24))}...</td>
          <td style="font-size:0.76rem;">${escapeHtml(formatTimestamp(b.submittedAt))}</td>
          <td><span class="badge-pill ${b.integrityValid ? "badge-green" : "badge-red"}">${b.integrityValid ? "SHA-256 Valid" : "Tampered!"}</span></td>
        </tr>
      `).join("");
    } catch (err) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#991b1b;padding:1rem;">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function runAuthorizedTallyAndPublish(event) {
    event.preventDefault();
    hideAdminAlert("adminTallyAlert");

    const eId = Number(document.getElementById("adminTallyElectionSelect").value);
    const pemFileInput = document.getElementById("tallyPrivateKeyFile");
    const pemText = document.getElementById("tallyPrivateKeyPem").value.trim();
    const passphrase = document.getElementById("tallyKeyPassphrase").value;
    const outputBox = document.getElementById("adminTallyOutputBox");
    if (!eId) return showAlert("adminTallyAlert", "Select an election first.", "error");

    const btn = document.getElementById("btnRunTallyPublish");
    if (btn) {
      btn.disabled = true;
      btn.innerText = "Decrypting & Verifying...";
    }

    try {
      let localPrivateKeyPem = pemText;
      if (!localPrivateKeyPem && pemFileInput && pemFileInput.files && pemFileInput.files[0]) {
        localPrivateKeyPem = await pemFileInput.files[0].text();
      }

      let bodyPayload = {};
      if (localPrivateKeyPem) {
        const [ballotRes, elRes] = await Promise.all([
          adminFetch(`/admin/elections/${eId}/ballots`),
          fetch(`${API_BASE_URL}/elections/${eId}`).then((r) => r.json()),
        ]);
        if (!ballotRes.response.ok || !ballotRes.data.success) throw new Error(ballotRes.data.message || "Failed to retrieve ballots.");
        if (!elRes.success) throw new Error(elRes.message || "Failed to load candidates.");

        const localTally = await BallotDecryption.tallyBallotsLocally(eId, ballotRes.data.ballots, elRes.candidates, localPrivateKeyPem);
        localPrivateKeyPem = "";
        document.getElementById("tallyPrivateKeyPem").value = "";
        bodyPayload = { precomputedResults: localTally };
      } else if (passphrase) {
        bodyPayload = { keyPassphrase: passphrase };
        document.getElementById("tallyKeyPassphrase").value = "";
      } else {
        bodyPayload = { useLocalKeystore: true };
      }

      const { response, data } = await adminFetch(`/admin/elections/${eId}/tally-publish`, {
        method: "POST",
        body: JSON.stringify(bodyPayload),
      });
      if (!response.ok || !data.success) throw new Error(data.message || "Result publication failed.");

      showAlert("adminTallyAlert", data.message, "success");
      if (outputBox) {
        outputBox.classList.remove("hidden");
        const rows = data.tally.candidates
          .map((c) => `<li>${escapeHtml(c.symbol)} <strong>${escapeHtml(c.name)}</strong>: ${c.voteCount} vote(s) (${c.percentage}%)</li>`)
          .join("");
        outputBox.innerHTML = `
          <div style="font-weight:800;margin-bottom:6px;">Final Tally Published On-Chain (Election #${data.tally.electionId})</div>
          <div style="font-size:0.84rem;margin-bottom:8px;">
            Accepted: <strong>${data.tally.totalAcceptedBallots}</strong> |
            Valid Counted: <strong>${data.tally.totalValidBallots}</strong> |
            Rejected: <strong>${data.tally.totalRejectedBallots}</strong>
          </div>
          <ul style="margin-left:18px;font-size:0.86rem;margin-bottom:8px;">${rows}</ul>
          <div style="font-family:monospace;font-size:0.74rem;word-break:break-all;">
            Results SHA-256 Hash: ${escapeHtml(data.tally.resultsRecordHash)}<br/>
            Publication Tx: ${escapeHtml(data.tally.txHash)} (Block #${data.tally.blockNumber})
          </div>
        `;
      }
      await loadElections();
      await loadBallotsMonitor(eId);
    } catch (err) {
      showAlert("adminTallyAlert", err.message || "Authorized tally failed.", "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerText = "Decrypt, Verify & Publish Results On-Chain";
      }
    }
  }

  return {
    loadElections,
    loadCandidatesForAdmin,
    showShareLink,
    createElection,
    addCandidate,
    editCandidate,
    deleteCandidate,
    startElection,
    closeElection,
    inspectBallots,
    loadBallotsMonitor,
    previewVoteCounts,
    declareResultsNow,
    runAuthorizedTallyAndPublish,
  };
})();
