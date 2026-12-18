import { authRequest } from "../../common/session.js";

// Mock interviews (/api/mock-interviews) and coding progress (/api/progress), Member 5 Module 3.
// The live room itself talks over Socket.io (see useRoom.js).
export const mockApi = {
  list: () => authRequest("/mock-interviews"),
  get: (id) => authRequest(`/mock-interviews/${id}`),
  create: (body) => authRequest("/mock-interviews", { method: "POST", body }),
  accept: (id) => authRequest(`/mock-interviews/${id}/accept`, { method: "POST" }),
  decline: (id, message) => authRequest(`/mock-interviews/${id}/decline`, { method: "POST", body: { message } }),
  cancel: (id, message) => authRequest(`/mock-interviews/${id}/cancel`, { method: "POST", body: { message } }),
  scorecard: (id, body) => authRequest(`/mock-interviews/${id}/scorecard`, { method: "POST", body }),
  searchSeekers: (q) => authRequest(`/mock-interviews/seekers?q=${encodeURIComponent(q)}`),
  seeker: (id) => authRequest(`/mock-interviews/seekers/${id}`),
  problems: (search, seeker) => {
    const query = new URLSearchParams(Object.entries({ search, seeker }).filter(([, value]) => value)).toString();
    return authRequest(`/mock-interviews/problems${query ? `?${query}` : ""}`);
  },
  progress: () => authRequest("/progress"),
  leaderboard: () => authRequest("/progress/leaderboard"),
};
