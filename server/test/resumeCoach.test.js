const test = require("node:test");
const assert = require("node:assert/strict");
const {
  applyAcceptedSuggestions,
  cleanResumeForCoach,
  isResumeSnapshotCurrent,
  listCoachTargets,
  targetKey,
  validateAcceptedSuggestionIds,
  validateGeminiCoachResponse,
} = require("../src/features/fit-check/resumeCoach.validation");
const {
  cleanResumeForAnalysis,
  resumeContentHash,
  resumeSnapshotHash,
} = require("../src/features/fit-check/validation");
const {
  GeminiResumeCoachError,
  suggestResumeImprovements,
} = require("../src/features/fit-check/services/geminiResumeCoach.service");
const FitCheckReport = require("../src/features/fit-check/models/FitCheckReport");
const Resume = require("../src/models/Resume");
const fitCheckController = require("../src/features/fit-check/fitCheck.controller");

const resume = {
  _id: "507f1f77bcf86cd799439011",
  title: "Backend developer",
  personalInfo: { fullName: "Example Candidate", email: "candidate@example.com" },
  summary: "Backend developer building Node.js APIs",
  workExperience: [{
    company: "Example Co",
    jobTitle: "Developer",
    responsibilities: "Built Node.js APIs using Express",
    description: "",
  }],
  projects: [],
  education: [],
  achievements: [],
  skills: { languages: ["JavaScript"], frameworks: ["Express"], tools: [] },
};

const validSuggestion = {
  target: "summary",
  originalText: resume.summary,
  suggestedText: "Backend developer building Node.js APIs with Express",
  reason: "Highlights an existing framework relevant to the role.",
  sourceEvidence: "building Node.js APIs",
};

function reportFor(source = resume) {
  return {
    resumeContentHash: resumeContentHash(cleanResumeForAnalysis(source)),
    resumeSnapshotHash: resumeSnapshotHash(source),
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
  };
}

function responseStub() {
  return {
    statusCode: null,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    set() {
      return this;
    },
  };
}

test("reopens stored Coach suggestions when the saved version was deleted", async () => {
  const ownerId = "507f1f77bcf86cd799439012";
  const savedVersionId = "507f1f77bcf86cd799439013";
  const sourceResume = { ...resume, owner: ownerId };
  const report = {
    ...reportFor(sourceResume),
    _id: "507f1f77bcf86cd799439014",
    owner: ownerId,
    resume: resume._id,
    status: "completed",
    coachSave: {
      status: "saved",
      resumeId: savedVersionId,
      requestHash: "a".repeat(64),
    },
    coachSuggestions: [{
      id: "91dc82d2-8ab3-4ad0-9e45-840cc8ab268b",
      target: { section: "summary", index: null, field: "summary" },
      originalText: resume.summary,
      suggestedText: validSuggestion.suggestedText,
      reason: validSuggestion.reason,
      sourceEvidence: validSuggestion.sourceEvidence,
    }],
  };
  const originalReportFindOne = FitCheckReport.findOne;
  const originalReportUpdateOne = FitCheckReport.updateOne;
  const originalResumeFindOne = Resume.findOne;
  const updateQueries = [];
  const resumeQueries = [];
  FitCheckReport.findOne = async () => report;
  FitCheckReport.updateOne = async (query, update) => {
    updateQueries.push({ query, update });
    return { modifiedCount: 1 };
  };
  Resume.findOne = (query) => {
    resumeQueries.push(query);
    const result = resumeQueries.length === 1 ? null : sourceResume;
    return {
      select() {
        return this;
      },
      lean: async () => result,
    };
  };

  try {
    const response = responseStub();
    await fitCheckController.generateResumeCoach({
      params: { id: report._id },
      user: { _id: ownerId },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.suggestions.length, 1);
    assert.equal(response.body.suggestions[0].suggestedText, validSuggestion.suggestedText);
    assert.equal(response.body.resume.summary, resume.summary);
    assert.equal(resumeQueries[0]._id, savedVersionId);
    assert.equal(resumeQueries[1]._id, resume._id);
    assert.equal(resumeQueries[1].owner, ownerId);
    assert.equal(updateQueries.length, 1);
    assert.equal(updateQueries[0].query["coachSave.status"], "saved");
    assert.deepEqual(updateQueries[0].update, { $unset: { coachSave: "" } });
  } finally {
    FitCheckReport.findOne = originalReportFindOne;
    FitCheckReport.updateOne = originalReportUpdateOne;
    Resume.findOne = originalResumeFindOne;
  }
});

test("validates bounded suggestions against server-resolved targets and evidence", () => {
  const result = validateGeminiCoachResponse(
    { suggestions: [validSuggestion] },
    resume,
  );
  assert.equal(result.error, undefined);
  assert.deepEqual(result.value[0].target, {
    section: "summary",
    index: null,
    field: "summary",
  });
  assert.equal(result.value[0].originalText, resume.summary);
  const approximateOriginalEcho = validateGeminiCoachResponse({
    suggestions: [{
      ...validSuggestion,
      originalText: "The model's echoed original text can differ.",
      sourceEvidence: "building   Node.js APIs",
    }],
  }, resume);
  assert.equal(approximateOriginalEcho.error, undefined);
  assert.equal(approximateOriginalEcho.value[0].originalText, resume.summary);

  const nestedResult = validateGeminiCoachResponse({
    suggestions: [{
      target: "workExperience.0.responsibilities",
      originalText: resume.workExperience[0].responsibilities,
      suggestedText: "Built Node.js APIs with Express",
      reason: "Uses the same experience in concise language.",
      sourceEvidence: "Node.js APIs using Express",
    }],
  }, resume);
  assert.equal(nestedResult.error, undefined);
  assert.deepEqual(nestedResult.value[0].target, {
    section: "workExperience",
    index: 0,
    field: "responsibilities",
  });

  const unsupportedRewrite = validateGeminiCoachResponse({
    suggestions: [{
      ...validSuggestion,
      suggestedText: `${validSuggestion.suggestedText} with Kubernetes`,
    }],
  }, resume);
  assert.deepEqual(unsupportedRewrite.diagnostics.rejectionCodes, ["UNSUPPORTED_TERMS"]);
  const mismatchedEcho = validateGeminiCoachResponse({
    suggestions: [{ ...validSuggestion, originalText: "Outdated summary" }],
  }, resume);
  assert.equal(mismatchedEcho.error, undefined);
  assert.equal(mismatchedEcho.value[0].originalText, resume.summary);
  const unsupportedEvidence = validateGeminiCoachResponse({
    suggestions: [{ ...validSuggestion, sourceEvidence: "unsupported evidence" }],
  }, resume);
  assert.deepEqual(unsupportedEvidence.diagnostics.rejectionCodes, ["INVALID_EVIDENCE"]);
});

test("provides a meaningful rewrite for a weak resume sentence", () => {
  const weakResume = {
    ...resume,
    summary: "Made a website using React.",
  };
  const result = validateGeminiCoachResponse({
    suggestions: [{
      target: "summary",
      originalText: weakResume.summary,
      suggestedText: "Developed a web application using React.js.",
      reason: "Uses clearer professional wording while preserving the original project and technology.",
      sourceEvidence: weakResume.summary,
    }],
  }, weakResume, "Build modern web applications with React.js.");

  assert.equal(result.error, undefined);
  assert.equal(result.value.length, 1);
  assert.equal(result.value[0].suggestedText, "Developed a web application using React.js.");
  assert.deepEqual(result.diagnostics, {
    generated: 1,
    accepted: 1,
    rejected: 0,
    rejectionCodes: [],
  });
});

test("keeps work-experience targets after Fit Check resume sanitization", () => {
  const coachResume = cleanResumeForCoach({
    summary: "",
    workExperience: [{
      jobTitle: "Web developer",
      company: "Example Co",
      responsibilities: "Made a website using React.",
    }],
    skills: { languages: [], frameworks: ["React"], tools: [] },
  });
  assert.equal(coachResume.experience, undefined);
  assert.equal(coachResume.workExperience.length, 1);

  const result = validateGeminiCoachResponse({
    suggestions: [{
      target: "workExperience.0.responsibilities",
      originalText: "Made a website using React.",
      suggestedText: "Developed a web application using React.js.",
      reason: "Improves professional wording without changing the existing project or technology.",
      sourceEvidence: "Made a website using React.",
    }],
  }, coachResume, "Build modern web applications with React.js.");

  assert.equal(result.value.length, 1);
  assert.equal(result.value[0].target.section, "workExperience");
  assert.equal(result.diagnostics.accepted, 1);
});

test("allows job terminology with source evidence but rejects unsupported terms and metrics", () => {
  const groundedRewrite = validateGeminiCoachResponse({
    suggestions: [{
      ...validSuggestion,
      suggestedText: "Backend developer building Node.js APIs for backend services",
    }],
  }, resume, "Build reliable backend services.");
  assert.equal(groundedRewrite.error, undefined);

  const unsupportedTerm = validateGeminiCoachResponse({
    suggestions: [{
      ...validSuggestion,
      suggestedText: "Backend developer building Node.js APIs with Kubernetes",
    }],
  }, resume, "Build reliable backend services.");
  assert.deepEqual(unsupportedTerm.diagnostics.rejectionCodes, ["UNSUPPORTED_TERMS"]);

  const inventedMetric = validateGeminiCoachResponse({
    suggestions: [{
      ...validSuggestion,
      suggestedText: "Backend developer building Node.js APIs with 5 years of experience",
    }],
  }, resume, "Seeking 5 years of backend experience.");
  assert.deepEqual(inventedMetric.diagnostics.rejectionCodes, ["UNSUPPORTED_NUMBER"]);

  const inventedSpelledMetric = validateGeminiCoachResponse({
    suggestions: [{
      ...validSuggestion,
      suggestedText: "Backend developer building Node.js APIs with five years of experience",
    }],
  }, resume, "Seeking five years of backend experience.");
  assert.deepEqual(inventedSpelledMetric.diagnostics.rejectionCodes, ["UNSUPPORTED_NUMBER"]);
});

test("rejects more than ten suggestions and unsupported targets", () => {
  const tooMany = validateGeminiCoachResponse(
    { suggestions: Array.from({ length: 11 }, () => validSuggestion) },
    resume,
  );
  assert.equal(tooMany.code, "MAX_SUGGESTIONS_EXCEEDED");
  assert.equal(tooMany.diagnostics.generated, 11);

  const unsupportedTarget = validateGeminiCoachResponse({
    suggestions: [{
      ...validSuggestion,
      target: "personalInfo.email",
    }],
  }, resume);
  assert.deepEqual(unsupportedTarget.diagnostics.rejectionCodes, ["INVALID_TARGET"]);
});

test("keeps safe suggestions while reporting rejected entries and real empty results", () => {
  const rejectedSuggestion = {
    ...validSuggestion,
    target: "workExperience.50.responsibilities",
  };
  const partial = validateGeminiCoachResponse({
    suggestions: [validSuggestion, rejectedSuggestion],
  }, resume, "Build backend APIs.");
  assert.equal(partial.value.length, 1);
  assert.deepEqual(partial.diagnostics, {
    generated: 2,
    accepted: 1,
    rejected: 1,
    rejectionCodes: ["INVALID_TARGET"],
  });

  const empty = validateGeminiCoachResponse({ suggestions: [] }, resume, "");
  assert.equal(empty.error, undefined);
  assert.deepEqual(empty.diagnostics, {
    generated: 0,
    accepted: 0,
    rejected: 0,
    rejectionCodes: [],
  });
});

test("applies only the accepted edit and preserves every other resume field", async () => {
  const original = JSON.stringify(resume);
  const accepted = {
    id: "91dc82d2-8ab3-4ad0-9e45-840cc8ab268b",
    target: { section: "summary", index: null, field: "summary" },
    originalText: resume.summary,
    suggestedText: validSuggestion.suggestedText,
  };
  const result = applyAcceptedSuggestions(resume, [accepted]);
  assert.equal(result.error, undefined);
  assert.equal(result.value.summary, accepted.suggestedText);
  assert.deepEqual(result.value.workExperience, resume.workExperience);
  assert.deepEqual(result.value.skills, resume.skills);
  assert.deepEqual(result.value.personalInfo, resume.personalInfo);
  assert.equal(resume.summary, "Backend developer building Node.js APIs");
  assert.equal(JSON.stringify(resume), original);
  const { _id, ...versionContent } = result.value;
  const version = new Resume({
    ...versionContent,
    title: "Backend developer - AI Coach",
    owner: "507f1f77bcf86cd799439012",
  });
  assert.notEqual(version._id.toString(), resume._id);
  await version.validate();
  assert.match(
    applyAcceptedSuggestions(resume, [{
      ...accepted,
      originalText: "Changed after analysis",
    }]).error,
    /resume has changed/,
  );
});

test("applies a persisted Mongoose suggestion subdocument", () => {
  const report = new FitCheckReport({
    owner: "507f1f77bcf86cd799439012",
    resume: resume._id,
    resumeTitle: resume.title,
    resumeContentHash: "a".repeat(64),
    resumeSnapshotHash: "b".repeat(64),
    jobDescriptionHash: "c".repeat(64),
    jobDescription: "Build backend APIs.",
    coachSuggestions: [{
      id: "91dc82d2-8ab3-4ad0-9e45-840cc8ab268b",
      target: { section: "summary", index: null, field: "summary" },
      originalText: resume.summary,
      suggestedText: validSuggestion.suggestedText,
      reason: validSuggestion.reason,
      sourceEvidence: validSuggestion.sourceEvidence,
    }],
  });
  const result = applyAcceptedSuggestions(resume, [report.coachSuggestions[0]]);
  assert.equal(result.error, undefined);
  assert.equal(result.value.summary, validSuggestion.suggestedText);
});

test("validates accepted suggestion IDs and rejects empty, duplicate, or unknown selections", () => {
  const suggestions = [{ id: "91dc82d2-8ab3-4ad0-9e45-840cc8ab268b" }];
  assert.deepEqual(
    validateAcceptedSuggestionIds(
      { acceptedSuggestionIds: [suggestions[0].id] },
      suggestions,
    ).value,
    [suggestions[0].id],
  );
  assert.ok(validateAcceptedSuggestionIds({ acceptedSuggestionIds: [] }, suggestions).error);
  assert.ok(validateAcceptedSuggestionIds({
    acceptedSuggestionIds: [suggestions[0].id, suggestions[0].id],
  }, suggestions).error);
  assert.ok(validateAcceptedSuggestionIds({
    acceptedSuggestionIds: ["91dc82d2-8ab3-4ad0-9e45-840cc8ab268c"],
  }, suggestions).error);
});

test("detects source edits including changes outside the analyzed fields", () => {
  const originalReport = reportFor();
  assert.equal(isResumeSnapshotCurrent(resume, originalReport), true);

  const modifiedResume = {
    ...resume,
    personalInfo: { ...resume.personalInfo, email: "changed@example.com" },
  };
  assert.equal(isResumeSnapshotCurrent(modifiedResume, originalReport), false);

  const legacyReport = {
    resumeContentHash: originalReport.resumeContentHash,
    createdAt: originalReport.createdAt,
  };
  assert.equal(isResumeSnapshotCurrent({
    ...resume,
    updatedAt: new Date("2026-12-02T10:00:00.000Z"),
  }, legacyReport), false);
});

test("sends a structured Gemini request and validates its response", async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFetch = global.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "test-model";
  global.fetch = async (url, options) => {
    assert.equal(url.searchParams.get("key"), "test-key");
    const request = JSON.parse(options.body);
    assert.equal(request.generationConfig.responseMimeType, "application/json");
    assert.equal(request.generationConfig.responseSchema.properties.suggestions.type, "ARRAY");
    assert.match(request.systemInstruction.parts[0].text, /never invent/i);
    assert.match(request.systemInstruction.parts[0].text, /Developed a web application/);
    assert.equal(
      request.contents[0].parts[0].text.includes("candidate@example.com"),
      false,
    );
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          suggestions: [validSuggestion],
        }) }] } }],
      }),
    };
  };

  try {
    const result = await suggestResumeImprovements({
      resume: cleanResumeForCoach(resume),
      jobDescription: "Build and maintain backend services using Express.",
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].suggestedText, validSuggestion.suggestedText);
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
  }
});

test("sends every eligible section and returns multiple valid suggestions", async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFetch = global.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "test-model";

  const weakText = "Made a website using React.";
  const coachResume = cleanResumeForCoach({
    summary: weakText,
    workExperience: [
      { responsibilities: weakText, description: "" },
      { responsibilities: weakText, description: "" },
    ],
    projects: [{ description: weakText }],
    education: [{ description: weakText }],
    achievements: [{ description: weakText }],
    skills: { languages: [], frameworks: ["React"], tools: [] },
  });
  const targets = listCoachTargets(coachResume);
  const targetKeys = targets.map(({ target }) => targetKey(target));

  global.fetch = async (url, options) => {
    const request = JSON.parse(options.body);
    const sentContent = JSON.parse(request.contents[0].parts[0].text);
    assert.deepEqual(sentContent.resume.coachableTargets, targetKeys);
    assert.equal(request.generationConfig.responseSchema.properties.suggestions.type, "ARRAY");
    assert.equal(
      request.generationConfig.responseSchema.properties.suggestions.items.type,
      "OBJECT",
    );
    assert.match(request.systemInstruction.parts[0].text, /Do not stop after the first target/);

    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          suggestions: targets.map(({ target, originalText }) => ({
            target: targetKey(target),
            originalText,
            suggestedText: "Developed a web application using React.js.",
            reason: "Improves wording while retaining the existing project and technology.",
            sourceEvidence: originalText,
          })),
        }) }] } }],
      }),
    };
  };

  try {
    const result = await suggestResumeImprovements({
      resume: coachResume,
      jobDescription: "Build modern web applications using React.js.",
    });
    assert.equal(targets.length, 6);
    assert.equal(result.length, 6);
    assert.deepEqual(
      result.map(({ target }) => targetKey(target)).sort(),
      targetKeys.slice().sort(),
    );
    assert.equal(
      new Set(result.map(({ target }) => targetKey(target))).size,
      6,
    );
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
  }
});

test("reports generated, accepted and rejected counts without exposing private data", async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalNodeEnv = process.env.NODE_ENV;
  const originalFetch = global.fetch;
  const originalInfo = console.info;
  const warnings = [];
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "test-model";
  process.env.NODE_ENV = "development";
  console.info = (...args) => warnings.push(args);
  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: JSON.stringify({
        suggestions: [
          validSuggestion,
          { ...validSuggestion, target: "bad" },
        ],
      }) }] } }],
    }),
  });
  try {
    const result = await suggestResumeImprovements({
      resume: cleanResumeForCoach(resume),
      jobDescription: "Build backend APIs.",
    });
    assert.equal(result.length, 1);
    assert.equal(warnings.length, 1);
    assert.deepEqual(warnings[0][1], {
      eligibleTargets: 2,
      eligibleTargetsBySection: { summary: 1, workExperience: 1 },
      generated: 2,
      accepted: 1,
      rejected: 1,
      rejectionCodes: ["INVALID_TARGET"],
    });
    global.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"suggestions":[]}' }] } }],
      }),
    });
    assert.deepEqual(await suggestResumeImprovements({
      resume: cleanResumeForCoach(resume),
      jobDescription: "Build backend APIs.",
    }), []);
    assert.deepEqual(warnings[1][1], {
      eligibleTargets: 2,
      eligibleTargetsBySection: { summary: 1, workExperience: 1 },
      generated: 0,
      accepted: 0,
      rejected: 0,
      rejectionCodes: [],
    });
    assert.equal(JSON.stringify(warnings).includes("candidate@example.com"), false);
    assert.equal(JSON.stringify(warnings).includes("test-key"), false);
  } finally {
    global.fetch = originalFetch;
    console.info = originalInfo;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
});

test("maps Gemini rate limits and connection timeouts to actionable errors", async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFetch = global.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "test-model";
  try {
    global.fetch = async () => ({ ok: false, status: 429 });
    await assert.rejects(
      suggestResumeImprovements({
        resume: cleanResumeForCoach(resume),
        jobDescription: "Build backend APIs.",
      }),
      (error) => error instanceof GeminiResumeCoachError && error.status === 429,
    );

    global.fetch = async () => {
      const error = new Error("aborted");
      error.name = "AbortError";
      throw error;
    };
    await assert.rejects(
      suggestResumeImprovements({
        resume: cleanResumeForCoach(resume),
        jobDescription: "Build backend APIs.",
      }),
      (error) => error instanceof GeminiResumeCoachError && error.status === 504,
    );
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
  }
});
