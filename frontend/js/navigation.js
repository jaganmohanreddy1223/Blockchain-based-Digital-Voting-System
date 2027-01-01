// View Navigation Handler
function navigateTo(viewId) {
  if (isVoterLoggedIn && !["view-dashboard", "view-terminal", "view-verify"].includes(viewId)) {
    viewId = "view-dashboard";
  }
  if (isAdminLoggedIn && !["view-admin", "view-verify"].includes(viewId)) {
    viewId = "view-admin";
  }

  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".view-panel").forEach((p) => p.classList.remove("active"));

  const targetBtn = document.querySelector(`[data-view="${viewId}"]`);
  const targetPanel = document.getElementById(viewId);

  if (targetBtn) targetBtn.classList.add("active");
  if (targetPanel) targetPanel.classList.add("active");

  if (isAdminLoggedIn && viewId === "view-admin") updateAdminNavHighlight();
  if (viewId === "view-admin-login") checkBackendConnection(false);
  if (viewId === "view-candidates" && typeof filterCandidates === "function") filterCandidates();
  if (viewId === "view-verify") {
    const elInput = document.getElementById("verifyElectionIdInput");
    if (elInput && !elInput.value) elInput.value = String(sharedElectionId || 1);
    VerificationDashboard.loadVerification(sharedElectionId || 1);
  }
  if (viewId === "view-terminal" && isVoterLoggedIn) loadElectionForTerminal(getActiveElectionId());

  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const view = btn.getAttribute("data-view");
    if (view) navigateTo(view);
  });
});
