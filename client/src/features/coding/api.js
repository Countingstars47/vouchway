import { API_BASE_URL, ApiError } from "../../api.js";
import { authRequest, getToken, logout } from "../../common/session.js";

// Thin wrappers around the Coding Problem Bank API (/api/problems).
export const problemApi = {
  meta: () => authRequest("/problems/meta"),
  facets: () => authRequest("/problems/facets"),
  list: (params) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== "" && value !== undefined && value !== null),
    ).toString();
    return authRequest(`/problems${query ? `?${query}` : ""}`);
  },
  get: (slug) => authRequest(`/problems/${encodeURIComponent(slug)}`),
  create: (body) => authRequest("/problems", { method: "POST", body }),
  update: (id, body) => authRequest(`/problems/${id}`, { method: "PUT", body }),
  remove: (id) => authRequest(`/problems/${id}`, { method: "DELETE" }),
  save: (id) => authRequest(`/problems/${id}/bookmark`, { method: "POST" }),
  unsave: (id) => authRequest(`/problems/${id}/bookmark`, { method: "DELETE" }),
};

export const companiesApi = () => authRequest("/companies");

// Hidden tests too big to type are uploaded as plain text (up to 1 MB) and referenced by id.
export async function uploadTestFile(text) {
  const response = await fetch(`${API_BASE_URL}/problems/test-files`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "text/plain; charset=utf-8", Authorization: `Bearer ${getToken()}` },
    body: text,
  });
  const result = await response.json().catch(() => null);
  if (response.status === 401) logout();
  if (!response.ok) throw new ApiError(result?.message || "The file could not be uploaded.", response.status);
  return result.file;
}

export async function downloadTestFile(fileId) {
  const response = await fetch(`${API_BASE_URL}/problems/test-files/${fileId}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!response.ok) throw new ApiError("The file could not be downloaded.", response.status);
  const link = URL.createObjectURL(await response.blob());
  const anchor = Object.assign(document.createElement("a"), { href: link, download: `hidden-test-${fileId.slice(-6)}.txt` });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(link), 30_000);
}
