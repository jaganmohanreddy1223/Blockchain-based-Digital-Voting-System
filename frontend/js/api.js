let currentLang = "en";
let currentElectorEpic = null;
let hasCastVote = false;

// Detect ?election=<id> from shareable public election link
function getSharedElectionIdFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const val = Number(params.get("election") || params.get("electionId"));
    return val > 0 ? val : null;
  } catch {
    return null;
  }
}

let sharedElectionId = getSharedElectionIdFromUrl() || 1;

// Multi-device friendly API URL: automatically uses the origin the student opened!
const isHttpOrigin = window.location.protocol === "http:" || window.location.protocol === "https:";
const DEFAULT_API_CANDIDATES = isHttpOrigin
  ? [`${window.location.origin}/api/v1`, "http://localhost:5000/api/v1", "http://127.0.0.1:5000/api/v1"]
  : ["http://localhost:5000/api/v1", "http://127.0.0.1:5000/api/v1"];

let API_BASE_URL = (localStorage.getItem("voting_api_base_url") || DEFAULT_API_CANDIDATES[0]).replace(/\/+$/, "");

function updateApiStatusUI(isOnline, url, detail = "") {
  const badge = document.getElementById("adminApiStatusBadge");
  const endpointText = document.getElementById("adminApiEndpointText");
  if (badge) {
    badge.innerText = isOnline ? "Connected" : "Offline";
    badge.className = `badge-pill ${isOnline ? "badge-green" : "badge-red"}`;
  }
  if (endpointText) {
    endpointText.innerText = isOnline
      ? `${url}${detail ? ` (${detail})` : ""}`
      : `${url} — Start backend: npm start inside backend/`;
  }
}

async function probeApiHealth(baseUrl) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    return json && json.status === "online" ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function resolveApiBaseUrl(forceProbe = false) {
  const customUrl = localStorage.getItem("voting_api_base_url");
  const candidates = customUrl
    ? [customUrl.replace(/\/+$/, ""), ...DEFAULT_API_CANDIDATES]
    : [API_BASE_URL, ...DEFAULT_API_CANDIDATES];
  const uniqueCandidates = [...new Set(candidates)];

  for (const candidate of uniqueCandidates) {
    const health = await probeApiHealth(candidate);
    if (health) {
      API_BASE_URL = candidate;
      updateApiStatusUI(true, API_BASE_URL, health.blockchain || health.database || "Online");
      return true;
    }
    if (!forceProbe && customUrl && candidate === customUrl.replace(/\/+$/, "")) {
      break;
    }
  }

  updateApiStatusUI(false, API_BASE_URL);
  return false;
}

async function checkBackendConnection(showFeedback = false) {
  const badge = document.getElementById("adminApiStatusBadge");
  if (badge) {
    badge.innerText = "Checking...";
    badge.className = "badge-pill badge-slate";
  }
  const ok = await resolveApiBaseUrl(true);
  if (showFeedback) {
    if (ok) {
      showAdminAlert("adminLoginAlert", `Connected to backend API at ${API_BASE_URL}`, "success");
    } else {
      showAdminAlert("adminLoginAlert", `Cannot reach backend API at ${API_BASE_URL}. Start the backend server.`, "error");
    }
  }
  return ok;
}

function toggleApiUrlConfig() {
  const row = document.getElementById("adminApiConfigRow");
  const input = document.getElementById("adminApiUrlInput");
  if (!row) return;
  row.classList.toggle("hidden");
  if (!row.classList.contains("hidden") && input) {
    input.value = API_BASE_URL;
  }
}

async function saveCustomApiUrl() {
  const input = document.getElementById("adminApiUrlInput");
  const raw = input ? input.value.trim().replace(/\/+$/, "") : "";
  if (!raw) return;
  const normalized = raw.endsWith("/api/v1") ? raw : `${raw}/api/v1`;
  localStorage.setItem("voting_api_base_url", normalized);
  API_BASE_URL = normalized;
  await checkBackendConnection(true);
}

async function resetApiUrl() {
  localStorage.removeItem("voting_api_base_url");
  API_BASE_URL = DEFAULT_API_CANDIDATES[0];
  const input = document.getElementById("adminApiUrlInput");
  if (input) input.value = API_BASE_URL;
  await checkBackendConnection(true);
}

// Only auth JWT session tokens live in sessionStorage (per-tab).
// All shared classroom election data lives on the backend & blockchain — NEVER localStorage.
let currentAuthToken = sessionStorage.getItem("voting_jwt_token") || null;
let isVoterLoggedIn = false;
let currentAdminToken = sessionStorage.getItem("admin_jwt_token") || null;
let currentAdmin = null;
let isAdminLoggedIn = false;
let adminVotersCache = [];
let adminUsersCache = [];
let activeAdminTab = "voters";
