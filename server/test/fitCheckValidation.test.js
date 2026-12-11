const test = require("node:test");
const assert = require("node:assert/strict");
const {
  cleanResumeForAnalysis,
  dhakaDateKey,
  jobDescriptionHash,
  resumeContentHash,
  validateCreateInput,
  validateGeminiAnalysis,
} = require("../src/features/fit-check/validation");

const validAnalysis = {
  scores: { skills: 35, experience: 25, projects: 15, education: 8 },
  strengths: [{ text: "Node.js", evidence: "Built an API using Node.js." }],
  skillGaps: [{ skill: "Kubernetes", reason: "Not mentioned in the resume." }],
  weaknesses: [{ area: "Cloud deployment", evidence: "No deployment work is listed." }],
  missingKeywords: ["Kubernetes"],
};

test("validates analysis input and normalizes line endings", () => {
  const result = validateCreateInput({
    resumeId: "507f1f77bcf86cd799439011",
    jobDescription: "  Build APIs\r\n using Node.js and MongoDB.  ",
  });
  assert.deepEqual(result, {
    value: {
      resumeId: "507f1f77bcf86cd799439011",
      jobDescription: "Build APIs\n using Node.js and MongoDB.",
    },
  });
});

test("rejects malformed or oversized analysis input", () => {
  assert.ok(validateCreateInput({ resumeId: "wrong", jobDescription: "a".repeat(20) }).error);
  assert.ok(validateCreateInput({
    resumeId: "507f1f77bcf86cd799439011",
    jobDescription: "short",
  }).error);
  assert.ok(validateCreateInput({
    resumeId: "507f1f77bcf86cd799439011",
    jobDescription: "a".repeat(20001),
  }).error);
});

test("calculates overall score from bounded category scores", () => {
  const result = validateGeminiAnalysis(validAnalysis);
  assert.equal(result.value.scores.total, 83);
  assert.equal(validateGeminiAnalysis({
    ...validAnalysis,
    scores: { ...validAnalysis.scores, skills: 41 },
  }).error, "AI response has an invalid skills score.");
  assert.ok(validateGeminiAnalysis({ ...validAnalysis, overallScore: 100 }).error);
});

test("rejects ungrounded or malformed evidence fields", () => {
  assert.ok(validateGeminiAnalysis({
    ...validAnalysis,
    strengths: [{ text: "Node.js", evidence: "" }],
  }).error);
  assert.ok(validateGeminiAnalysis({
    ...validAnalysis,
    missingKeywords: ["keyword", 42],
  }).error);
});

test("hashes only resume fields relevant to analysis", () => {
  const first = cleanResumeForAnalysis({
    personalInfo: { email: "private@example.com" },
    summary: "Backend developer",
    skills: { languages: ["JavaScript"] },
  });
  const second = cleanResumeForAnalysis({
    personalInfo: { email: "another@example.com" },
    summary: "Backend developer",
    skills: { languages: ["JavaScript"] },
  });
  assert.equal(resumeContentHash(first), resumeContentHash(second));
  assert.notEqual(jobDescriptionHash("Backend engineer"), jobDescriptionHash("Backend developer"));
  assert.equal(Object.hasOwn(first, "personalInfo"), false);
});

test("uses the Dhaka calendar date for daily quota keys", () => {
  assert.equal(dhakaDateKey(new Date("2026-12-10T18:30:00.000Z")), "2026-12-11");
});
