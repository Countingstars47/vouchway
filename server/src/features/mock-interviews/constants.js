// Live Mock Interview Room and Scorecards (Member 5, Module 3).

const DURATIONS = [30, 45, 60]; // minutes
const JOIN_EARLY_MINUTES = 5; // both people can join this long before the start

const LIMITS = {
  roomRuns: 30, // Run clicks per interview, shared by both people (not the seeker's daily runs)
  startMinMinutes: 5, // an interview starts at least this far ahead, so the seeker can answer
  startMaxDays: 60,
  callLinkMax: 300,
  messageMax: 300, // a note when declining or cancelling
  chatMax: 500, // one chat message
  chatKept: 300, // messages saved per interview
  noteMin: 10, // the scorecard's note on what to improve
  noteMax: 1000,
  scorecardDays: 7, // the referrer fills in the scorecard within this many days
  searchMin: 2,
  searchMax: 60,
};

// invited → accepted → completed | missed     invited → declined | expired     invited/accepted → cancelled
const STATUSES = ["invited", "accepted", "declined", "cancelled", "expired", "completed", "missed"];

// Scorecard marks, 1 to 5, shown with words.
const MARKS = { 1: "Poor", 2: "Fair", 3: "Good", 4: "Very good", 5: "Excellent" };
const MARK_FIELDS = ["problemSolving", "codeQuality", "communication"];

module.exports = { DURATIONS, JOIN_EARLY_MINUTES, LIMITS, MARKS, MARK_FIELDS, STATUSES };
