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
  referralIdMax: 100, // the ID the company's referral system gave, if any
  decisionNoteMax: 500, // the referrer's feedback after deciding
};

// A request not answered within this many days is marked Expired.
const EXPIRY_DAYS = 7;

// How many requests a referrer takes each month (they choose; 5 by default).
const MONTHLY_LIMIT = { default: 5, min: 1, max: 20 };

// draft → sent → accepted | declined | expired; accepted → referred | not_referred (Module 3).
const STATUSES = ["draft", "sent", "accepted", "declined", "expired", "referred", "not_referred"];
// Accepted requests, whether or not the referrer has recorded what happened yet.
const ACCEPTED_STATUSES = ["accepted", "referred", "not_referred"];

// Quick reasons a referrer can pick when declining.
const DECLINE_REASONS = {
  not_hiring: "Not hiring for this job",
  not_my_team: "Not my team",
  role_filled: "The job is already filled",
  needs_experience: "Needs more experience for this job",
  profile_mismatch: "Profile doesn't match the job",
  other: "Other",
};

// Module 3: how the referrer referred the seeker.
const REFERRAL_METHODS = {
  company_portal: "Company referral website",
  cv_to_hr: "Sent CV to HR",
  hiring_manager: "Sent to the hiring manager",
};

// Module 3: why the referrer didn't refer them, so the seeker can learn from it.
const NOT_REFERRED_REASONS = {
  needs_skill: "Needs more experience with a key skill for this job",
  needs_experience: "Needs more work experience",
  resume: "Resume needs work for this job",
  job_filled: "The job is already filled",
  hiring_paused: "Hiring for this job is paused",
  requirement: "Doesn't meet a requirement of the job",
  other: "Other",
};

// Module 3: the seeker's own updates after being referred, in order of progress.
const RESULTS = {
  interviewing: "Interviewing",
  offer: "Offer",
  hired: "Hired",
  not_selected: "Not selected",
};
// interviewing < offer < hired: an offer means there was an interview, a hire means an offer.
const RESULT_STAGE = { interviewing: 1, offer: 2, hired: 3, not_selected: 0 };

module.exports = {
  ACCEPTED_STATUSES,
  DECLINE_REASONS,
  EXPIRY_DAYS,
  LIMITS,
  MONTHLY_LIMIT,
  NOT_REFERRED_REASONS,
  REFERRAL_METHODS,
  RESULTS,
  RESULT_STAGE,
  STATUSES,
};
