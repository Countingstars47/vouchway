const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// TEMPORARY: stands in for real login until the group's auth lands.
export const getDevUsername = () => localStorage.getItem("devUsername") || "";
export const setDevUsername = (name) => localStorage.setItem("devUsername", name);

async function request(path, { method = "GET", body, auth = false } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (auth) headers["x-dev-username"] = getDevUsername();

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data;
}

export const showcaseApi = {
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
};
