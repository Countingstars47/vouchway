const { createHash } = require("crypto");
const Problem = require("../coding/models/Problem");
const { loadGradingTests } = require("../coding/problemTests");
const CodeSubmission = require("./models/CodeSubmission");
const { LANGUAGES, LIMITS } = require("./constants");
const { JudgeError, isConfigured, runCode, runTests } = require("./judge.service");
const { lock, release, reserve, usageOf } = require("./usage");
const { readCodeBody } = require("./validation");

const OBJECT_ID = /^[\da-f]{24}$/i;
const idOf = (value) => (value?._id ?? value)?.toString();
const fail = (response, status, message, extra = {}) => response.status(status).json({ message, ...extra });

function serverError(response, action, error) {
  console.error(`Code runner: ${action} failed.`, {
    name: error instanceof Error ? error.name : "UnknownError",
    code: error?.code,
  });
  return fail(response, 500, "Something went wrong. Please try again.");
}

const LIMIT_TEXT = {
  runs: `You've used all ${LIMITS.runsPerDay} runs for today. Runs reset at midnight (Bangladesh time).`,
  submits: `You've used all ${LIMITS.submitsPerDay} submissions for today. They reset at midnight (Bangladesh time).`,
  authorTests: `You've tested your solution ${LIMITS.authorTestsPerDay} times today. Try again tomorrow.`,
};

const VERDICT_TEXT = {
  accepted: "Accepted",
  wrong_answer: "Wrong Answer",
  time_limit_exceeded: "Time Limit Exceeded",
  memory_limit_exceeded: "Memory Limit Exceeded",
  runtime_error: "Runtime Error",
  compilation_error: "Compilation Error",
};

const hashCode = (language, code) => createHash("sha256").update(`${language}\n${code}`).digest("hex");

const isAuthor = (user, problem) =>
  user.role === "referrer" && user.verificationStatus === "approved" && idOf(problem.author) === user._id;

async function loadProblem(response, id) {
  if (!OBJECT_ID.test(id || "")) {
    fail(response, 404, "Problem not found.");
    return null;
  }
  const problem = await Problem.findOne({ _id: id, deletedAt: null })
    .select("title slug author timeLimit samples version testedVersion")
    .lean();
  if (!problem) fail(response, 404, "Problem not found.");
  return problem;
}

// Runs one counted, locked piece of work: takes from today's allowance, gives it back if the
// code never ran (service down or busy), and lets only one run per user happen at a time.
async function counted(request, response, kind, work) {
  const unlock = lock(request.user._id);
  if (!unlock) return fail(response, 409, "Your previous run is still going. Wait for it to finish.");
  let day = null;
  try {
    day = await reserve(request.user._id, kind);
    if (!day) return fail(response, 429, LIMIT_TEXT[kind], { limitReached: true, usage: await usageOf(request.user._id) });
    try {
      return await work();
    } catch (error) {
      await release(request.user._id, kind, day);
      throw error;
    }
  } catch (error) {
    if (error instanceof JudgeError) {
      return fail(response, error.status, error.message, { usage: await usageOf(request.user._id).catch(() => undefined) });
    }
    return serverError(response, kind, error);
  } finally {
    unlock();
  }
}

const maxOf = (tests, key) => {
  const values = tests.map((test) => test[key]).filter((value) => Number.isFinite(value));
  return values.length ? Math.max(...values) : null;
};

function overallVerdict(result) {
  if (result.compileError) return "compilation_error";
  return result.tests.find((test) => test.verdict !== "accepted")?.verdict || "accepted";
}

function formatSubmission(submission, { withCode = false, problem = null } = {}) {
  const linked = submission.problem?.slug !== undefined ? submission.problem : problem;
  return {
    _id: idOf(submission),
    problem: linked
      ? {
          _id: idOf(linked),
          title: linked.title,
          slug: linked.slug,
          deleted: Boolean(linked.deletedAt),
          version: linked.version,
        }
      : null,
    problemVersion: submission.problemVersion,
    language: submission.language,
    verdict: submission.verdict,
    passed: submission.passed,
    total: submission.total,
    maxTimeMs: submission.maxTimeMs,
    maxMemoryKb: submission.maxMemoryKb,
    createdAt: submission.createdAt,
    ...(withCode
      ? {
          code: submission.code,
          compileError: submission.compileError || "",
          tests: submission.tests.map((test) => ({ verdict: test.verdict, timeMs: test.timeMs, memoryKb: test.memoryKb })),
        }
      : {}),
  };
}

// GET /api/code-runner/meta
async function getMeta(request, response) {
  try {
    return response.status(200).json({
      configured: isConfigured(),
      languages: Object.entries(LANGUAGES).map(([id, language]) => ({ id, label: language.label, version: language.version })),
      limits: { ...LIMITS },
      usage: await usageOf(request.user._id),
    });
  } catch (error) {
    return serverError(response, "meta", error);
  }
}

// POST /api/code-runner/problems/:id/run  { language, code, customInput? }
// Job seekers, and the problem's author. Runs the samples (or one custom input); all of it may be shown.
async function runProblem(request, response) {
  const body = readCodeBody(request.body, { allowCustomInput: true });
  if (body.error) return fail(response, 400, body.error);
  let problem;
  try {
    problem = await loadProblem(response, request.params.id);
  } catch (error) {
    return serverError(response, "run", error);
  }
  if (!problem) return undefined;
  if (request.user.role !== "job_seeker" && !isAuthor(request.user, problem)) {
    return fail(response, 403, "Only job seekers (and the problem's author) can run code here.");
  }
  const { language, code, customInput } = body.value;

  return counted(request, response, "runs", async () => {
    if (customInput !== undefined) {
      const result = await runCode({ language, code, input: customInput, timeLimit: problem.timeLimit });
      return response.status(200).json({
        run: { mode: "custom", input: customInput.slice(0, LIMITS.outputShownMax), ...result },
        usage: await usageOf(request.user._id),
      });
    }
    const samples = problem.samples.map((sample) => ({ input: sample.input || "", expected: sample.output }));
    const result = await runTests({ language, code, tests: samples, timeLimit: problem.timeLimit });
    return response.status(200).json({
      run: {
        mode: "samples",
        verdict: overallVerdict(result),
        compileError: result.compileError,
        tests: result.tests.map((test, index) => ({ ...test, input: samples[index].input, expected: samples[index].expected })),
      },
      usage: await usageOf(request.user._id),
    });
  });
}

// POST /api/code-runner/problems/:id/submit  { language, code }  (job seekers)
// Grades every hidden test. Only verdicts, time and memory come back: never hidden inputs,
// expected outputs, or what the program printed on them.
async function submitProblem(request, response) {
  const body = readCodeBody(request.body);
  if (body.error) return fail(response, 400, body.error);
  let problem;
  let grading;
  try {
    problem = await loadProblem(response, request.params.id);
    if (!problem) return undefined;
    grading = await loadGradingTests(problem._id);
  } catch (error) {
    return serverError(response, "submit", error);
  }
  if (!grading) return fail(response, 409, "This problem's hidden tests are not available right now.");
  const { language, code } = body.value;
  const codeHash = hashCode(language, code);

  // Like Codeforces: exactly the same code was already graded on these tests, so the result
  // can't change. Refuse it without running it or using one of today's submissions.
  // (After the problem is edited the tests may differ, so the same code may be submitted again.)
  try {
    const same = await CodeSubmission.findOne({
      user: request.user._id,
      problem: problem._id,
      codeHash,
      problemVersion: grading.version,
    })
      .select("verdict createdAt")
      .sort({ createdAt: -1 })
      .lean();
    if (same) {
      return fail(
        response,
        409,
        `You already submitted exactly this code (result: ${VERDICT_TEXT[same.verdict]}). Change your code to submit again.`,
        { duplicateOf: idOf(same) },
      );
    }
  } catch (error) {
    return serverError(response, "submit", error);
  }

  return counted(request, response, "submits", async () => {
    const result = await runTests({
      language,
      code,
      tests: grading.tests.map((test) => ({ input: test.input, expected: test.output })),
      timeLimit: problem.timeLimit,
    });
    const tests = result.tests.map(({ verdict, timeMs, memoryKb }) => ({ verdict, timeMs, memoryKb }));
    const submission = await CodeSubmission.create({
      user: request.user._id,
      problem: problem._id,
      problemVersion: grading.version,
      language,
      code,
      codeHash,
      verdict: overallVerdict(result),
      passed: tests.filter((test) => test.verdict === "accepted").length,
      total: tests.length,
      tests,
      maxTimeMs: maxOf(tests, "timeMs"),
      maxMemoryKb: maxOf(tests, "memoryKb"),
      compileError: result.compileError,
    });
    return response.status(201).json({
      submission: formatSubmission(submission.toObject(), { withCode: true, problem }),
      usage: await usageOf(request.user._id),
    });
  });
}

// POST /api/code-runner/problems/:id/author-test  { language, code }  (the problem's author)
// Runs the author's own solution on the samples and every hidden test, with full details
// (the author can see their tests anyway). Passing everything marks the problem "Tested by author".
async function authorTest(request, response) {
  const body = readCodeBody(request.body);
  if (body.error) return fail(response, 400, body.error);
  let problem;
  let grading;
  try {
    problem = await loadProblem(response, request.params.id);
    if (!problem) return undefined;
    if (!isAuthor(request.user, problem)) return fail(response, 403, "Only the problem's author can test it.");
    grading = await loadGradingTests(problem._id);
  } catch (error) {
    return serverError(response, "author test", error);
  }
  if (!grading) return fail(response, 409, "This problem's hidden tests are not available right now.");
  const { language, code } = body.value;

  return counted(request, response, "authorTests", async () => {
    const tests = [
      ...problem.samples.map((sample, index) => ({ label: `Example ${index + 1}`, input: sample.input || "", expected: sample.output })),
      ...grading.tests.map((test, index) => ({ label: `Hidden test ${index + 1}`, input: test.input, expected: test.output })),
    ];
    const result = await runTests({ language, code, tests, timeLimit: problem.timeLimit });
    const verdict = overallVerdict(result);
    let tested = false;
    if (verdict === "accepted") {
      // Only if nobody edited the problem while it ran.
      const update = await Problem.updateOne(
        { _id: problem._id, version: grading.version, deletedAt: null },
        { $set: { testedVersion: grading.version } },
      );
      tested = update.matchedCount === 1;
    }
    const clip = (text) => (text.length > 2000 ? `${text.slice(0, 2000)}\n…` : text);
    return response.status(200).json({
      test: {
        verdict,
        tested,
        compileError: result.compileError,
        tests: result.tests.map((test, index) => ({
          label: tests[index].label,
          verdict: test.verdict,
          timeMs: test.timeMs,
          memoryKb: test.memoryKb,
          input: clip(tests[index].input),
          expected: clip(tests[index].expected),
          output: clip(test.output),
          error: clip(test.error),
        })),
      },
      usage: await usageOf(request.user._id),
    });
  });
}

// GET /api/code-runner/submissions?problem=<id>&page=  (your own submissions)
async function listSubmissions(request, response) {
  const { problem } = request.query;
  if (problem !== undefined && (typeof problem !== "string" || !OBJECT_ID.test(problem))) {
    return fail(response, 400, "Invalid problem id.");
  }
  const page = Math.max(1, Number.parseInt(request.query.page, 10) || 1);
  const limit = 20;
  try {
    const filter = { user: request.user._id };
    if (problem) filter.problem = problem;
    const [total, submissions] = await Promise.all([
      CodeSubmission.countDocuments(filter),
      CodeSubmission.find(filter)
        .select("-code -tests -compileError")
        .populate("problem", "title slug deletedAt version")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    return response.status(200).json({
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      submissions: submissions.map((submission) => formatSubmission(submission)),
    });
  } catch (error) {
    return serverError(response, "submission list", error);
  }
}

// GET /api/code-runner/submissions/:id  (only your own; includes the code)
async function getSubmission(request, response) {
  if (!OBJECT_ID.test(request.params.id)) return fail(response, 404, "Submission not found.");
  try {
    const submission = await CodeSubmission.findOne({ _id: request.params.id, user: request.user._id })
      .populate("problem", "title slug deletedAt version")
      .lean();
    if (!submission) return fail(response, 404, "Submission not found.");
    return response.status(200).json({ submission: formatSubmission(submission, { withCode: true }) });
  } catch (error) {
    return serverError(response, "submission detail", error);
  }
}

// GET /api/code-runner/problems/:id/stats  (anyone signed in)
async function getStats(request, response) {
  try {
    const problem = await loadProblem(response, request.params.id);
    if (!problem) return undefined;
    const mine = { problem: problem._id, user: request.user._id };
    const [submissions, accepted, solvers, attempts, solvedByMe] = await Promise.all([
      CodeSubmission.countDocuments({ problem: problem._id }),
      CodeSubmission.countDocuments({ problem: problem._id, verdict: "accepted" }),
      CodeSubmission.distinct("user", { problem: problem._id, verdict: "accepted" }),
      CodeSubmission.countDocuments(mine),
      CodeSubmission.exists({ ...mine, verdict: "accepted" }),
    ]);
    return response.status(200).json({
      stats: {
        submissions,
        accepted,
        acceptanceRate: submissions ? Math.round((accepted / submissions) * 100) : null,
        solvers: solvers.length,
        mine: { attempts, solved: Boolean(solvedByMe) },
      },
    });
  } catch (error) {
    return serverError(response, "stats", error);
  }
}

module.exports = {
  authorTest,
  getMeta,
  getStats,
  getSubmission,
  listSubmissions,
  runProblem,
  submitProblem,
};
