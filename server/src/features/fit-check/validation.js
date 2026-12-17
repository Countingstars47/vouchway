const crypto = require("node:crypto");
const { CATEGORY_MAXIMUMS, MAX_ANALYSIS_TEXT_LENGTH, MAX_JOB_DESCRIPTION_LENGTH } = require("./constants");

const OBJECT_ID = /^[\da-f]{24}$/i;
const ANALYSIS_CATEGORIES = ["skills", "experience", "projects", "education"];
const ANALYSIS_FIELDS = ["scores", "strengths", "skillGaps", "weaknesses", "missingKeywords"];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalid(message) {
  return { error: message };
}

function normalizeText(value) {
  return value.replace(/\r\n?/g, "\n").trim();
}

function validateCreateInput(body) {
  if (!isPlainObject(body)) return invalid("Request body must be a JSON object.");
  const unsupportedField = Object.keys(body).find(
    (field) => !["resumeId", "jobDescription"].includes(field),
  );
  if (unsupportedField) return invalid("Request contains an unsupported field.");
  if (typeof body.resumeId !== "string" || !OBJECT_ID.test(body.resumeId)) {
    return invalid("Choose a valid saved resume.");
  }
  if (typeof body.jobDescription !== "string") {
    return invalid("Job description must be text.");
  }
  const jobDescription = normalizeText(body.jobDescription);
  if (jobDescription.length < 20) {
    return invalid("Job description must be at least 20 characters.");
  }
  if (jobDescription.length > MAX_JOB_DESCRIPTION_LENGTH) {
    return invalid(`Job description must be ${MAX_JOB_DESCRIPTION_LENGTH} characters or fewer.`);
  }
  return { value: { resumeId: body.resumeId, jobDescription } };
}

function cleanResumeForAnalysis(resume) {
  return {
    summary: resume.summary || "",
    skills: {
      languages: resume.skills?.languages || [],
      frameworks: resume.skills?.frameworks || [],
      tools: resume.skills?.tools || [],
    },
    experience: (resume.workExperience || []).map((entry) => ({
      jobTitle: entry.jobTitle || "",
      company: entry.company || "",
      responsibilities: entry.responsibilities || "",
      description: entry.description || "",
      employmentType: entry.employmentType || "",
      startDate: entry.startDate || null,
      endDate: entry.endDate || null,
      currentlyWorking: Boolean(entry.currentlyWorking),
    })),
    projects: (resume.projects || []).map((entry) => ({
      name: entry.name || "",
      description: entry.description || "",
      technologies: entry.technologies || [],
    })),
    education: (resume.education || []).map((entry) => ({
      institution: entry.institution || "",
      degree: entry.degree || "",
      fieldOfStudy: entry.fieldOfStudy || "",
      description: entry.description || "",
      startDate: entry.startDate || null,
      endDate: entry.endDate || null,
      currentlyStudying: Boolean(entry.currentlyStudying),
    })),
    achievements: (resume.achievements || []).map((entry) => ({
      title: entry.title || "",
      issuer: entry.issuer || "",
      description: entry.description || "",
    })),
  };
}

function stableValue(value) {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(stableValue);
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, stableValue(value[key])]),
    );
  }
  return value;
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function resumeContentHash(resumeContent) {
  return sha256(JSON.stringify(stableValue(resumeContent)));
}

function resumeSnapshotHash(resume) {
  const {
    _id,
    owner,
    __v,
    createdAt,
    updatedAt,
    ...content
  } = resume;
  return sha256(JSON.stringify(stableValue(content)));
}

function jobDescriptionHash(jobDescription) {
  return sha256(jobDescription);
}

function readText(value, label) {
  if (typeof value !== "string") return invalid(`${label} must be text.`);
  const text = value.trim();
  if (!text || text.length > MAX_ANALYSIS_TEXT_LENGTH) {
    return invalid(`${label} must be between 1 and ${MAX_ANALYSIS_TEXT_LENGTH} characters.`);
  }
  return { value: text };
}

function readTextEntries(value, label, maximum) {
  if (!Array.isArray(value) || value.length > maximum) {
    return invalid(`${label} must be an array with no more than ${maximum} entries.`);
  }
  const entries = [];
  for (const [index, raw] of value.entries()) {
    const result = readText(raw, `${label} ${index + 1}`);
    if (result.error) return result;
    entries.push(result.value);
  }
  return { value: entries };
}

function readEvidenceEntries(value, label, textKey, evidenceKey, maximum) {
  if (!Array.isArray(value) || value.length > maximum) {
    return invalid(`${label} must be an array with no more than ${maximum} entries.`);
  }
  const entries = [];
  for (const [index, raw] of value.entries()) {
    if (!isPlainObject(raw)) return invalid(`${label} ${index + 1} is invalid.`);
    const allowed = new Set([textKey, evidenceKey]);
    if (Object.keys(raw).some((field) => !allowed.has(field))) {
      return invalid(`${label} ${index + 1} contains an unsupported field.`);
    }
    const text = readText(raw[textKey], `${label} ${index + 1}`);
    if (text.error) return text;
    const evidence = readText(raw[evidenceKey], `${label} ${index + 1} evidence`);
    if (evidence.error) return evidence;
    entries.push({ [textKey]: text.value, [evidenceKey]: evidence.value });
  }
  return { value: entries };
}

function validateGeminiAnalysis(raw) {
  if (!isPlainObject(raw) || Object.keys(raw).some((field) => !ANALYSIS_FIELDS.includes(field))) {
    return invalid("AI response has an invalid structure.");
  }
  if (Object.keys(raw).length !== ANALYSIS_FIELDS.length || !isPlainObject(raw.scores)) {
    return invalid("AI response is missing required analysis fields.");
  }
  if (
    Object.keys(raw.scores).length !== ANALYSIS_CATEGORIES.length ||
    Object.keys(raw.scores).some((category) => !ANALYSIS_CATEGORIES.includes(category))
  ) {
    return invalid("AI response has an invalid score breakdown.");
  }
  const scores = {};
  for (const category of ANALYSIS_CATEGORIES) {
    const score = raw.scores[category];
    if (!Number.isInteger(score) || score < 0 || score > CATEGORY_MAXIMUMS[category]) {
      return invalid(`AI response has an invalid ${category} score.`);
    }
    scores[category] = score;
  }

  const strengths = readEvidenceEntries(raw.strengths, "Strengths", "text", "evidence", 3);
  if (strengths.error) return strengths;
  const skillGaps = readEvidenceEntries(raw.skillGaps, "Skill gaps", "skill", "reason", 20);
  if (skillGaps.error) return skillGaps;
  const weaknesses = readEvidenceEntries(raw.weaknesses, "Weaknesses", "area", "evidence", 20);
  if (weaknesses.error) return weaknesses;
  const missingKeywords = readTextEntries(raw.missingKeywords, "Missing keywords", 30);
  if (missingKeywords.error) return missingKeywords;

  return {
    value: {
      scores: { ...scores, total: Object.values(scores).reduce((sum, score) => sum + score, 0) },
      strengths: strengths.value,
      skillGaps: skillGaps.value,
      weaknesses: weaknesses.value,
      missingKeywords: missingKeywords.value,
    },
  };
}

function dhakaDateKey(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

module.exports = {
  cleanResumeForAnalysis,
  dhakaDateKey,
  jobDescriptionHash,
  normalizeText,
  resumeContentHash,
  resumeSnapshotHash,
  validateCreateInput,
  validateGeminiAnalysis,
};
