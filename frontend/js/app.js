// Initial Execution
window.addEventListener("DOMContentLoaded", () => {
  const langSelect = document.getElementById("langSelect");
  if (langSelect) {
    langSelect.value = "en";
    if (typeof changeLanguage === "function") changeLanguage();
  }
  if (typeof resolveApiBaseUrl === "function") {
    resolveApiBaseUrl(false).then(() => {
      if (typeof loadSharedElectionBanner === "function") {
        loadSharedElectionBanner();
      }
    });
  }
  if (typeof restoreAdminSessionIfPresent === "function") {
    restoreAdminSessionIfPresent();
  }
});
