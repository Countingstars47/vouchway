const mongoose = require("mongoose");
const { STATUSES } = require("../constants");

// A referral packet from a job seeker to one verified referrer.
// Drafts may be incomplete; a request must be complete to be sent.
const referralRequestSchema = new mongoose.Schema(
  {
    seeker: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    company: { type: mongoose.Schema.Types.ObjectId, ref: "Company" },
    referrer: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    jobTitle: { type: String, trim: true, maxlength: 120 },
    jobDescription: { type: String, maxlength: 5000 },
    jobLink: { type: String, trim: true, maxlength: 500 },
    resume: { type: mongoose.Schema.Types.ObjectId, ref: "ReferralResume" },
    projectLink: { type: String, trim: true, maxlength: 500 },
    earliestStartDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ }, // date only, YYYY-MM-DD
    whyThisJob: { type: String, maxlength: 1200 },
    achievement: { type: String, maxlength: 1200 },
    status: { type: String, enum: STATUSES, default: "draft", required: true },
    sentAt: { type: Date },
    emailStatus: { type: String, enum: ["sent", "skipped", "failed"] },
    copiedFrom: { type: mongoose.Schema.Types.ObjectId, ref: "ReferralRequest" },
    // the referrer's answer (Referrer Inbox)
    answeredAt: { type: Date },
    responseMessage: { type: String, maxlength: 500 }, // reason when declined, optional note when accepted
  },
  { timestamps: true },
);

referralRequestSchema.index({ seeker: 1, updatedAt: -1 });
referralRequestSchema.index({ seeker: 1, status: 1 });
referralRequestSchema.index({ referrer: 1, status: 1, sentAt: -1 }); // the referrer's inbox
// The database itself allows only one waiting request per seeker per company.
referralRequestSchema.index(
  { seeker: 1, company: 1 },
  { unique: true, partialFilterExpression: { status: "sent" }, name: "one_waiting_request_per_company" },
);

module.exports =
  mongoose.models.ReferralRequest || mongoose.model("ReferralRequest", referralRequestSchema);
