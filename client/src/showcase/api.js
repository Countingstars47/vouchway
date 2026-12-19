// Same base URL and token storage as the login pages in App.jsx.
const API_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");
const TOKEN_KEY = "vouchway_access_token";

export const getToken = () => window.sessionStorage.getItem(TOKEN_KEY);

async function request(path, { method = "GET", body, auth = false, token } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (auth || token) headers.Authorization = `Bearer ${token || getToken()}`;

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Request failed.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export const showcaseApi = {
  me: () => request("/auth/me", { auth: true }),
  listMine: () => request("/projects", { auth: true }),
  create: (project) => request("/projects", { method: "POST", body: project, auth: true }),
  update: (id, project) =>
    request(`/projects/${id}`, { method: "PUT", body: project, auth: true }),
  remove: (id) => request(`/projects/${id}`, { method: "DELETE", auth: true }),
  setVisibility: (id, changes) =>
    request(`/projects/${id}/visibility`, { method: "PATCH", body: changes, auth: true }),
  reorder: (ids) =>
    request("/projects/reorder", { method: "PATCH", body: { ids }, auth: true }),
  getPublic: (username) => request(`/showcase/${encodeURIComponent(username)}`),
  githubRepos: (username) =>
    request(`/github/${encodeURIComponent(username)}/repos`, { auth: true }),
  githubImport: (username, repos) =>
    request("/github/import", { method: "POST", body: { username, repos }, auth: true }),
  githubRefresh: () => request("/github/refresh", { method: "POST", auth: true }),

  // Vouches (job seeker)
  vouches: () => request("/vouches", { auth: true }),
  searchReferrers: (q) => request(`/vouches/referrers?q=${encodeURIComponent(q)}`, { auth: true }),
  requestVouch: (body) => request("/vouches", { method: "POST", body, auth: true }),
  hideVouch: (id, isHidden) =>
    request(`/vouches/${id}/visibility`, { method: "PATCH", body: { isHidden }, auth: true }),
  cancelVouch: (id) => request(`/vouches/${id}`, { method: "DELETE", auth: true }),

  // Vouches (verified referrer)
  vouchInbox: () => request("/vouches/inbox", { auth: true }),
  acceptVouch: (id, body) => request(`/vouches/inbox/${id}/accept`, { method: "POST", body, auth: true }),
  declineVouch: (id) => request(`/vouches/inbox/${id}/decline`, { method: "POST", auth: true }),

  // Showcase Insights
  insights: () => request("/insights", { auth: true }),
  recordVisit: (username, visitorId, token) =>
    request(`/showcase/${encodeURIComponent(username)}/visit`, {
      method: "POST",
      body: { visitorId },
      token,
    }),
};
