const mongoose = require("mongoose");

const evidenceSchema = new mongoose.Schema(
  {
    text: { type: String, trim: true, required: true, maxlength: 1000 },
    evidence: { type: String, trim: true, required: true, maxlength: 1000 },
  },
  { _id: false },
);

const gapSchema = new mongoose.Schema(
  {
    skill: { type: String, trim: true, required: true, maxlength: 1000 },
    reason: { type: String, trim: true, required: true, maxlength: 1000 },
  },
  { _id: false },
);

const weaknessSchema = new mongoose.Schema(
  {
    area: { type: String, trim: true, required: true, maxlength: 1000 },
    evidence: { type: String, trim: true, required: true, maxlength: 1000 },
  },
  { _id: false },
);

const coachTargetSchema = new mongoose.Schema(
  {
    section: {
      type: String,
      enum: ["summary", "workExperience", "projects", "education", "achievements"],
      required: true,
    },
    index: { type: Number, min: 0, default: null },
    field: {
      type: String,
      enum: ["summary", "responsibilities", "description"],
      required: true,
    },
  },
  { _id: false },
);

const coachSuggestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, maxlength: 36 },
    target: { type: coachTargetSchema, required: true },
    originalText: { type: String, required: true, maxlength: 5000 },
    suggestedText: { type: String, required: true, maxlength: 5000 },
    reason: { type: String, required: true, maxlength: 600 },
    sourceEvidence: { type: String, required: true, maxlength: 5000 },
  },
  { _id: false },
);

const coachSaveSchema = new mongoose.Schema(
  {
    requestHash: { type: String, required: true, minlength: 64, maxlength: 64 },
    resumeId: { type: mongoose.Schema.Types.ObjectId, ref: "Resume", required: true },
    status: { type: String, enum: ["saving", "saved"], required: true },
    savedAt: { type: Date, default: null },
  },
  { _id: false },
);

const fitCheckReportSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    resume: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Resume",
      required: true,
    },
    resumeTitle: { type: String, required: true, maxlength: 120 },
    resumeContentHash: { type: String, required: true, minlength: 64, maxlength: 64 },
    resumeSnapshotHash: { type: String, default: null, minlength: 64, maxlength: 64 },
    jobDescriptionHash: { type: String, required: true, minlength: 64, maxlength: 64 },
    jobDescription: { type: String, required: true, maxlength: 20000 },
    status: { type: String, enum: ["processing", "completed"], default: "processing", required: true },
    processingStartedAt: { type: Date, required: true, default: Date.now },
    scores: {
      skills: { type: Number, min: 0, max: 40, required: true, default: 0 },
      experience: { type: Number, min: 0, max: 30, required: true, default: 0 },
      projects: { type: Number, min: 0, max: 20, required: true, default: 0 },
      education: { type: Number, min: 0, max: 10, required: true, default: 0 },
      total: { type: Number, min: 0, max: 100, required: true, default: 0 },
    },
    strengths: { type: [evidenceSchema], default: [] },
    skillGaps: { type: [gapSchema], default: [] },
    weaknesses: { type: [weaknessSchema], default: [] },
    missingKeywords: { type: [String], default: [] },
    coachSuggestions: { type: [coachSuggestionSchema], default: [] },
    coachSave: { type: coachSaveSchema, default: undefined },
    shareTokenHash: { type: String, default: null, select: false },
    shareCreatedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

fitCheckReportSchema.index(
  { owner: 1, resume: 1, resumeContentHash: 1, jobDescriptionHash: 1 },
  { unique: true },
);
fitCheckReportSchema.index({ owner: 1, createdAt: -1 });
fitCheckReportSchema.index(
  { shareTokenHash: 1 },
  { unique: true, partialFilterExpression: { shareTokenHash: { $type: "string" } } },
);

module.exports =
  mongoose.models.FitCheckReport ||
  mongoose.model("FitCheckReport", fitCheckReportSchema);
