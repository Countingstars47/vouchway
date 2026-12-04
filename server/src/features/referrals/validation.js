const { LIMITS } = require("./constants");

const OBJECT_ID = /^[\da-f]{24}$/i;
const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const normalize = (text) => text.replace(/\r\n?/g, "\n");

function countWords(text) {
  const trimmed = String(text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function isWebLink(value) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname.includes("."));
  } catch {
    return false;
  }
}

// Today's date in Bangladesh as YYYY-MM-DD.
function todayInDhaka(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
}

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const FIELDS = {
  company: { label: "Company", type: "id" },
  referrer: { label: "Referrer", type: "id" },
  resume: { label: "Resume", type: "id" },
  jobTitle: { label: "Job title", type: "text", max: LIMITS.jobTitleMax, singleLine: true },
  jobDescription: { label: "Job description", type: "text", max: LIMITS.jobDescriptionMax },
  jobLink: { label: "Job link", type: "url" },
  projectLink: { label: "Project link", type: "url" },
  earliestStartDate: { label: "Earliest start date", type: "date" },
  whyThisJob: { label: "“Why this job?”", type: "answer" },
  achievement: { label: "“One achievement that fits this job”", type: "answer" },
};

// Checks the fields that were sent. Empty values clear a field (drafts can be incomplete).
// Returns { value: changes } or { error }.
function validateFields(body) {
  if (!isPlainObject(body)) return { error: "Request body must be a JSON object." };

  const unknown = Object.keys(body).find((key) => !FIELDS[key]);
  if (unknown) return { error: `${unknown} cannot be set here.` };

  const changes = {};
  for (const [key, rule] of Object.entries(FIELDS)) {
    if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
    const raw = body[key];
    if (raw === null || raw === "") {
      changes[key] = undefined;
      continue;
    }

    if (rule.type === "id") {
      if (typeof raw !== "string" || !OBJECT_ID.test(raw)) return { error: `${rule.label} is invalid.` };
      changes[key] = raw;
    } else if (typeof raw !== "string") {
      return { error: `${rule.label} must be text.` };
    } else if (rule.type === "text") {
      const value = rule.singleLine ? raw.trim().replace(/\s+/g, " ") : normalize(raw).trim();
      if (value.length > rule.max) return { error: `${rule.label} must be ${rule.max} characters or fewer.` };
      changes[key] = value || undefined;
    } else if (rule.type === "url") {
      const value = raw.trim();
      if (value.length > LIMITS.urlMax || !isWebLink(value)) {
        return { error: `${rule.label} must be a full web address starting with https://` };
      }
      changes[key] = value;
    } else if (rule.type === "date") {
      if (!isRealDate(raw)) return { error: `${rule.label} must be a valid date.` };
      changes[key] = raw;
    } else if (rule.type === "answer") {
      const value = normalize(raw).trim();
      if (countWords(value) > LIMITS.answerWords) {
        return { error: `${rule.label} must be ${LIMITS.answerWords} words or fewer.` };
      }
      changes[key] = value || undefined;
    }
  }
  return { value: changes };
}

// What a request still needs before it can be sent, in plain words.
function missingForSend(request) {
  const missing = [];
  if (!request.company) missing.push("a company");
  if (!request.referrer) missing.push("a referrer");
  if (!request.jobTitle) missing.push("the job title");
  if (!request.jobDescription) missing.push("the job description");
  if (!request.resume) missing.push("a resume PDF");
  if (!request.projectLink) missing.push("a project link");
  if (!request.earliestStartDate) missing.push("your earliest start date");
  if (!request.whyThisJob) missing.push("an answer to “Why this job?”");
  if (!request.achievement) missing.push("an answer to “One achievement that fits this job”");
  return missing;
}

module.exports = { countWords, isWebLink, missingForSend, todayInDhaka, validateFields };
