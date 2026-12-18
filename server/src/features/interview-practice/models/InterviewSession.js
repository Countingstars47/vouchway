const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, maxlength: 36 },
    category: { type: String, enum: ["technical", "behavioral"], required: true },
    question: { type: String, required: true, trim: true, maxlength: 600 },
  },
  { _id: false },
);

const answerSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, maxlength: 36 },
    answer: { type: String, trim: true, maxlength: 3000, default: "" },
  },
  { _id: false },
);

const evaluationSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, maxlength: 36 },
    score: { type: Number, required: true, min: 0, max: 10 },
    strengths: { type: String, required: true, trim: true, maxlength: 2000 },
    missing: { type: String, required: true, trim: true, maxlength: 2000 },
    sampleAnswer: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { _id: false },
);

const interviewSessionSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    resume: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resume",
      required: true,
    },
    resumeTitle: { type: String, required: true, trim: true, maxlength: 120 },
    jobTitle: { type: String, trim: true, maxlength: 120, default: "" },
    jobDescription: { type: String, required: true, maxlength: 20000, select: false },
    resumeContext: { type: mongoose.Schema.Types.Mixed, required: true, select: false },
    questions: {
      type: [questionSchema],
      required: true,
      validate: {
        validator(questions) {
          return questions.length === 8 &&
            questions.filter(({ category }) => category === "technical").length === 5 &&
            questions.filter(({ category }) => category === "behavioral").length === 3;
        },
        message: "An interview must have five technical and three behavioral questions.",
      },
    },
    answers: { type: [answerSchema], default: [] },
    evaluations: { type: [evaluationSchema], default: [] },
    status: {
      type: String,
      enum: ["in_progress", "evaluating", "completed"],
      default: "in_progress",
      required: true,
      index: true,
    },
    totalScore: { type: Number, min: 0, max: 80, default: null },
    percentage: { type: Number, min: 0, max: 100, default: null },
    averageScore: { type: Number, min: 0, max: 10, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

interviewSessionSchema.index({ owner: 1, createdAt: -1 });

module.exports =
  mongoose.models.InterviewSession ||
  mongoose.model("InterviewSession", interviewSessionSchema);
