const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validateAnswerSubmission,
  validateGeminiEvaluations,
  validateGeminiQuestions,
  validateGenerateInput,
} = require("../src/features/interview-practice/validation");
const InterviewSession = require("../src/features/interview-practice/models/InterviewSession");
const interviewController = require("../src/features/interview-practice/interview.controller");
const interviewRoutes = require("../src/features/interview-practice/interview.routes");
const apiRoutes = require("../src/routes/api.routes");
const Resume = require("../src/models/Resume");
const {
  cleanResumeForInterview,
  evaluateInterviewAnswers,
  generateInterviewQuestions,
  GeminiInterviewError,
} = require("../src/features/interview-practice/services/geminiInterview.service");

const questionSet = [
  ...Array.from({ length: 5 }, (_, index) => ({
    category: "technical",
    question: `Explain how you would design a reliable service component ${index + 1}.`,
  })),
  ...Array.from({ length: 3 }, (_, index) => ({
    category: "behavioral",
    question: `Describe how you handled a challenging team situation ${index + 1}.`,
  })),
];

const savedQuestions = questionSet.map((question, index) => ({
  ...question,
  id: `question-${index + 1}`,
}));

const resume = {
  title: "Frontend Engineer",
  personalInfo: { fullName: "Private Candidate", email: "private@example.com" },
  summary: "Frontend developer with React experience.",
  workExperience: [{
    company: "Example Co",
    jobTitle: "Frontend Developer",
    responsibilities: "Built React interfaces and collaborated with designers.",
  }],
  projects: [{ name: "Portfolio", description: "Created a project portfolio with React." }],
  education: [{ degree: "BS Computer Science", description: "Studied software engineering." }],
  skills: { languages: ["JavaScript"], frameworks: ["React"], tools: ["Git"] },
  achievements: [],
};

function providerResponse(data) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }],
    }),
  };
}

function withGeminiConfig() {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFetch = global.fetch;
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "test-model";
  return () => {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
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

test("validates interview setup, exact question mix, and unique questions", () => {
  assert.deepEqual(validateGenerateInput({
    resumeId: "507f1f77bcf86cd799439011",
    jobDescription: "Build reliable frontend applications with React.",
  }).value, {
    resumeId: "507f1f77bcf86cd799439011",
    jobDescription: "Build reliable frontend applications with React.",
    jobTitle: "",
  });
  assert.ok(validateGenerateInput({
    resumeId: "not-an-object-id",
    jobDescription: "This job description is long enough to be valid.",
  }).error);
  assert.ok(validateGenerateInput({
    resumeId: "507f1f77bcf86cd799439011",
    jobDescription: "too short",
  }).error);

  assert.equal(validateGeminiQuestions({ questions: questionSet }).value.length, 8);
  assert.deepEqual(
    validateGeminiQuestions({
      questions: questionSet.map((question, index) =>
        index === 7 ? { ...question, category: "technical" } : question,
      ),
    }).code,
    "INVALID_QUESTION_MIX",
  );
  assert.equal(
    validateGeminiQuestions({
      questions: [...questionSet.slice(0, 7), questionSet[0]],
    }).code,
    "DUPLICATE_QUESTION",
  );
});

test("validates all eight answers and rejects unknown question IDs or client scores", () => {
  const answers = savedQuestions.map(({ id }, index) => ({
    questionId: id,
    answer: index === 2 ? "" : `My answer for question ${index + 1}.`,
  }));
  const result = validateAnswerSubmission({ answers }, savedQuestions);
  assert.equal(result.error, undefined);
  assert.equal(result.value[2].answer, "");

  assert.ok(validateAnswerSubmission({
    answers: [...answers.slice(0, 7), { ...answers[7], questionId: "foreign-question" }],
  }, savedQuestions).error);
  assert.ok(validateAnswerSubmission({
    answers: answers.map((answer) => ({ ...answer, score: 10 })),
  }, savedQuestions).error);
  assert.ok(validateAnswerSubmission({
    answers: answers.slice(0, 7),
  }, savedQuestions).error);
});

test("validates evaluation scores and one result for every answered question", () => {
  const valid = {
    evaluations: savedQuestions.slice(0, 2).map(({ id }, index) => ({
      questionId: id,
      score: index === 0 ? 8 : 5,
      strengths: "The answer explains the relevant approach.",
      missing: "Add a specific example and clarify the trade-off.",
      sampleAnswer: "I would explain the approach and give a real example from my work.",
    })),
  };
  assert.equal(
    validateGeminiEvaluations(valid, ["question-1", "question-2"]).value.length,
    2,
  );
  assert.equal(
    validateGeminiEvaluations({
      evaluations: [{ ...valid.evaluations[0], score: 11 }, valid.evaluations[1]],
    }, ["question-1", "question-2"]).code,
    "INVALID_EVALUATION",
  );
  assert.equal(
    validateGeminiEvaluations({ evaluations: [valid.evaluations[0]] }, [
      "question-1",
      "question-2",
    ]).code,
    "INVALID_EVALUATION_COUNT",
  );
});

test("persists only the expected question mix in an interview session", async () => {
  const session = new InterviewSession({
    owner: "507f1f77bcf86cd799439011",
    resume: "507f1f77bcf86cd799439012",
    resumeTitle: "Frontend Engineer",
    jobDescription: "Build reliable frontend applications with React.",
    resumeContext: cleanResumeForInterview(resume),
    questions: savedQuestions,
  });
  await session.validate();
  session.questions = questionSet.slice(1);
  await assert.rejects(session.validate(), /five technical and three behavioral/);
});

test("scopes resume and report lookups to the authenticated owner and blocks duplicate submissions", async () => {
  const ownerId = "507f1f77bcf86cd799439011";
  const sessionId = "507f1f77bcf86cd799439012";
  const originalResumeFindOne = Resume.findOne;
  const originalSessionFindOne = InterviewSession.findOne;
  const seenQueries = [];
  try {
    Resume.findOne = (query) => {
      seenQueries.push(query);
      return { lean: async () => null };
    };
    let response = responseStub();
    await interviewController.generateSession({
      user: { _id: ownerId },
      body: {
        resumeId: "507f1f77bcf86cd799439013",
        jobDescription: "Build reliable frontend applications with React.",
      },
    }, response);
    assert.equal(response.statusCode, 404);
    assert.deepEqual(seenQueries[0], {
      _id: "507f1f77bcf86cd799439013",
      owner: ownerId,
    });

    InterviewSession.findOne = (query) => {
      seenQueries.push(query);
      return {
        lean: async () => null,
        select: async () => ({ status: "completed" }),
      };
    };
    response = responseStub();
    await interviewController.getSession({
      user: { _id: ownerId },
      params: { id: sessionId },
    }, response);
    assert.equal(response.statusCode, 404);
    assert.deepEqual(seenQueries[1], { _id: sessionId, owner: ownerId });

    response = responseStub();
    await interviewController.submitAnswers({
      user: { _id: ownerId },
      params: { id: sessionId },
    }, response);
    assert.equal(response.statusCode, 409);
    assert.deepEqual(seenQueries[2], { _id: sessionId, owner: ownerId });
  } finally {
    Resume.findOne = originalResumeFindOne;
    InterviewSession.findOne = originalSessionFindOne;
  }
});

test("mounts interview endpoints behind authentication and Job Seeker authorization", () => {
  const middleware = interviewRoutes.stack
    .filter((layer) => !layer.route)
    .map((layer) => layer.handle.name);
  assert.deepEqual(middleware, ["authenticateToken", "authorizeRole"]);
  assert.deepEqual(
    interviewRoutes.stack
      .filter((layer) => layer.route)
      .map((layer) =>
        `${Object.keys(layer.route.methods)[0].toUpperCase()} ${layer.route.path}`,
      ),
    [
      "GET /resumes",
      "GET /sessions",
      "POST /sessions",
      "GET /sessions/:id",
      "POST /sessions/:id/submit",
    ],
  );
  assert.ok(apiRoutes.stack.some((layer) => layer.handle === interviewRoutes));
});

test("sends a private resume context to Gemini and accepts eight generated questions", async () => {
  const restore = withGeminiConfig();
  let requestBody;
  global.fetch = async (url, options) => {
    assert.equal(url.searchParams.get("key"), "test-key");
    requestBody = JSON.parse(options.body);
    return providerResponse({ questions: questionSet });
  };
  try {
    const safeResume = cleanResumeForInterview(resume);
    assert.equal(safeResume.personalInfo, undefined);
    const result = await generateInterviewQuestions({
      resume,
      jobDescription: "Build React applications and collaborate with product teams.",
      jobTitle: "Frontend Engineer",
    });
    const sentContent = JSON.parse(requestBody.contents[0].parts[0].text);
    assert.equal(result.length, 8);
    assert.equal(result.filter(({ category }) => category === "technical").length, 5);
    assert.equal(result.filter(({ category }) => category === "behavioral").length, 3);
    assert.equal(sentContent.resume.personalInfo, undefined);
    assert.equal(requestBody.generationConfig.responseSchema.properties.questions.type, "ARRAY");
    assert.match(requestBody.systemInstruction.parts[0].text, /exactly 5 technical and exactly 3 behavioral/i);
  } finally {
    restore();
  }
});

test("evaluates only nonempty answers and validates every returned score", async () => {
  const restore = withGeminiConfig();
  let requestBody;
  global.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return providerResponse({
      evaluations: [{
        questionId: "question-1",
        score: 8,
        strengths: "The explanation is relevant and technically sound.",
        missing: "Add a concrete example.",
        sampleAnswer: "I would describe my approach and support it with a real example.",
      }],
    });
  };
  try {
    const result = await evaluateInterviewAnswers({
      resumeContext: cleanResumeForInterview(resume),
      jobDescription: "Build React applications and collaborate with product teams.",
      questions: savedQuestions.slice(0, 2),
      answers: [
        { questionId: "question-1", answer: "I used React to build a project." },
        { questionId: "question-2", answer: "" },
      ],
    });
    const sentContent = JSON.parse(requestBody.contents[0].parts[0].text);
    assert.equal(sentContent.questions.length, 1);
    assert.equal(result[0].score, 8);

    global.fetch = async () => ({ ok: false, status: 429 });
    await assert.rejects(
      evaluateInterviewAnswers({
        resumeContext: cleanResumeForInterview(resume),
        jobDescription: "Build React applications and collaborate with product teams.",
        questions: savedQuestions.slice(0, 1),
        answers: [{ questionId: "question-1", answer: "I used React to build a project." }],
      }),
      (error) => error instanceof GeminiInterviewError && error.status === 429,
    );
  } finally {
    restore();
  }
});
