const mongoose = require("mongoose");

// Hidden test cases for one problem. Only the problem's author can read them
// through the API; the Code Runner (Module 2) will read them on the server only.
const testSchema = new mongoose.Schema(
  {
    input: { type: String, default: "" },
    output: { type: String, required: true },
  },
  { _id: false },
);

const problemTestSetSchema = new mongoose.Schema(
  {
    problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", required: true, unique: true },
    version: { type: Number, required: true },
    tests: {
      type: [testSchema],
      validate: [(tests) => tests.length >= 1 && tests.length <= 10, "Add 1 to 10 hidden tests."],
    },
  },
  { timestamps: true },
);

module.exports =
  mongoose.models.ProblemTestSet || mongoose.model("ProblemTestSet", problemTestSetSchema);
