import { API_BASE_URL, ApiError, apiBlob } from "../../api.js";
import { authRequest, getToken, logout } from "../../common/session.js";

// Thin wrappers around the Referral Request Builder API (/api/referrals).
export const referralApi = {
  companies: () => authRequest("/referrals/companies"),
  referrers: (companyId) => authRequest(`/referrals/companies/${companyId}/referrers`),
  resumes: () => authRequest("/referrals/resumes"),
  list: (status) => authRequest(`/referrals${status ? `?status=${status}` : ""}`),
  get: (id) => authRequest(`/referrals/${id}`),
  create: (body) => authRequest("/referrals", { method: "POST", body }),
  update: (id, body) => authRequest(`/referrals/${id}`, { method: "PUT", body }),
  remove: (id) => authRequest(`/referrals/${id}`, { method: "DELETE" }),
  send: (id) => authRequest(`/referrals/${id}/send`, { method: "POST" }),
  copy: (id) => authRequest(`/referrals/${id}/copy`, { method: "POST" }),
  // After a decline or expiry: same request, another referrer at the same company.
  resendOptions: (id) => authRequest(`/referrals/${id}/resend-options`),
  resend: (id, referrer) => authRequest(`/referrals/${id}/resend`, { method: "POST", body: { referrer } }),
  // Module 3: the seeker's result after being referred, and the Application Tracker.
  setResult: (id, result) => authRequest(`/referrals/${id}/result`, { method: "POST", body: { result } }),
  tracker: () => authRequest("/referrals/tracker"),

  // Referrer Inbox (verified referrers)
  inbox: (status = "sent", q = "") =>
    authRequest(`/referrals/inbox?status=${status}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`),
  inboxGet: (id) => authRequest(`/referrals/inbox/${id}`),
  settings: () => authRequest("/referrals/inbox/settings"),
  saveSettings: (monthlyLimit) => authRequest("/referrals/inbox/settings", { method: "PUT", body: { monthlyLimit } }),
  accept: (id, message) => authRequest(`/referrals/inbox/${id}/accept`, { method: "POST", body: { message } }),
  decline: (id, reason, message) => authRequest(`/referrals/inbox/${id}/decline`, { method: "POST", body: { reason, message } }),
  // Module 3: what happened after accepting, and the referrer's own numbers.
  decide: (id, body) => authRequest(`/referrals/inbox/${id}/decision`, { method: "POST", body }),
  stats: () => authRequest("/referrals/inbox/stats"),

  // The PDF is sent as the request body itself (not JSON).
  async uploadResume(file) {
    const response = await fetch(`${API_BASE_URL}/referrals/resumes`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/pdf",
        "X-File-Name": encodeURIComponent(file.name),
        Authorization: `Bearer ${getToken()}`,
      },
      body: file,
    });
    const result = await response.json().catch(() => null);
    if (response.status === 401) logout();
    if (!response.ok) throw new ApiError(result?.message || "The resume could not be uploaded.", response.status);
    return result;
  },

  // Opens a resume. Cloudinary files have their own link; database files are fetched with the token.
  // `path` is the API path of the file (the seeker's own, or the one attached to a request in the inbox).
  async openResume(resume, path = `/referrals/resumes/${resume._id}/file`) {
    if (resume.url) {
      window.open(resume.url, "_blank", "noopener");
      return;
    }
    const tab = window.open("", "_blank");
    try {
      const blob = await apiBlob(path, { token: getToken() });
      const link = URL.createObjectURL(blob);
      if (tab) tab.location.href = link;
      else window.location.href = link;
      setTimeout(() => URL.revokeObjectURL(link), 60_000);
    } catch (error) {
      tab?.close();
      throw error;
    }
  },
};
