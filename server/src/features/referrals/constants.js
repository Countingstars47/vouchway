// Referral Request Builder (Member 4): limits from Assignment 1.

const LIMITS = {
  maxWaiting: 5, // requests waiting for an answer at the same time
  maxWaitingPerCompany: 1, // also guaranteed by the unique index in models/ReferralRequest.js
  answerWords: 100, // "Why this job?" and "One achievement that fits this job"
  resumeBytes: 2 * 1024 * 1024, // 2 MB
  jobTitleMax: 120,
  jobDescriptionMax: 5000,
  urlMax: 500,
  responseMax: 500, // referrer's note when accepting, or reason when declining
  declineReasonMin: 10,
};

// Statuses used now (draft, sent) and by the Referrer Inbox in Module 2.
const STATUSES = ["draft", "sent", "accepted", "declined", "expired"];

module.exports = { LIMITS, STATUSES };
