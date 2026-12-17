const mongoose = require("mongoose");

// How many vouches a referrer has given in one month.
const vouchQuotaSchema = new mongoose.Schema({
  referrer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  month: { type: String, required: true }, // "2026-12" (Dhaka time)
  count: { type: Number, default: 0 },
});

vouchQuotaSchema.index({ referrer: 1, month: 1 }, { unique: true });

module.exports = mongoose.model("VouchQuota", vouchQuotaSchema);
