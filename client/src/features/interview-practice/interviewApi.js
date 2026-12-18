import { authRequest } from "../../common/session.js";

export const interviewApi = {
  resumes: () => authRequest("/interview-practice/resumes"),
  history: () => authRequest("/interview-practice/sessions"),
  generate: (body) => authRequest("/interview-practice/sessions", {
    method: "POST",
    body,
  }),
  getSession: (id) => authRequest(
    `/interview-practice/sessions/${encodeURIComponent(id)}`,
  ),
  submit: (id, answers) => authRequest(
    `/interview-practice/sessions/${encodeURIComponent(id)}/submit`,
    { method: "POST", body: { answers } },
  ),
};
