const mongoose = require("mongoose");

// A large hidden-test input or expected output, uploaded as a text file by the problem's
// author. Test sets point to these instead of holding megabytes inline. A file that is not
// attached to a problem (an abandoned upload, or one removed in an edit) expires after a day.
const problemTestFileSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", default: null },
    text: { type: String, default: "", select: false },
    bytes: { type: Number, required: true, min: 0 },
    lines: { type: Number, required: true, min: 0 },
    preview: { type: String, default: "" }, // the first few lines, for the editor
    expiresAt: { type: Date },
  },
  { timestamps: true },
);

problemTestFileSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
problemTestFileSchema.index({ owner: 1, problem: 1 });

module.exports =
  mongoose.models.ProblemTestFile || mongoose.model("ProblemTestFile", problemTestFileSchema);
