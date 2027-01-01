/**
 * Blockchain Verification & Published Results Dashboard (with SVG + Bar Percentage Charts).
 * Independently verifies SHA-256 integrity hashes in the browser via Web Crypto API.
 * NEVER reveals voter identities or plaintext ballot choices.
 */

const VerificationDashboard = (() => {
  let cachedVerification = null;
  const CHART_COLORS = ["#4f46e5", "#10b981", "#f59e0b", "#0ea5e9", "#ec4899", "#8b5cf6", "#14b8a6", "#f43f5e"];

  function setStatusText(id, text, className = null) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerText = text;
    if (className) el.className = className;
  }

  function buildDonutSvg(results, totalValid) {
    if (totalValid <= 0) {
      return `<div style="text-align:center;color:var(--text-muted);font-size:0.84rem;padding:1.5rem;">No valid votes cast.</div>`;
    }
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const slices = results.map((r, i) => {
      const fraction = r.voteCount / totalValid;
      const dash = fraction * circumference;
      const color = CHART_COLORS[i % CHART_COLORS.length];
      const svgSlice = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${color}" stroke-width="26"
        stroke-dasharray="${dash.toFixed(2)} ${circumference.toFixed(2)}"
        stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 80 80)" />`;
      offset += dash;
      return svgSlice;
    }).join("");

    return `
      <svg viewBox="0 0 160 160" width="160" height="160" style="display:block;margin:0 auto;" aria-label="Vote share donut chart">
        <circle cx="80" cy="80" r="${radius}" fill="none" stroke="#e2e8f0" stroke-width="26" />
        ${slices}
        <text x="80" y="76" text-anchor="middle" font-size="22" font-weight="800" fill="#312e81">${totalValid}</text>
        <text x="80" y="94" text-anchor="middle" font-size="10" font-weight="700" fill="#64748b">VALID VOTES</text>
      </svg>
    `;
  }

  async function loadVerification(electionId = null) {
    const selectEl = document.getElementById("verifyElectionIdInput");
    const eId = Number(electionId || (selectEl ? selectEl.value : sharedElectionId || 1) || 1);
    if (selectEl) selectEl.value = String(eId);
    const alertEl = document.getElementById("verifyAlert");
    const tbody = document.getElementById("verifyBallotsTableBody");
    const resultsBox = document.getElementById("verifyResultsContainer");

    if (alertEl) alertEl.classList.add("hidden");
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.25rem;">Loading on-chain ballot records &amp; verifying SHA-256 integrity hashes...</td></tr>`;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/elections/${eId}/verify`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Unable to fetch election verification data.");

      const v = data.verification;
      cachedVerification = v;

      let browserVerifiedCount = 0;
      let browserFailedCount = 0;
      const verifiedBallots = [];

      for (const b of v.ballots) {
        const check = await CryptoHash.verifyBallotIntegrityHash(
          {
            electionId: Number(b.electionId),
            ciphertextBase64: b.encryptedBallot,
            ivBase64: b.iv,
            authTagBase64: b.authTag,
            wrappedKeyBase64: b.wrappedAesKey,
            clientNonce: b.clientNonce,
          },
          b.ballotIntegrityHash
        );
        if (check.valid) browserVerifiedCount += 1;
        else browserFailedCount += 1;
        verifiedBallots.push({ ...b, browserIntegrityValid: check.valid });
      }

      setStatusText("verifyContractAddr", v.contractAddress || "Not Deployed");
      setStatusText("verifyNetworkName", `${v.networkName || "Unknown"} (chainId: ${v.chainId ?? "—"})`);
      setStatusText("verifyElectionId", `#${v.electionId} — ${v.title}`);
      setStatusText("verifyElectionStatus", v.status, `badge-pill ${v.status === "Active" ? "badge-green" : v.status === "Tallied" ? "badge-purple" : "badge-amber"}`);
      setStatusText("verifyTotalBallots", String(v.totalAcceptedBallots));
      setStatusText("verifyRecordHash", v.electionRecordHash || "—");
      setStatusText("verifyPublicKeyHash", v.publicKeyHash || "—");

      const integrityBadge = browserFailedCount === 0
        ? `VERIFIED (${browserVerifiedCount}/${v.totalAcceptedBallots} Intact)`
        : `TAMPER DETECTED (${browserFailedCount} Invalid!)`;
      setStatusText("verifyOverallStatus", integrityBadge, `badge-pill ${browserFailedCount === 0 ? "badge-green" : "badge-red"}`);

      if (tbody) {
        if (!verifiedBallots.length) {
          tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.25rem;">No encrypted ballots submitted in this election yet.</td></tr>`;
        } else {
          tbody.innerHTML = verifiedBallots.map((b) => {
            const txShort = b.txHash ? `${escapeHtml(b.txHash.slice(0, 14))}...` : "On-chain record";
            const hashShort = `${escapeHtml(b.ballotIntegrityHash.slice(0, 16))}...`;
            const cipherPreview = `${escapeHtml(b.encryptedBallot.slice(0, 22))}...`;
            const timeStr = b.submittedAt ? escapeHtml(new Date(b.submittedAt * 1000).toLocaleString()) : "—";
            const statusHtml = b.browserIntegrityValid
              ? `<span class="badge-pill badge-green">SHA-256 Valid</span>`
              : `<span class="badge-pill badge-red">Hash Mismatch</span>`;

            return `
              <tr>
                <td><strong>#${b.ballotIndex}</strong></td>
                <td style="font-family:monospace;font-size:0.78rem;" title="${escapeHtml(b.txHash || "")}">${txShort}</td>
                <td style="font-family:monospace;font-size:0.76rem;" title="${escapeHtml(b.ballotIntegrityHash)}">${hashShort}</td>
                <td style="font-family:monospace;font-size:0.74rem;" title="AES-256-GCM Ciphertext">${cipherPreview}</td>
                <td style="font-size:0.78rem;">${timeStr}</td>
                <td>${statusHtml}</td>
              </tr>
            `;
          }).join("");
        }
      }

      if (resultsBox) {
        await renderPublishedResults(eId, v.results, resultsBox);
      }
    } catch (err) {
      if (alertEl) {
        alertEl.textContent = err.message || "Failed to load verification data.";
        alertEl.className = "inline-alert error";
        alertEl.classList.remove("hidden");
      }
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#991b1b;padding:1.25rem;">${escapeHtml(err.message)}</td></tr>`;
      }
      setStatusText("verifyOverallStatus", "Unavailable", "badge-pill badge-red");
    }
  }

  async function renderPublishedResults(electionId, resultsMeta, container) {
    if (!resultsMeta || !resultsMeta.isPublished) {
      container.innerHTML = `
        <div style="background:#f8fafc;border:1px dashed var(--border);border-radius:8px;padding:1rem;color:var(--text-muted);font-size:0.88rem;">
          <strong>Results Sealed:</strong> Preliminary counts are strictly hidden until the election closes and authorized post-election decryption &amp; tallying is published on-chain.
        </div>
      `;
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/vote/results/${electionId}`);
      const data = await res.json();
      if (!res.ok || !data.success || !data.isPublished) {
        container.innerHTML = `<p style="color:var(--text-muted);font-size:0.88rem;">Results not published yet.</p>`;
        return;
      }

      const sorted = [...data.results].sort((a, b) => b.voteCount - a.voteCount);
      const topVotes = sorted.length > 0 ? sorted[0].voteCount : 0;
      const barRows = sorted.map((r, i) => {
        const pct = r.percentage !== undefined
          ? r.percentage
          : (data.totalValidBallots > 0 ? Number(((r.voteCount / data.totalValidBallots) * 100).toFixed(2)) : 0);
        const color = CHART_COLORS[i % CHART_COLORS.length];
        const leaderTag = r.voteCount > 0 && r.voteCount === topVotes ? ` <span class="badge-pill badge-green" style="font-size:0.68rem;">WINNER</span>` : "";
        return `
          <div style="margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.9rem;font-weight:700;margin-bottom:4px;gap:8px;flex-wrap:wrap;">
              <span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${color};margin-right:6px;"></span>${escapeHtml(r.symbol)} ${escapeHtml(r.name)} <span style="font-weight:400;color:var(--text-muted);">(${escapeHtml(r.party)})</span>${leaderTag}</span>
              <span>${r.voteCount} vote(s) — <strong style="color:${color};">${pct}%</strong></span>
            </div>
            <div style="background:#e2e8f0;border-radius:999px;height:14px;overflow:hidden;">
              <div style="background:${color};height:100%;width:${pct}%;transition:width 0.4s ease;"></div>
            </div>
          </div>
        `;
      }).join("");

      container.innerHTML = `
        <div style="margin-bottom:14px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;font-size:0.84rem;">
          <span class="badge-pill badge-purple">FINAL PUBLISHED RESULTS</span>
          <span><strong>Accepted:</strong> ${data.totalAcceptedBallots}</span>
          <span><strong>Valid Counted:</strong> ${data.totalValidBallots}</span>
          <span><strong>Rejected/Corrupted:</strong> ${data.totalRejectedBallots}</span>
          <span class="badge-pill ${data.totalValidBallots + data.totalRejectedBallots === data.totalAcceptedBallots ? "badge-green" : "badge-red"}">
            ${data.totalValidBallots + data.totalRejectedBallots === data.totalAcceptedBallots ? "Reconciled ✓" : "Mismatch!"}
          </span>
        </div>
        <div style="display:grid;grid-template-columns:minmax(180px,220px) 1fr;gap:1.5rem;align-items:center;" class="results-chart-grid">
          <div>${buildDonutSvg(sorted, data.totalValidBallots)}</div>
          <div>${barRows}</div>
        </div>
        <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--border);font-family:monospace;font-size:0.74rem;color:var(--text-muted);word-break:break-all;">
          <strong>Results SHA-256 Record Hash:</strong> ${escapeHtml(data.resultsRecordHash || "—")}
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<p style="color:#991b1b;font-size:0.86rem;">Failed to load results: ${escapeHtml(err.message)}</p>`;
    }
  }

  async function verifySingleTxHash(event) {
    if (event) event.preventDefault();
    const input = document.getElementById("verifyTxHashInput");
    const out = document.getElementById("verifyTxResultBox");
    if (!input || !out) return;
    const txHash = input.value.trim();
    if (!txHash) return;

    out.classList.remove("hidden");
    out.className = "inline-alert info";
    out.textContent = "Verifying transaction hash on blockchain & checking SHA-256 integrity hash...";

    try {
      const res = await fetch(`${API_BASE_URL}/vote/verify/${encodeURIComponent(txHash)}`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "Transaction not found.");
      const v = data.verification;
      const intactText = v.integrityValid === true
        ? "VALID (SHA-256 matches encrypted ballot)"
        : v.integrityValid === false
        ? "INVALID — TAMPER DETECTED!"
        : "Confirmed on-chain";

      out.className = `inline-alert ${v.integrityValid === false ? "error" : "success"}`;
      out.innerHTML = `
        <strong>Verified Transaction Receipt</strong><br/>
        Tx Hash: <span style="font-family:monospace;word-break:break-all;">${escapeHtml(v.txHash)}</span><br/>
        Block: <strong>#${escapeHtml(v.blockNumber)}</strong> | On-Chain Status: <strong>${escapeHtml(v.onChainStatus)}</strong><br/>
        Ballot Integrity Hash: <span style="font-family:monospace;word-break:break-all;">${escapeHtml(v.ballotIntegrityHash || "—")}</span><br/>
        Integrity Check: <strong>${intactText}</strong>
      `;
    } catch (err) {
      out.className = "inline-alert error";
      out.textContent = err.message || "Verification failed.";
    }
  }

  async function runIntegrityTamperDemo() {
    const out = document.getElementById("verifyTxResultBox");
    if (!out) return;
    if (!cachedVerification || !cachedVerification.ballots || cachedVerification.ballots.length === 0) {
      out.classList.remove("hidden");
      out.className = "inline-alert info";
      out.textContent = "Submit at least one encrypted ballot first to run the integrity tamper-detection check.";
      return;
    }

    const sample = cachedVerification.ballots[0];
    const tamperedCiphertext = sample.encryptedBallot.slice(0, -2) + (sample.encryptedBallot.endsWith("AA") ? "BB" : "AA");
    const check = await CryptoHash.verifyBallotIntegrityHash(
      {
        electionId: sample.electionId,
        ciphertextBase64: tamperedCiphertext,
        ivBase64: sample.iv,
        authTagBase64: sample.authTag,
        wrappedKeyBase64: sample.wrappedAesKey,
        clientNonce: sample.clientNonce,
      },
      sample.ballotIntegrityHash
    );

    out.classList.remove("hidden");
    out.className = `inline-alert ${check.valid ? "error" : "success"}`;
    out.innerHTML = `
      <strong>Tamper Detection Check Passed (Read-Only)</strong><br/>
      Flipped bytes in a local copy of Ballot #${sample.ballotIndex}'s AES-256-GCM ciphertext.<br/>
      Original SHA-256 Hash: <span style="font-family:monospace;">${escapeHtml(sample.ballotIntegrityHash.slice(0, 26))}...</span><br/>
      Tampered SHA-256 Hash: <span style="font-family:monospace;">${escapeHtml(check.recomputedHash.slice(0, 26))}...</span><br/>
      Match Result: <strong>${check.valid ? "MATCH (UNEXPECTED)" : "REJECTED — MODIFICATION DETECTED"}</strong>
    `;
  }

  return {
    loadVerification,
    verifySingleTxHash,
    runIntegrityTamperDemo,
  };
})();
