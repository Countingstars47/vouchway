const mongoose = require("mongoose");
const { DIFFICULTIES, TOPICS } = require("../constants");

// What everyone can see. Hidden test cases live in ProblemTestSet, a separate
// collection that no job-seeker route ever reads, so they cannot leak by accident.
const sampleSchema = new mongoose.Schema(
  {
    input: { type: String, default: "" },
    output: { type: String, required: true },
    explanation: { type: String, trim: true },
  },
  { _id: false },
);

const problemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    // Stable, readable link (/problems/longest-unique-substring). Not changed on rename.
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, maxlength: 10000 },
    difficulty: { type: String, enum: DIFFICULTIES, required: true },
    difficultyRank: { type: Number, required: true, min: 1, max: 3 },
    topics: {
      type: [{ type: String, enum: TOPICS }],
      validate: [(topics) => topics.length >= 1 && topics.length <= 5, "Choose 1 to 5 topics."],
    },
    timeLimit: { type: Number, required: true, min: 1, max: 5, default: 2 },
    samples: {
      type: [sampleSchema],
      validate: [(samples) => samples.length >= 1 && samples.length <= 2, "Add one or two samples."],
    },
    hiddenTestCount: { type: Number, required: true, min: 1, max: 10 },
    company: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Bumped on every edit; the Code Runner records which version it graded.
    version: { type: Number, required: true, default: 1 },
    bookmarkCount: { type: Number, required: true, default: 0, min: 0 },
    // The version whose tests the author's own solution passed ("Tested by author").
    // An edit bumps `version`, so the badge disappears until the author tests again.
    testedVersion: { type: Number, default: null },
    // Soft delete: keeps the record for submissions that point to it later.
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

problemSchema.index({ deletedAt: 1, createdAt: -1 });
problemSchema.index({ company: 1, deletedAt: 1 });
problemSchema.index({ author: 1, deletedAt: 1 });
problemSchema.index({ topics: 1 });

module.exports = mongoose.models.Problem || mongoose.model("Problem", problemSchema);
