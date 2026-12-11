const test = require("node:test");
const assert = require("node:assert/strict");
const {
  analyzeResumeFit,
  assertGeminiConfigured,
  GeminiFitCheckError,
} = require("../src/features/fit-check/services/geminiFitCheck.service");
const { cleanResumeForAnalysis } = require("../src/features/fit-check/validation");

const validAnalysis = {
  scores: { skills: 35, experience: 25, projects: 15, education: 8 },
  strengths: [{ text: "Node.js", evidence: "Built an API using Node.js." }],
  skillGaps: [{ skill: "Kubernetes", reason: "Not mentioned in the resume." }],
  weaknesses: [{ area: "Cloud deployment", evidence: "No deployment work is listed." }],
  missingKeywords: ["Kubernetes"],
};

async function withGeminiConfig(callback) {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFetch = global.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "test-model";
  try {
    return await callback();
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
  }
}

test("sends a structured Gemini request and calculates the final score", async () => {
  await withGeminiConfig(async () => {
    global.fetch = async (url, options) => {
      assert.match(url.toString(), /generativelanguage\.googleapis\.com/);
      assert.equal(url.searchParams.get("key"), "test-key");
      const request = JSON.parse(options.body);
      assert.equal(request.generationConfig.responseMimeType, "application/json");
      assert.equal(request.contents[0].parts[0].text.includes("private@example.com"), false);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify(validAnalysis) }] } }],
        }),
      };
    };
    const result = await analyzeResumeFit({
      resume: cleanResumeForAnalysis({
        personalInfo: { email: "private@example.com" },
        summary: "Backend developer",
      }),
      jobDescription: "Build backend APIs",
    });
    assert.equal(result.scores.total, 83);
  });
});

test("maps Gemini rate limits and invalid structured responses to explicit errors", async () => {
  await withGeminiConfig(async () => {
    global.fetch = async () => ({ ok: false, status: 429 });
    await assert.rejects(
      analyzeResumeFit({ resume: {}, jobDescription: "Build backend APIs" }),
      (error) => error instanceof GeminiFitCheckError && error.status === 429,
    );

    global.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: '{"scores":{}}' }] } }] }),
    });
    await assert.rejects(
      analyzeResumeFit({ resume: {}, jobDescription: "Build backend APIs" }),
      (error) => error instanceof GeminiFitCheckError && error.status === 502,
    );

    global.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: {} } }] }),
    });
    await assert.rejects(
      analyzeResumeFit({ resume: {}, jobDescription: "Build backend APIs" }),
      (error) => error instanceof GeminiFitCheckError && error.status === 502,
    );
  });
});

test("maps timeouts while reading Gemini response bodies", async () => {
  await withGeminiConfig(async () => {
    global.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      },
    });
    await assert.rejects(
      analyzeResumeFit({ resume: {}, jobDescription: "Build backend APIs" }),
      (error) => error instanceof GeminiFitCheckError && error.status === 504,
    );
  });
});

test("reports missing Gemini configuration explicitly", () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  try {
    assert.throws(assertGeminiConfigured, (error) => error.status === 503);
  } finally {
    if (originalKey !== undefined) process.env.GEMINI_API_KEY = originalKey;
    if (originalModel !== undefined) process.env.GEMINI_MODEL = originalModel;
  }
});
