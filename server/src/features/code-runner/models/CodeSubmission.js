const mongoose = require("mongoose");
const { LANGUAGES, VERDICTS } = require("../constants");

// One "Submit": the code, and how it did on every hidden test. Never stores hidden inputs,
// expected outputs or the program's output on them. Only the submitter can read it.
const testResultSchema = new mongoose.Schema(
  {
    verdict: { type: String, enum: VERDICTS, required: true },
    timeMs: { type: Number, default: null },
    memoryKb: { type: Number, default: null },
  },
  { _id: false },
);

const codeSubmissionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    problem: { type: mongoose.Schema.Types.ObjectId, ref: "Problem", required: true },
    // The problem version graded against, so later edits never change old results.
    problemVersion: { type: Number, required: true },
    language: { type: String, enum: Object.keys(LANGUAGES), required: true },
    code: { type: String, required: true, maxlength: 70000 },
    // sha256 of language + code: finds an identical earlier submission without comparing whole files.
    codeHash: { type: String, required: true },
    verdict: { type: String, enum: VERDICTS.filter((verdict) => verdict !== "not_run"), required: true },
    passed: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 1 },
    tests: { type: [testResultSchema], default: [] },
    maxTimeMs: { type: Number, default: null },
    maxMemoryKb: { type: Number, default: null },
    compileError: { type: String, default: "", maxlength: 5000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

codeSubmissionSchema.index({ user: 1, createdAt: -1 });
codeSubmissionSchema.index({ user: 1, problem: 1, createdAt: -1 });
codeSubmissionSchema.index({ problem: 1, verdict: 1 });
codeSubmissionSchema.index({ user: 1, problem: 1, codeHash: 1 });

module.exports = mongoose.models.CodeSubmission || mongoose.model("CodeSubmission", codeSubmissionSchema);
