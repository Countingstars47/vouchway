const mongoose = require("mongoose");

// How many requests a referrer has received in one month (YYYY-MM, Bangladesh time).
// Raised with a conditional $inc when a request is sent, so the monthly limit holds
// even when two seekers send at the same moment.
const referrerMonthlyCountSchema = new mongoose.Schema(
  {
    referrer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    count: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

referrerMonthlyCountSchema.index({ referrer: 1, month: 1 }, { unique: true });

module.exports =
  mongoose.models.ReferrerMonthlyCount || mongoose.model("ReferrerMonthlyCount", referrerMonthlyCountSchema);
