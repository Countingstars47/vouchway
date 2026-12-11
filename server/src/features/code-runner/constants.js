// Online Code Runner (Member 5, Module 2): languages, limits and verdicts.

// Compiler ids are OnlineCompiler.io's (https://onlinecompiler.io/docs/compilers).
const LANGUAGES = {
  cpp: { label: "C++", version: "C++20 (g++ 15)", compiler: "g++-15-cpp20" },
  java: { label: "Java", version: "Java (OpenJDK 25)", compiler: "openjdk-25" },
  python: { label: "Python", version: "Python 3.14", compiler: "python-3.14" },
  javascript: { label: "JavaScript", version: "JavaScript (Node.js 24)", compiler: "nodejs-24" },
};

const LIMITS = {
  codeBytesMax: 64 * 1024,
  customInputBytesMax: 64 * 1024,
  runsPerDay: 50, // Run (samples or custom input); also the author's runs
  submitsPerDay: 20, // Submit (all hidden tests), job seekers
  authorTestsPerDay: 20, // "Test against all tests" by a problem's author
  memoryLimitMb: 256,
  outputShownMax: 10000, // characters of output shown for a custom-input run
  compileErrorMax: 4000,
};

// What a test (or a whole submission) can end as. "not_run" = skipped after a compilation error.
const VERDICTS = [
  "accepted",
  "wrong_answer",
  "time_limit_exceeded",
  "memory_limit_exceeded",
  "runtime_error",
  "compilation_error",
  "not_run",
];

module.exports = { LANGUAGES, LIMITS, VERDICTS };
