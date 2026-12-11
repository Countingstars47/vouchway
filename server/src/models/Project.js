const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    problem: { type: String, required: true, trim: true, maxlength: 1000 },
    built: { type: String, required: true, trim: true, maxlength: 2000 },
    technologies: { type: [String], default: [] },
    role: { type: String, enum: ["solo", "team"], required: true },
    liveUrl: { type: String, trim: true, default: "" },
    codeUrl: { type: String, trim: true, default: "" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: false },
    isHidden: { type: Boolean, default: false },
    // "github" for projects created by GitHub Import (Module 2).
    source: { type: String, enum: ["manual", "github"], default: "manual" },
    // Only set for imported projects. Refresh updates these, never the seeker's text.
    github: {
      repo: { type: String, trim: true }, // "owner/name"
      stars: { type: Number, default: 0 },
      language: { type: String, trim: true, default: "" },
      pushedAt: { type: Date },
      syncedAt: { type: Date },
    },
  },
  { timestamps: true },
);

// A repository can only be imported once per seeker.
projectSchema.index(
  { user: 1, "github.repo": 1 },
  { unique: true, partialFilterExpression: { "github.repo": { $type: "string" } } },
);

module.exports = mongoose.model("Project", projectSchema);
