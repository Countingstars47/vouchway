import { authRequest } from "../../common/session.js";

// Thin wrappers around the Online Code Runner API (/api/code-runner).
export const runnerApi = {
  meta: () => authRequest("/code-runner/meta"),
  stats: (problemId) => authRequest(`/code-runner/problems/${problemId}/stats`),
  run: (problemId, body) => authRequest(`/code-runner/problems/${problemId}/run`, { method: "POST", body }),
  submit: (problemId, body) => authRequest(`/code-runner/problems/${problemId}/submit`, { method: "POST", body }),
  authorTest: (problemId, body) => authRequest(`/code-runner/problems/${problemId}/author-test`, { method: "POST", body }),
  submissions: ({ problem, page } = {}) => {
    const query = new URLSearchParams(Object.entries({ problem, page }).filter(([, value]) => value)).toString();
    return authRequest(`/code-runner/submissions${query ? `?${query}` : ""}`);
  },
  submission: (id) => authRequest(`/code-runner/submissions/${id}`),
};
