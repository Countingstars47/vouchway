// Referral Request Builder and Referrer Inbox (Member 4): limits from Assignment 1.

const LIMITS = {
  maxWaiting: 5, // requests waiting for an answer at the same time
  maxWaitingPerCompany: 1, // also guaranteed by the unique index in models/ReferralRequest.js
  answerWords: 100, // "Why this job?" and "One achievement that fits this job"
  resumeBytes: 2 * 1024 * 1024, // 2 MB
  jobTitleMax: 120,
  jobDescriptionMax: 5000,
  urlMax: 500,
  responseMax: 300, // the referrer's note when accepting or declining
  otherReasonMin: 10, // "Other" as a decline reason needs a short explanation
  searchMax: 80,
};

// A request not answered within this many days is marked Expired.
const EXPIRY_DAYS = 7;

// How many requests a referrer takes each month (they choose; 5 by default).
const MONTHLY_LIMIT = { default: 5, min: 1, max: 20 };

const STATUSES = ["draft", "sent", "accepted", "declined", "expired"];

// Quick reasons a referrer can pick when declining.
const DECLINE_REASONS = {
  not_hiring: "Not hiring for this job",
  not_my_team: "Not my team",
  role_filled: "The job is already filled",
  needs_experience: "Needs more experience for this job",
  profile_mismatch: "Profile doesn't match the job",
  other: "Other",
};

module.exports = { DECLINE_REASONS, EXPIRY_DAYS, LIMITS, MONTHLY_LIMIT, STATUSES };
