const { DIFFICULTIES, LIMITS, TOPICS } = require("./constants");

const OBJECT_ID = /^[\da-f]{24}$/i;
const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

// Windows line endings become \n so tests compare the same on every machine.
const normalizeText = (value) => value.replace(/\r\n?/g, "\n");

// Hidden tests may point to uploaded text files instead of holding the text.
function readFileRef(raw, key, where, allowFiles) {
  const id = raw[key];
  if (id === undefined || id === null || id === "") return { value: undefined };
  if (!allowFiles) return { error: `${where} cannot use a file.` };
  if (typeof id !== "string" || !OBJECT_ID.test(id)) return { error: `${where}: the uploaded file is invalid.` };
  return { value: id };
}

function readCase(raw, index, label, { textMax, withExplanation, allowFiles = false }) {
  const where = `${label} ${index + 1}`;
  if (!isPlainObject(raw)) return { error: `${where} must have an input and an output.` };

  const inputFile = readFileRef(raw, "inputFile", where, allowFiles);
  const outputFile = readFileRef(raw, "outputFile", where, allowFiles);
  if (inputFile.error) return inputFile;
  if (outputFile.error) return outputFile;

  const input = raw.input === undefined || inputFile.value ? "" : raw.input;
  if (typeof input !== "string") return { error: `${where}: input must be text.` };
  const output = outputFile.value ? "" : raw.output;
  if (!outputFile.value && (typeof output !== "string" || output.trim() === "")) {
    return { error: `${where}: expected output is required.` };
  }
  if (input.length > textMax || output.length > textMax) {
    return { error: `${where}: input and output must be ${textMax} characters or fewer. Upload a text file for bigger tests.` };
  }
  if (Buffer.byteLength(output) > LIMITS.testOutputBytesMax) {
    return { error: `${where}: the expected output must be 64 KB or smaller.` };
  }

  const value = { input: normalizeText(input), output: normalizeText(output) };
  if (inputFile.value) value.inputFile = inputFile.value;
  if (outputFile.value) value.outputFile = outputFile.value;
  if (withExplanation && raw.explanation !== undefined && raw.explanation !== null) {
    if (typeof raw.explanation !== "string") {
      return { error: `${where}: explanation must be text.` };
    }
    const explanation = raw.explanation.trim();
    if (explanation.length > LIMITS.explanationMax) {
      return { error: `${where}: explanation must be ${LIMITS.explanationMax} characters or fewer.` };
    }
    if (explanation) value.explanation = normalizeText(explanation);
  }
  return { value };
}

function readCases(list, label, { min, max, textMax, withExplanation = false, allowFiles = false }) {
  if (!Array.isArray(list) || list.length < min || list.length > max) {
    return {
      error:
        min === max
          ? `Add exactly ${min} ${label.toLowerCase()}.`
          : `Add ${min} to ${max} ${label.toLowerCase()}s.`,
    };
  }
  const cases = [];
  for (const [index, raw] of list.entries()) {
    const result = readCase(raw, index, label, { textMax, withExplanation, allowFiles });
    if (result.error) return result;
    cases.push(result.value);
  }
  return { value: cases };
}

// Checks the text of an uploaded test file. Returns { value: { text, bytes, lines, preview } } or { error }.
function readTestFile(body) {
  if (typeof body !== "string") return { error: "Send the test as a plain text file." };
  if (body.includes("\u0000")) return { error: "That file is not plain text." };
  const text = normalizeText(body);
  const bytes = Buffer.byteLength(text);
  if (bytes > LIMITS.testFileBytesMax) return { error: "Test files must be 1 MB or smaller." };
  const lines = text === "" ? 0 : text.replace(/\n$/, "").split("\n").length;
  const preview = text.split("\n").slice(0, 6).join("\n").slice(0, 400);
  return { value: { text, bytes, lines, preview } };
}

// Validates the full problem form (create and edit both send every field).
function validateProblem(body) {
  if (!isPlainObject(body)) return { error: "Request body must be a JSON object." };

  const title = typeof body.title === "string" ? body.title.trim().replace(/\s+/g, " ") : "";
  if (title.length < LIMITS.titleMin || title.length > LIMITS.titleMax) {
    return { error: `Title must be ${LIMITS.titleMin} to ${LIMITS.titleMax} characters.` };
  }

  const description = typeof body.description === "string" ? normalizeText(body.description).trim() : "";
  if (description.length < LIMITS.descriptionMin || description.length > LIMITS.descriptionMax) {
    return {
      error: `Description must be ${LIMITS.descriptionMin} to ${LIMITS.descriptionMax} characters.`,
    };
  }

  if (!DIFFICULTIES.includes(body.difficulty)) {
    return { error: "Difficulty must be Easy, Medium or Hard." };
  }

  if (!Array.isArray(body.topics)) return { error: "Choose at least one topic." };
  const topics = [...new Set(body.topics)];
  if (topics.length < LIMITS.topicsMin || topics.length > LIMITS.topicsMax) {
    return { error: `Choose ${LIMITS.topicsMin} to ${LIMITS.topicsMax} topics.` };
  }
  const unknownTopic = topics.find((topic) => !TOPICS.includes(topic));
  if (unknownTopic !== undefined) return { error: `Unknown topic: ${unknownTopic}.` };

  const timeLimit = Number(body.timeLimit);
  if (
    !Number.isInteger(timeLimit) ||
    timeLimit < LIMITS.timeLimitMin ||
    timeLimit > LIMITS.timeLimitMax
  ) {
    return {
      error: `Time limit must be a whole number of seconds from ${LIMITS.timeLimitMin} to ${LIMITS.timeLimitMax}.`,
    };
  }

  const samples = readCases(body.samples, "Sample", {
    min: LIMITS.samplesMin,
    max: LIMITS.samplesMax,
    textMax: LIMITS.sampleTextMax,
    withExplanation: true,
  });
  if (samples.error) return samples;

  const hiddenTests = readCases(body.hiddenTests, "Hidden test", {
    min: LIMITS.hiddenTestsMin,
    max: LIMITS.hiddenTestsMax,
    textMax: LIMITS.hiddenTextMax,
    allowFiles: true,
  });
  if (hiddenTests.error) return hiddenTests;

  return {
    value: {
      title,
      description,
      difficulty: body.difficulty,
      topics,
      timeLimit,
      samples: samples.value,
      hiddenTests: hiddenTests.value,
    },
  };
}

function slugify(title) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return base || "problem";
}

module.exports = { normalizeText, readTestFile, slugify, validateProblem };
