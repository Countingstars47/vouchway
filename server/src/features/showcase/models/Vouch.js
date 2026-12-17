const mongoose = require("mongoose");

const RELATIONSHIPS = ["worked_together", "mentored", "reviewed_project"];
const LIMITS = {
  maxPending: 3, // requests a seeker can have waiting at the same time
  maxPerMonth: 10, // vouches a referrer can give in one month
  recommendationMax: 300,
  skillMax: 60,
};

const vouchSchema = new mongoose.Schema(
  {
    seeker: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    referrer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    subjectType: { type: String, enum: ["project", "skill"], required: true },
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project" },
    // Project title or skill name as it was when the seeker asked.
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    status: { type: String, enum: ["pending", "accepted", "declined"], default: "pending" },
    // Set only while pending: 0, 1 or 2. The unique index below enforces the limit of 3.
    pendingSlot: { type: Number },
    // Set only while pending: the project id or skill name, so one request cannot be sent twice.
    pendingSubject: { type: String },
    relationship: { type: String, enum: RELATIONSHIPS },
    recommendation: { type: String, trim: true, maxlength: LIMITS.recommendationMax },
    // The referrer's company when they accepted, shown in the "Verified employee" badge.
    companyName: { type: String, trim: true },
    isHidden: { type: Boolean, default: false },
    respondedAt: { type: Date },
  },
  { timestamps: true },
);

vouchSchema.index(
  { seeker: 1, pendingSlot: 1 },
  { unique: true, partialFilterExpression: { pendingSlot: { $type: "number" } } },
);

vouchSchema.index(
  { seeker: 1, referrer: 1, pendingSubject: 1 },
  { unique: true, partialFilterExpression: { pendingSubject: { $type: "string" } } },
);

module.exports = mongoose.model("Vouch", vouchSchema);
module.exports.RELATIONSHIPS = RELATIONSHIPS;
module.exports.LIMITS = LIMITS;
