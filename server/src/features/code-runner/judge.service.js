const { randomUUID } = require("crypto");
const { LANGUAGES, LIMITS } = require("./constants");

// The only file that talks to the code execution service (OnlineCompiler.io).
// Code runs in their isolated sandboxes, never on our server. To switch services,
// rewrite this file and keep the shapes runTests() and runCode() return.
//   Docs: https://onlinecompiler.io/docs/run-tests and /docs/run-code

const REQUEST_TIMEOUT_MS = 75_000; // the service gives a test suite up to 60 s

class JudgeError extends Error {
  // status: what our API answers. 503 = not set up or unavailable, 429 = busy, 400 = rejected.
  constructor(message, status = 503) {
    super(message);
    this.name = "JudgeError";
    this.status = status;
  }
}

const baseUrl = () => (process.env.ONLINECOMPILER_URL || "https://api.onlinecompiler.io").replace(/\/+$/, "");
const isConfigured = () => Boolean(process.env.ONLINECOMPILER_API_KEY);

async function post(path, body) {
  if (!isConfigured()) {
    throw new JudgeError("The code runner is not set up on this server yet (ONLINECOMPILER_API_KEY is missing).", 503);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method: "POST",
      headers: {
        Authorization: process.env.ONLINECOMPILER_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
        "Idempotency-Key": randomUUID(), // a retried request is never run or counted twice
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    console.error("Code runner: the service could not be reached.", { name: error?.name });
    throw new JudgeError("The code runner service can't be reached right now. Please try again in a minute.");
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;
  const detail = typeof data?.detail === "string" ? data.detail : typeof data?.error === "string" ? data.error : "";
  console.error("Code runner: the service refused a request.", { status: response.status, detail: detail.slice(0, 200) });
  if (response.status === 429) {
    throw new JudgeError("The code runner is busy right now. Please try again in a few seconds.", 429);
  }
  if (response.status === 401 || response.status === 403) {
    throw new JudgeError("The code runner's API key was refused. Check ONLINECOMPILER_API_KEY in server/.env.");
  }
  if (response.status === 400 || response.status === 413 || response.status === 422) {
    throw new JudgeError(`The code runner could not run this code${detail ? `: ${detail}` : "."}`, 400);
  }
  throw new JudgeError("The code runner service is having problems right now. Please try again in a minute.");
}

const toMs = (seconds) => {
  const value = Number.parseFloat(seconds);
  return Number.isFinite(value) ? Math.round(value * 1000) : null;
};
const toKb = (kb) => {
  const value = Number.parseInt(kb, 10);
  return Number.isFinite(value) ? value : null;
};

// The service's verdicts → ours. null = the service itself failed (not the user's code).
const VERDICT_MAP = {
  accepted: "accepted",
  wrong_answer: "wrong_answer",
  time_limit_exceeded: "time_limit_exceeded",
  memory_limit_exceeded: "memory_limit_exceeded",
  runtime_error: "runtime_error",
  output_limit_exceeded: "runtime_error",
  compilation_error: "compilation_error",
  skipped: "not_run",
};

// Runs code on a list of tests and compares each output with the expected one
// (trailing spaces on each line and blank lines at the end are ignored).
// tests: [{ input, expected }]. Returns { compileError, tests: [{ verdict, timeMs, memoryKb, output, error }] }.
// `output` and `error` are only for tests whose input may be shown (samples, or the author's own tests).
async function runTests({ language, code, tests, timeLimit }) {
  const data = await post("/api/run-tests/", {
    compiler: LANGUAGES[language].compiler,
    code,
    tests: tests.map((test) => ({ input: test.input, expected_output: test.expected, hidden: false })),
    time_limit: timeLimit,
    memory_limit: LIMITS.memoryLimitMb,
    checker: "trim",
    scoring: "all_or_nothing",
    stop_on_failure: false, // every test gets its own verdict
  });

  const results = Array.isArray(data.tests) ? data.tests : [];
  if (results.length !== tests.length) {
    throw new JudgeError("The code runner gave an incomplete result. Nothing was counted; please try again.");
  }
  const compileError = typeof data.compile_error === "string" ? data.compile_error.slice(0, LIMITS.compileErrorMax) : "";
  const mapped = results.map((test) => ({
    verdict: VERDICT_MAP[test.verdict] ?? null,
    timeMs: toMs(test.time),
    memoryKb: toKb(test.memory),
    output: typeof test.output === "string" ? test.output : "",
    error: test.verdict === "output_limit_exceeded" ? "Too much output." : typeof test.error === "string" ? test.error : "",
  }));
  if (mapped.some((test) => test.verdict === null)) {
    throw new JudgeError("The code runner had an internal error. Nothing was counted; please try again.");
  }
  // After a compilation error the service marks the first test and skips the rest: none of them ran.
  if (compileError || mapped.some((test) => test.verdict === "compilation_error")) {
    return {
      compileError: compileError || "Compilation failed.",
      tests: mapped.map(() => ({ verdict: "not_run", timeMs: null, memoryKb: null, output: "", error: "" })),
    };
  }
  return { compileError: "", tests: mapped };
}

// Runs code once on one input (the seeker's custom input). Nothing is compared.
// Returns { status, exitCode, output, error, timeMs, memoryKb, truncated }.
async function runCode({ language, code, input, timeLimit }) {
  const data = await post("/api/run-code-sync/", {
    compiler: LANGUAGES[language].compiler,
    code,
    input,
    time_limit: timeLimit,
    memory_limit: LIMITS.memoryLimitMb,
  });
  const exitCode = Number.isInteger(data.exit_code) ? data.exit_code : null;
  let status = exitCode === 0 ? "finished" : "error";
  if (exitCode === 124) status = "time_limit_exceeded";
  if (exitCode === 137) status = "memory_limit_exceeded";
  const output = typeof data.output === "string" ? data.output : "";
  const error = typeof data.error === "string" ? data.error : "";
  return {
    status,
    exitCode,
    output: output.slice(0, LIMITS.outputShownMax),
    error: (exitCode === 153 ? "Too much output." : error).slice(0, LIMITS.outputShownMax),
    truncated: Boolean(data.truncated) || output.length > LIMITS.outputShownMax || error.length > LIMITS.outputShownMax,
    timeMs: toMs(data.time),
    memoryKb: toKb(data.memory),
  };
}

module.exports = { JudgeError, isConfigured, runCode, runTests };
