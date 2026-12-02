const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    // Owner key. Replace with `userId: ObjectId ref "User"` once the group's
    // auth/User model lands (see middleware/requireAuth.js).
    username: { type: String, required: true, lowercase: true, trim: true, index: true },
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
    // "manual" now; Module 2 (GitHub Import) will set "github".
    source: { type: String, enum: ["manual", "github"], default: "manual" },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Project", projectSchema);
