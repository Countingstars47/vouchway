const mongoose = require("mongoose");
const { DECLINE_REASONS, LIMITS, NOT_REFERRED_REASONS, REFERRAL_METHODS, RESULTS, STATUSES } = require("../constants");

// Module 3: what the referrer did after accepting.
const decisionSchema = new mongoose.Schema(
  {
    outcome: { type: String, enum: ["referred", "not_referred"], required: true },
    method: { type: String, enum: Object.keys(REFERRAL_METHODS) }, // when referred
    referralId: { type: String, trim: true, maxlength: LIMITS.referralIdMax }, // when referred, if they have one
    reason: { type: String, enum: Object.keys(NOT_REFERRED_REASONS) }, // when not referred
    note: { type: String, maxlength: LIMITS.decisionNoteMax },
    decidedAt: { type: Date, required: true },
  },
  { _id: false },
);

// Module 3: the seeker's updates after being referred (Interviewing, Offer, Hired, Not selected).
const resultSchema = new mongoose.Schema(
  {
    result: { type: String, enum: Object.keys(RESULTS), required: true },
    at: { type: Date, required: true },
  },
  { _id: false },
);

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
    // Sent again to another referrer after this one declined or let it expire.
    resentFrom: { type: mongoose.Schema.Types.ObjectId, ref: "ReferralRequest" },
    // the referrer's answer (Referrer Inbox)
    answeredAt: { type: Date },
    declineReason: { type: String, enum: Object.keys(DECLINE_REASONS) },
    responseMessage: { type: String, maxlength: 500 }, // the referrer's optional note (accept or decline)
    expiredAt: { type: Date }, // not answered within EXPIRY_DAYS of sentAt
    // Referral Decision & Feedback, Application Tracker (Module 3)
    decision: { type: decisionSchema, default: undefined },
    result: { type: String, enum: Object.keys(RESULTS) }, // the latest of resultHistory
    resultHistory: { type: [resultSchema], default: undefined },
  },
  { timestamps: true },
);

referralRequestSchema.index({ seeker: 1, updatedAt: -1 });
referralRequestSchema.index({ seeker: 1, status: 1 });
referralRequestSchema.index({ referrer: 1, status: 1, sentAt: -1 }); // the referrer's inbox
referralRequestSchema.index({ status: 1, sentAt: 1 }); // finding requests to expire
// The database itself allows only one waiting request per seeker per company.
referralRequestSchema.index(
  { seeker: 1, company: 1 },
  { unique: true, partialFilterExpression: { status: "sent" }, name: "one_waiting_request_per_company" },
);

module.exports =
  mongoose.models.ReferralRequest || mongoose.model("ReferralRequest", referralRequestSchema);
