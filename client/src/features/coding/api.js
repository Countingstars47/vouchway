import { authRequest } from "../../common/session.js";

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
