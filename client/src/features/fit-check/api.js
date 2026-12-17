import { apiRequest } from "../../api.js";
import { authRequest } from "../../common/session.js";

export const fitCheckApi = {
  resumes: () => authRequest("/fit-check/resumes"),
  list: () => authRequest("/fit-check"),
  get: (id) => authRequest(`/fit-check/${encodeURIComponent(id)}`),
  create: (body) => authRequest("/fit-check", { method: "POST", body }),
  coach: (id) => authRequest(`/fit-check/${encodeURIComponent(id)}/coach`, { method: "POST" }),
  saveCoach: (id, acceptedSuggestionIds) => authRequest(
    `/fit-check/${encodeURIComponent(id)}/coach/save`,
    { method: "POST", body: { acceptedSuggestionIds } },
  ),
  share: (id) => authRequest(`/fit-check/${encodeURIComponent(id)}/share`, { method: "POST" }),
  revokeShare: (id) => authRequest(`/fit-check/${encodeURIComponent(id)}/share`, { method: "DELETE" }),
  shared: (token) => apiRequest(`/fit-check/shared/${encodeURIComponent(token)}`),
};
