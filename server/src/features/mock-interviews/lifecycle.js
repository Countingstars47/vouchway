const MockInterview = require("./models/MockInterview");
const { JOIN_EARLY_MINUTES, LIMITS } = require("./constants");

// Times and status changes that happen by themselves (no background job: they are applied
// whenever interviews are read, and by the live room's own timer when it is open).

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const opensAt = (interview) => new Date(new Date(interview.startsAt).getTime() - JOIN_EARLY_MINUTES * MINUTE);

// Both people can be in the room from 5 minutes before the start until it ends.
function isOpen(interview, now = new Date()) {
  return (
    interview.status === "accepted" &&
    now.getTime() >= opensAt(interview).getTime() &&
    now.getTime() < new Date(interview.endsAt).getTime()
  );
}

// The referrer fills in the scorecard within 7 days after a completed interview.
function scorecardDeadline(interview) {
  if (interview.status !== "completed" || !interview.endedAt) return null;
  return new Date(new Date(interview.endedAt).getTime() + LIMITS.scorecardDays * DAY);
}

// Closes an accepted interview: "completed" if both people joined, otherwise "missed".
// Only an interview that is still "accepted" changes, so the timer, "End interview" and a
// page load can't close it twice. Returns the new status, or null if it was already closed.
async function closeInterview(id, { endedAt = new Date(), early = false } = {}) {
  const interview = await MockInterview.findOne({ _id: id, status: "accepted" }).select("joined").lean();
  if (!interview) return null;
  const status = interview.joined?.referrer && interview.joined?.seeker ? "completed" : "missed";
  const result = await MockInterview.updateOne(
    { _id: id, status: "accepted" },
    { $set: { status, endedAt, endedEarly: early } },
  );
  return result.modifiedCount === 1 ? status : null;
}

// Brings statuses up to date for some interviews (e.g. { seeker: id }):
//   an invitation nobody accepted by the start time expires;
//   an accepted interview whose time is over is closed (completed or missed).
async function settle(scope = {}) {
  const now = new Date();
  await MockInterview.updateMany({ ...scope, status: "invited", startsAt: { $lte: now } }, { $set: { status: "expired" } });
  const over = await MockInterview.find({ ...scope, status: "accepted", endsAt: { $lte: now } })
    .select("_id endsAt")
    .limit(200)
    .lean();
  for (const interview of over) await closeInterview(interview._id, { endedAt: interview.endsAt });
}

// "Sat 20 Dec, 7:30 pm" in Bangladesh time, for emails.
function formatWhen(date) {
  return new Date(date).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

module.exports = { DAY, MINUTE, closeInterview, formatWhen, isOpen, opensAt, scorecardDeadline, settle };
