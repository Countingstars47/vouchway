const mongoose = require("mongoose");

const problemBookmarkSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", required: true },
  },
  { timestamps: true },
);

problemBookmarkSchema.index({ user: 1, problem: 1 }, { unique: true });
problemBookmarkSchema.index({ user: 1, createdAt: -1 });

module.exports =
  mongoose.models.ProblemBookmark || mongoose.model("ProblemBookmark", problemBookmarkSchema);
