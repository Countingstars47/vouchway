const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Resume = require("../../models/Resume");
const InterviewSession = require("./models/InterviewSession");
const {
  validateAnswerSubmission,
  validateGenerateInput,
} = require("./validation");
const {
  cleanResumeForInterview,
  evaluateInterviewAnswers,
  generateInterviewQuestions,
  GeminiInterviewError,
} = require("./services/geminiInterview.service");

function logInterviewError(operation, error) {
  console.error(`AI Interview Practice ${operation} failed.`, {
    name: error instanceof Error ? error.name : "UnknownError",
    code:
      typeof error?.code === "string" || Number.isInteger(error?.code)
        ? error.code
        : undefined,
  });
}

function respondError(response, operation, error) {
  if (error instanceof GeminiInterviewError) {
    if (error.status >= 500) logInterviewError(operation, error);
    return response.status(error.status).json({ message: error.message });
  }
  logInterviewError(operation, error);
  return response.status(500).json({
    message: "Unable to complete AI Interview Practice. Please try again.",
  });
}

function formatSession(session) {
  return {
    _id: session._id.toString(),
    resumeTitle: session.resumeTitle,
    jobTitle: session.jobTitle || "",
    questions: session.questions,
    answers: session.answers || [],
    evaluations: session.evaluations || [],
    status: session.status,
    totalScore: session.totalScore,
    percentage: session.percentage,
    averageScore: session.averageScore,
    createdAt: session.createdAt,
    completedAt: session.completedAt,
  };
}

async function listResumes(request, response) {
  try {
    const resumes = await Resume.find({ owner: request.user._id })
      .select("title updatedAt")
      .sort({ updatedAt: -1 })
      .lean();
    response.set("Cache-Control", "private, no-store");
    return response.status(200).json({
      resumes: resumes.map(({ _id, title, updatedAt }) => ({
        _id: _id.toString(),
        title,
        updatedAt,
      })),
    });
  } catch (error) {
    return respondError(response, "resume list", error);
  }
}

async function generateSession(request, response) {
  const input = validateGenerateInput(request.body);
  if (input.error) {
    return response.status(400).json({ message: input.error });
  }
  try {
    const resume = await Resume.findOne({
      _id: input.value.resumeId,
      owner: request.user._id,
    }).lean();
    if (!resume) {
      return response.status(404).json({ message: "Saved resume not found." });
    }

    const resumeContext = cleanResumeForInterview(resume);
    const generatedQuestions = await generateInterviewQuestions({
      resume: resumeContext,
      jobDescription: input.value.jobDescription,
      jobTitle: input.value.jobTitle,
    });
    const questions = generatedQuestions.map((question) => ({
      ...question,
      id: crypto.randomUUID(),
    }));
    const session = await InterviewSession.create({
      owner: request.user._id,
      resume: resume._id,
      resumeTitle: resume.title,
      jobTitle: input.value.jobTitle,
      jobDescription: input.value.jobDescription,
      resumeContext,
      questions,
    });
    response.set("Cache-Control", "private, no-store");
    return response.status(201).json({ session: formatSession(session) });
  } catch (error) {
    return respondError(response, "question generation", error);
  }
}

async function listSessions(request, response) {
  try {
    const [result = {}] = await InterviewSession.aggregate([
      { $match: { owner: new mongoose.Types.ObjectId(request.user._id), status: "completed" } },
      {
        $facet: {
          history: [
            { $sort: { createdAt: -1 } },
            { $limit: 50 },
            {
              $project: {
                resumeTitle: 1,
                jobTitle: 1,
                totalScore: 1,
                percentage: 1,
                averageScore: 1,
                createdAt: 1,
              },
            },
          ],
          statistics: [
            {
              $group: {
                _id: null,
                completedCount: { $sum: 1 },
                averageScore: { $avg: "$averageScore" },
                highestScore: { $max: "$totalScore" },
              },
            },
          ],
          recent: [
            { $sort: { createdAt: -1 } },
            { $limit: 12 },
            { $sort: { createdAt: 1 } },
            {
              $project: {
                averageScore: 1,
                totalScore: 1,
                createdAt: 1,
              },
            },
          ],
        },
      },
    ]);
    const statistics = result.statistics?.[0] || {};
    response.set("Cache-Control", "private, no-store");
    return response.status(200).json({
      sessions: (result.history || []).map((session) => ({
        _id: session._id.toString(),
        resumeTitle: session.resumeTitle,
        jobTitle: session.jobTitle || "",
        totalScore: session.totalScore,
        percentage: session.percentage,
        averageScore: session.averageScore,
        createdAt: session.createdAt,
      })),
      metrics: {
        completedCount: statistics.completedCount || 0,
        averageScore: statistics.averageScore || 0,
        highestScore: statistics.highestScore || 0,
        recent: (result.recent || []).map((session) => ({
          averageScore: session.averageScore,
          totalScore: session.totalScore,
          createdAt: session.createdAt,
        })),
      },
    });
  } catch (error) {
    return respondError(response, "history", error);
  }
}

async function getSession(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(404).json({ message: "Interview session not found." });
  }
  try {
    const session = await InterviewSession.findOne({
      _id: request.params.id,
      owner: request.user._id,
    }).lean();
    if (!session) {
      return response.status(404).json({ message: "Interview session not found." });
    }
    response.set("Cache-Control", "private, no-store");
    return response.status(200).json({ session: formatSession(session) });
  } catch (error) {
    return respondError(response, "report retrieval", error);
  }
}

async function submitAnswers(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return response.status(404).json({ message: "Interview session not found." });
  }
  try {
    const session = await InterviewSession.findOne({
      _id: request.params.id,
      owner: request.user._id,
    }).select("+jobDescription +resumeContext");
    if (!session) {
      return response.status(404).json({ message: "Interview session not found." });
    }
    if (session.status === "completed") {
      return response.status(409).json({ message: "This interview has already been submitted." });
    }
    if (session.status !== "in_progress") {
      return response.status(409).json({
        message: "This interview is already being evaluated. Please try again shortly.",
      });
    }
    const input = validateAnswerSubmission(request.body, session.questions);
    if (input.error) {
      return response.status(400).json({ message: input.error });
    }
    const claimedSession = await InterviewSession.findOneAndUpdate(
      { _id: session._id, owner: request.user._id, status: "in_progress" },
      { $set: { status: "evaluating", answers: input.value } },
      { new: true },
    ).select("+jobDescription +resumeContext");
    if (!claimedSession) {
      return response.status(409).json({
        message: "This interview is already being evaluated. Please try again shortly.",
      });
    }

    try {
      const evaluatedAnswers = await evaluateInterviewAnswers({
        resumeContext: claimedSession.resumeContext,
        jobDescription: claimedSession.jobDescription,
        questions: claimedSession.questions,
        answers: input.value,
      });
      const evaluatedById = new Map(
        evaluatedAnswers.map((evaluation) => [evaluation.questionId, evaluation]),
      );
      const evaluations = claimedSession.questions.map((question) => {
        const evaluation = evaluatedById.get(question.id);
        if (evaluation) return evaluation;
        return {
          questionId: question.id,
          score: 0,
          strengths: "No answer was provided.",
          missing: "This question was not answered.",
          sampleAnswer: "Answer the question directly, then support your response with a specific example from your own experience.",
        };
      });
      const totalScore = evaluations.reduce((total, evaluation) => total + evaluation.score, 0);
      const completedSession = await InterviewSession.findOneAndUpdate(
        { _id: claimedSession._id, owner: request.user._id, status: "evaluating" },
        {
          $set: {
            status: "completed",
            evaluations,
            totalScore,
            percentage: Math.round((totalScore / 80) * 1000) / 10,
            averageScore: Math.round((totalScore / 8) * 10) / 10,
            completedAt: new Date(),
          },
        },
        { new: true, runValidators: true },
      );
      if (!completedSession) {
        await InterviewSession.updateOne(
          { _id: claimedSession._id, owner: request.user._id, status: "evaluating" },
          { $set: { status: "in_progress" } },
        );
        return response.status(409).json({ message: "This interview could not be completed. Please reload and try again." });
      }
      response.set("Cache-Control", "private, no-store");
      return response.status(200).json({ session: formatSession(completedSession) });
    } catch (error) {
      await InterviewSession.updateOne(
        { _id: claimedSession._id, owner: request.user._id, status: "evaluating" },
        { $set: { status: "in_progress" } },
      );
      throw error;
    }
  } catch (error) {
    return respondError(response, "answer evaluation", error);
  }
}

module.exports = {
  generateSession,
  getSession,
  listResumes,
  listSessions,
  submitAnswers,
};
