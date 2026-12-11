const mongoose = require("mongoose");

// Hidden test cases for one problem. Only the problem's author can read them
// through the API; the Code Runner reads them on the server only.
// A test's input and expected output are either typed (input/output) or uploaded
// text files (inputFile/outputFile, see ProblemTestFile) for large tests.
const testSchema = new mongoose.Schema(
  {
    input: { type: String, default: "" },
    output: { type: String, default: "" },
    inputFile: { type: mongoose.Schema.Types.ObjectId, ref: "ProblemTestFile" },
    outputFile: { type: mongoose.Schema.Types.ObjectId, ref: "ProblemTestFile" },
  },
  { _id: false },
);

const problemTestSetSchema = new mongoose.Schema(
  {
    problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", required: true, unique: true },
    version: { type: Number, required: true },
    tests: {
      type: [testSchema],
      validate: [
        (tests) =>
          tests.length >= 1 && tests.length <= 10 && tests.every((test) => test.output || test.outputFile),
        "Add 1 to 10 hidden tests, each with an expected output.",
      ],
    },
  },
  { timestamps: true },
);

module.exports =
  mongoose.models.ProblemTestSet || mongoose.model("ProblemTestSet", problemTestSetSchema);
