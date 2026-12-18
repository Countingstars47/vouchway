const OBJECT_ID_PATTERN = /^[\da-f]{24}$/i;
const MAX_JOB_DESCRIPTION_LENGTH = 20000;
const MAX_ANSWER_LENGTH = 3000;
const MAX_TOTAL_ANSWER_LENGTH = 16000;

function invalid(message, code = "INVALID_INPUT") {
  return { error: message, code };
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value, keys) {
  return isPlainObject(value) &&
    Object.keys(value).sort().join(",") === keys.slice().sort().join(",");
}

function validateGenerateInput(body) {
  if (
    !isPlainObject(body) ||
    Object.keys(body).some((key) => !["resumeId", "jobDescription", "jobTitle"].includes(key)) ||
    !Object.prototype.hasOwnProperty.call(body, "resumeId") ||
    !Object.prototype.hasOwnProperty.call(body, "jobDescription")
  ) {
    return invalid("Provide a resume, job description, and optional job title.");
  }
  if (typeof body.resumeId !== "string" || !OBJECT_ID_PATTERN.test(body.resumeId)) {
    return invalid("Choose a valid saved resume.");
  }
  if (typeof body.jobDescription !== "string") {
    return invalid("Job description must be text.");
  }
  const jobDescription = body.jobDescription.trim();
  if (jobDescription.length < 20 || jobDescription.length > MAX_JOB_DESCRIPTION_LENGTH) {
    return invalid(
      `Job description must be between 20 and ${MAX_JOB_DESCRIPTION_LENGTH} characters.`,
    );
  }
  let jobTitle = "";
  if (body.jobTitle !== undefined) {
    if (typeof body.jobTitle !== "string" || body.jobTitle.trim().length > 120) {
      return invalid("Job title must be 120 characters or fewer.");
    }
    jobTitle = body.jobTitle.trim();
  }
  return { value: { resumeId: body.resumeId, jobDescription, jobTitle } };
}

function validateGeminiQuestions(raw) {
  if (!hasExactKeys(raw, ["questions"]) || !Array.isArray(raw.questions) ||
      raw.questions.length !== 8) {
    return invalid("AI response must contain exactly eight questions.", "INVALID_QUESTION_COUNT");
  }

  const questions = [];
  const seen = new Set();
  for (const question of raw.questions) {
    if (!hasExactKeys(question, ["category", "question"]) ||
        !["technical", "behavioral"].includes(question.category) ||
        typeof question.question !== "string" ||
        question.question.trim().length < 12 ||
        question.question.trim().length > 600) {
      return invalid("AI response contains an invalid question.", "INVALID_QUESTION");
    }
    const normalized = question.question.trim().toLowerCase().replace(/\s+/g, " ");
    if (seen.has(normalized)) {
      return invalid("AI response contains duplicate questions.", "DUPLICATE_QUESTION");
    }
    seen.add(normalized);
    questions.push({
      category: question.category,
      question: question.question.trim(),
    });
  }

  if (
    questions.filter(({ category }) => category === "technical").length !== 5 ||
    questions.filter(({ category }) => category === "behavioral").length !== 3
  ) {
    return invalid(
      "AI response must contain five technical and three behavioral questions.",
      "INVALID_QUESTION_MIX",
    );
  }
  return { value: questions };
}

function validateAnswerSubmission(body, questions) {
  if (!hasExactKeys(body, ["answers"]) ||
      !Array.isArray(body.answers) ||
      body.answers.length !== 8) {
    return invalid("Submit one answer for each of the eight interview questions.");
  }

  const questionIds = new Set(questions.map(({ id }) => id));
  const seen = new Set();
  const answers = [];
  let totalLength = 0;
  for (const answer of body.answers) {
    if (!hasExactKeys(answer, ["questionId", "answer"]) ||
        typeof answer.questionId !== "string" ||
        !questionIds.has(answer.questionId) ||
        seen.has(answer.questionId) ||
        typeof answer.answer !== "string" ||
        answer.answer.trim().length > MAX_ANSWER_LENGTH) {
      return invalid("One or more interview answers are invalid.");
    }
    const text = answer.answer.trim();
    totalLength += text.length;
    answers.push({ questionId: answer.questionId, answer: text });
    seen.add(answer.questionId);
  }
  if (seen.size !== questionIds.size) {
    return invalid("Submit one answer for each of the eight interview questions.");
  }
  if (totalLength > MAX_TOTAL_ANSWER_LENGTH) {
    return invalid("Interview answers exceed the maximum total length.");
  }
  return { value: answers };
}

function validateGeminiEvaluations(raw, questionIds) {
  if (!hasExactKeys(raw, ["evaluations"]) ||
      !Array.isArray(raw.evaluations) ||
      raw.evaluations.length !== questionIds.length) {
    return invalid("AI response did not evaluate every submitted answer.", "INVALID_EVALUATION_COUNT");
  }

  const expectedIds = new Set(questionIds);
  const seen = new Set();
  const evaluations = [];
  for (const evaluation of raw.evaluations) {
    if (
      !hasExactKeys(evaluation, [
        "questionId",
        "score",
        "strengths",
        "missing",
        "sampleAnswer",
      ]) ||
      typeof evaluation.questionId !== "string" ||
      !expectedIds.has(evaluation.questionId) ||
      seen.has(evaluation.questionId) ||
      !Number.isInteger(evaluation.score) ||
      evaluation.score < 0 ||
      evaluation.score > 10 ||
      typeof evaluation.strengths !== "string" ||
      !evaluation.strengths.trim() ||
      evaluation.strengths.length > 2000 ||
      typeof evaluation.missing !== "string" ||
      !evaluation.missing.trim() ||
      evaluation.missing.length > 2000 ||
      typeof evaluation.sampleAnswer !== "string" ||
      !evaluation.sampleAnswer.trim() ||
      evaluation.sampleAnswer.length > 4000
    ) {
      return invalid("AI response contains an invalid answer evaluation.", "INVALID_EVALUATION");
    }
    seen.add(evaluation.questionId);
    evaluations.push({
      questionId: evaluation.questionId,
      score: evaluation.score,
      strengths: evaluation.strengths.trim(),
      missing: evaluation.missing.trim(),
      sampleAnswer: evaluation.sampleAnswer.trim(),
    });
  }
  return { value: evaluations };
}

module.exports = {
  MAX_ANSWER_LENGTH,
  MAX_JOB_DESCRIPTION_LENGTH,
  MAX_TOTAL_ANSWER_LENGTH,
  OBJECT_ID_PATTERN,
  validateAnswerSubmission,
  validateGeminiEvaluations,
  validateGeminiQuestions,
  validateGenerateInput,
};
