const {
  cleanResumeForAnalysis,
  resumeContentHash,
  resumeSnapshotHash,
} = require("./validation");

const MAX_SUGGESTIONS = 10;
const MAX_REASON_LENGTH = 600;
const MAX_MODEL_TEXT_LENGTH = 10000;
const NUMBER_WORDS = new Set([
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight",
  "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
  "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "thirty",
  "forty", "fifty", "sixty", "seventy", "eighty", "ninety", "hundred",
  "thousand", "million", "first", "second", "third",
]);
const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but",
  "by", "can", "could", "did", "do", "does", "for", "from", "had",
  "has", "have", "he", "her", "his", "i", "if", "in", "into", "is",
  "it", "its", "may", "might", "more", "most", "my", "no", "not",
  "of", "on", "or", "our", "ours", "she", "should", "so", "than",
  "that", "the", "their", "them", "then", "there", "these", "they",
  "this", "those", "through", "to", "under", "up", "was", "we", "were",
  "when", "where", "which", "while", "who", "will", "with", "would",
  "you", "your",
]);
const WORDING_EQUIVALENCES = [
  [/\b(?:made|built|created|developed)\b/gi, "create"],
  [/\b(?:website|web\s+application|web\s+app)\b/gi, "website"],
  [/\breact(?:\.js|js)?\b/gi, "react"],
  [/\b(?:utilized|leveraged|employed)\b/gi, "used"],
];

function invalid(message, code = "INVALID_RESPONSE") {
  return { error: message, code };
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function targetKey(target) {
  if (target.section === "summary") return "summary";
  return `${target.section}.${target.index}.${target.field}`;
}

function normalizeTarget(value) {
  const target = typeof value?.toObject === "function" ? value.toObject() : value;
  if (!isPlainObject(target)) return null;
  const keys = Object.keys(target).sort();
  if (keys.join(",") !== "field,index,section") return null;
  if (target.section === "summary") {
    if (target.index !== null || target.field !== "summary") return null;
    return { section: "summary", index: null, field: "summary" };
  }
  const sectionFields = {
    workExperience: ["responsibilities", "description"],
    projects: ["description"],
    education: ["description"],
    achievements: ["description"],
  };
  if (
    !Object.prototype.hasOwnProperty.call(sectionFields, target.section) ||
    !Number.isInteger(target.index) ||
    target.index < 0 ||
    !sectionFields[target.section].includes(target.field)
  ) {
    return null;
  }
  return { section: target.section, index: target.index, field: target.field };
}

function readTargetText(resume, target) {
  if (target.section === "summary") {
    return typeof resume.summary === "string" ? resume.summary : null;
  }
  const entry = resume[target.section]?.[target.index];
  return entry && typeof entry[target.field] === "string" ? entry[target.field] : null;
}

function listCoachTargets(resume) {
  const targets = [];
  const summaryTarget = { section: "summary", index: null, field: "summary" };
  const summary = readTargetText(resume, summaryTarget);
  if (summary?.trim()) {
    targets.push({ target: summaryTarget, originalText: summary });
  }

  const fieldsBySection = {
    workExperience: ["responsibilities", "description"],
    projects: ["description"],
    education: ["description"],
    achievements: ["description"],
  };
  for (const [section, fields] of Object.entries(fieldsBySection)) {
    for (const [index, entry] of (resume[section] || []).entries()) {
      for (const field of fields) {
        const target = { section, index, field };
        const originalText = readTargetText(resume, target);
        if (originalText?.trim()) targets.push({ target, originalText });
      }
    }
  }
  return targets;
}

function cleanResumeForCoach(resume) {
  const analysisResume = cleanResumeForAnalysis(resume);
  const { experience, ...resumeContent } = analysisResume;
  return { ...resumeContent, workExperience: experience };
}

function meaningfulWords(value) {
  return (value.match(/[\p{L}\p{N}+#.]+/gu) || [])
    .map((word) => word.replace(/^[+#.]+|[+#.]+$/g, "").toLowerCase())
    .filter((word) => !STOP_WORDS.has(word));
}

function groundingWords(value) {
  const normalized = WORDING_EQUIVALENCES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    value,
  );
  return meaningfulWords(normalized);
}

function normalizeComparableText(value) {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

function validateGeminiCoachSuggestion(
  rawSuggestion,
  { targetMap, sourceWords, jobWords, usedTargets },
) {
  if (
    !isPlainObject(rawSuggestion) ||
    Object.keys(rawSuggestion).sort().join(",") !==
      "originalText,reason,sourceEvidence,suggestedText,target"
  ) {
    return invalid("AI response contains an invalid suggestion.", "INVALID_SUGGESTION");
  }
  if (typeof rawSuggestion.target !== "string") {
    return invalid("AI response contains an invalid suggestion target.", "INVALID_TARGET");
  }
  const key = rawSuggestion.target;
  const availableTarget = targetMap.get(key);
  if (!availableTarget) {
    return invalid("AI response contains an invalid suggestion target.", "INVALID_TARGET");
  }
  const { target, originalText } = availableTarget;
  if (
    typeof originalText !== "string" ||
    typeof rawSuggestion.originalText !== "string" ||
    rawSuggestion.originalText.length > MAX_MODEL_TEXT_LENGTH
  ) {
    return invalid("AI response contains invalid original text.", "INVALID_ORIGINAL_TEXT");
  }
  if (usedTargets.has(key)) {
    return invalid("AI response repeats a suggestion target.", "DUPLICATE_TARGET");
  }
  if (
    typeof rawSuggestion.suggestedText !== "string" ||
    !rawSuggestion.suggestedText.trim() ||
    rawSuggestion.suggestedText.length > 5000 ||
    rawSuggestion.suggestedText.trim() === originalText.trim()
  ) {
    return invalid("AI response contains invalid suggested text.", "INVALID_SUGGESTED_TEXT");
  }
  if (
    typeof rawSuggestion.reason !== "string" ||
    !rawSuggestion.reason.trim() ||
    rawSuggestion.reason.length > MAX_REASON_LENGTH
  ) {
    return invalid("AI response contains an invalid reason.", "INVALID_REASON");
  }
  const normalizedOriginal = normalizeComparableText(originalText);
  const normalizedEvidence = typeof rawSuggestion.sourceEvidence === "string"
    ? normalizeComparableText(rawSuggestion.sourceEvidence)
    : "";
  if (
    typeof rawSuggestion.sourceEvidence !== "string" ||
    rawSuggestion.sourceEvidence.length > MAX_MODEL_TEXT_LENGTH ||
    normalizedEvidence.length < 8 ||
    normalizedEvidence.length > normalizedOriginal.length ||
    !normalizedOriginal.includes(normalizedEvidence)
  ) {
    return invalid("AI response contains unsupported source evidence.", "INVALID_EVIDENCE");
  }
  const suggestedWords = groundingWords(rawSuggestion.suggestedText);
  if (suggestedWords.some((word) => !sourceWords.has(word) && !jobWords.has(word))) {
    return invalid(
      "AI response introduces terms absent from both the resume and job description.",
      "UNSUPPORTED_TERMS",
    );
  }
  if (
    suggestedWords.some(
      (word) =>
        (/^\d+(?:\.\d+)?$/.test(word) || NUMBER_WORDS.has(word)) &&
        !sourceWords.has(word),
    )
  ) {
    return invalid("AI response introduces an unsupported number.", "UNSUPPORTED_NUMBER");
  }
  return {
    value: {
      key,
      suggestion: {
        target,
        originalText,
        suggestedText: rawSuggestion.suggestedText.trim(),
        reason: rawSuggestion.reason.trim(),
        sourceEvidence: rawSuggestion.sourceEvidence,
      },
    },
  };
}

function validateGeminiCoachResponse(raw, resume, jobDescription) {
  if (
    !isPlainObject(raw) ||
    Object.keys(raw).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(raw, "suggestions") ||
    !Array.isArray(raw.suggestions)
  ) {
    return invalid("AI response has an invalid suggestion structure.", "INVALID_STRUCTURE");
  }
  if (raw.suggestions.length > MAX_SUGGESTIONS) {
    return {
      ...invalid("AI response contains too many suggestions.", "MAX_SUGGESTIONS_EXCEEDED"),
      diagnostics: {
        generated: raw.suggestions.length,
        accepted: 0,
        rejected: raw.suggestions.length,
        rejectionCodes: ["MAX_SUGGESTIONS_EXCEEDED"],
      },
    };
  }

  const targetMap = new Map(
    listCoachTargets(resume).map((entry) => [targetKey(entry.target), entry]),
  );
  const sourceWords = new Set(
    groundingWords(JSON.stringify(cleanResumeForAnalysis(resume))),
  );
  const jobWords = new Set(
    groundingWords(typeof jobDescription === "string" ? jobDescription : ""),
  );
  const usedTargets = new Set();
  const suggestions = [];
  const rejectionCodes = [];
  for (const rawSuggestion of raw.suggestions) {
    const result = validateGeminiCoachSuggestion(rawSuggestion, {
      targetMap,
      sourceWords,
      jobWords,
      usedTargets,
    });
    if (result.error) {
      rejectionCodes.push(result.code);
      continue;
    }
    usedTargets.add(result.value.key);
    suggestions.push(result.value.suggestion);
  }
  return {
    value: suggestions,
    diagnostics: {
      generated: raw.suggestions.length,
      accepted: suggestions.length,
      rejected: rejectionCodes.length,
      rejectionCodes,
    },
  };
}

function validateAcceptedSuggestionIds(body, suggestions) {
  if (
    !isPlainObject(body) ||
    Object.keys(body).length !== 1 ||
    !Array.isArray(body.acceptedSuggestionIds) ||
    body.acceptedSuggestionIds.length < 1 ||
    body.acceptedSuggestionIds.length > MAX_SUGGESTIONS ||
    body.acceptedSuggestionIds.some(
      (id) => typeof id !== "string" || !/^[\da-f-]{36}$/i.test(id),
    ) ||
    new Set(body.acceptedSuggestionIds).size !== body.acceptedSuggestionIds.length
  ) {
    return invalid("Select at least one valid suggestion to save.");
  }
  const availableIds = new Set(suggestions.map((suggestion) => suggestion.id));
  if (body.acceptedSuggestionIds.some((id) => !availableIds.has(id))) {
    return invalid("One or more accepted suggestions are no longer available.");
  }
  return { value: [...body.acceptedSuggestionIds].sort() };
}

function applyAcceptedSuggestions(resume, suggestions) {
  const copy = JSON.parse(JSON.stringify(resume));
  for (const suggestion of suggestions) {
    const target = normalizeTarget(suggestion.target);
    if (!target || readTargetText(copy, target) !== suggestion.originalText) {
      return invalid("The selected resume has changed. Generate new suggestions.");
    }
    if (target.section === "summary") {
      copy.summary = suggestion.suggestedText;
    } else {
      copy[target.section][target.index][target.field] = suggestion.suggestedText;
    }
  }
  return { value: copy };
}

function isResumeSnapshotCurrent(resume, report) {
  if (resumeContentHash(cleanResumeForAnalysis(resume)) !== report.resumeContentHash) {
    return false;
  }
  if (report.resumeSnapshotHash) {
    return resumeSnapshotHash(resume) === report.resumeSnapshotHash;
  }
  const resumeUpdatedAt = new Date(resume.updatedAt).getTime();
  const reportCreatedAt = new Date(report.createdAt).getTime();
  return Number.isFinite(resumeUpdatedAt) &&
    Number.isFinite(reportCreatedAt) &&
    resumeUpdatedAt <= reportCreatedAt;
}

module.exports = {
  MAX_SUGGESTIONS,
  applyAcceptedSuggestions,
  cleanResumeForCoach,
  isResumeSnapshotCurrent,
  listCoachTargets,
  targetKey,
  validateAcceptedSuggestionIds,
  validateGeminiCoachResponse,
};
