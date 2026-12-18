const mongoose = require("mongoose");
const { MONTHLY_LIMIT } = require("../constants");

// A referrer's own settings for the Referrer Inbox (kept apart from the shared User model).
const referrerSettingsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    // How many requests they take per month. Once reached, they are hidden from the Builder.
    monthlyLimit: {
      type: Number,
      default: MONTHLY_LIMIT.default,
      min: MONTHLY_LIMIT.min,
      max: MONTHLY_LIMIT.max,
      validate: Number.isInteger,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.models.ReferrerSettings || mongoose.model("ReferrerSettings", referrerSettingsSchema);
