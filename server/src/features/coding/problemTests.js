const ProblemTestFile = require("./models/ProblemTestFile");
const ProblemTestSet = require("./models/ProblemTestSet");
const { LIMITS, TEST_FILE_TTL_MS } = require("./constants");

// Hidden tests can hold their text inline or point to uploaded text files (ProblemTestFile).
// This module is the one place that knows how to resolve, attach and release those files.

const idOf = (value) => (value?._id ?? value)?.toString();

function fileIdsOf(tests) {
  const ids = [];
  for (const test of tests) {
    if (test.inputFile) ids.push(idOf(test.inputFile));
    if (test.outputFile) ids.push(idOf(test.outputFile));
  }
  return ids;
}

// Checks that every file a new test list points to belongs to this author, is free (or
// already part of this problem) and is small enough for its role. Returns an error or "".
async function checkTestFiles(ownerId, problemId, tests) {
  const ids = fileIdsOf(tests);
  if (!ids.length) return "";
  const files = await ProblemTestFile.find({ _id: { $in: ids }, owner: ownerId }).select("problem bytes").lean();
  const byId = new Map(files.map((file) => [idOf(file), file]));
  for (const [index, test] of tests.entries()) {
    for (const [key, label, max] of [
      ["inputFile", "input", LIMITS.testFileBytesMax],
      ["outputFile", "expected output", LIMITS.testOutputBytesMax],
    ]) {
      if (!test[key]) continue;
      const file = byId.get(idOf(test[key]));
      const where = `Hidden test ${index + 1}`;
      if (!file) return `${where}: the uploaded ${label} file was not found. Upload it again.`;
      if (file.problem && idOf(file.problem) !== idOf(problemId)) {
        return `${where}: that ${label} file belongs to another problem. Upload it again.`;
      }
      if (file.bytes > max) {
        return `${where}: the ${label} file must be ${max === LIMITS.testOutputBytesMax ? "64 KB" : "1 MB"} or smaller.`;
      }
    }
  }
  return "";
}

// After a save: files in use belong to the problem and never expire; files the problem
// no longer uses (replaced or removed in an edit) expire like an abandoned upload.
async function syncTestFiles(ownerId, problemId, tests) {
  const ids = fileIdsOf(tests);
  if (ids.length) {
    await ProblemTestFile.updateMany(
      { _id: { $in: ids }, owner: ownerId },
      { $set: { problem: problemId }, $unset: { expiresAt: 1 } },
    );
  }
  await ProblemTestFile.updateMany(
    { problem: problemId, _id: { $nin: ids } },
    { $set: { problem: null, expiresAt: new Date(Date.now() + TEST_FILE_TTL_MS) } },
  );
}

// For the author: tests as the editor shows them. File tests show a summary instead of
// megabytes of text (the full file is downloaded on request).
async function describeTests(testSet) {
  if (!testSet) return [];
  const ids = fileIdsOf(testSet.tests);
  const files = ids.length
    ? await ProblemTestFile.find({ _id: { $in: ids } }).select("bytes lines preview").lean()
    : [];
  const byId = new Map(files.map((file) => [idOf(file), file]));
  const summary = (ref) => {
    const file = byId.get(idOf(ref));
    return file ? { _id: idOf(file), bytes: file.bytes, lines: file.lines, preview: file.preview } : null;
  };
  return testSet.tests.map((test) => ({
    input: test.inputFile ? "" : test.input || "",
    output: test.outputFile ? "" : test.output || "",
    ...(test.inputFile ? { inputFile: summary(test.inputFile) } : {}),
    ...(test.outputFile ? { outputFile: summary(test.outputFile) } : {}),
  }));
}

// For grading on the server only: every hidden test with its full text, and the version.
async function loadGradingTests(problemId) {
  const testSet = await ProblemTestSet.findOne({ problem: problemId }).lean();
  if (!testSet) return null;
  const ids = fileIdsOf(testSet.tests);
  const files = ids.length ? await ProblemTestFile.find({ _id: { $in: ids } }).select("+text").lean() : [];
  const textOf = new Map(files.map((file) => [idOf(file), file.text]));
  const tests = testSet.tests.map((test) => ({
    input: test.inputFile ? textOf.get(idOf(test.inputFile)) ?? null : test.input || "",
    output: test.outputFile ? textOf.get(idOf(test.outputFile)) ?? null : test.output || "",
  }));
  if (tests.some((test) => test.input === null || test.output === null)) return null; // a file went missing
  return { version: testSet.version, tests };
}

module.exports = { checkTestFiles, describeTests, loadGradingTests, syncTestFiles };
