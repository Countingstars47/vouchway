const mongoose = require("mongoose");

const fitCheckUsageSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    used: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

fitCheckUsageSchema.index({ owner: 1, day: 1 }, { unique: true });

module.exports =
  mongoose.models.FitCheckUsage ||
  mongoose.model("FitCheckUsage", fitCheckUsageSchema);
