const mongoose = require("mongoose");

// How many times a user ran code today (Asia/Dhaka date). One document per user per day;
// the counters are raised with a conditional $inc, so the daily limits hold even when
// several requests arrive at once.
const codeRunUsageSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    day: { type: String, required: true }, // YYYY-MM-DD
    runs: { type: Number, default: 0, min: 0 },
    submits: { type: Number, default: 0, min: 0 },
    authorTests: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

codeRunUsageSchema.index({ user: 1, day: 1 }, { unique: true });

module.exports = mongoose.models.CodeRunUsage || mongoose.model("CodeRunUsage", codeRunUsageSchema);
