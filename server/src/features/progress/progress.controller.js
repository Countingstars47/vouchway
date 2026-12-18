const User = require("../../models/User");
const Problem = require("../coding/models/Problem");
const { DIFFICULTIES } = require("../coding/constants");
const CodeSubmission = require("../code-runner/models/CodeSubmission");
const MockInterview = require("../mock-interviews/models/MockInterview");

// Coding Progress and the weekly leaderboard (Member 5, Module 3).
// Everything comes from Code Runner submissions and mock interview scorecards; nothing new is stored.
//   solved      a problem counts as solved after one accepted submission
//   streak      days in a row (Bangladesh time) with at least one accepted submission
//   leaderboard new problems solved each week; the week starts on Saturday (Bangladesh time)

const DAY = 24 * 60 * 60 * 1000;
const DHAKA_OFFSET = 6 * 60 * 60 * 1000; // Bangladesh is UTC+6 all year
const idOf = (value) => (value?._id ?? value)?.toString();

function serverError(response, action, error) {
  console.error(`Progress: ${action} failed.`, { name: error instanceof Error ? error.name : "UnknownError", code: error?.code });
  return response.status(500).json({ message: "Something went wrong. Please try again." });
}

// "2026-12-19" in Bangladesh time.
const dhakaDay = (date) => new Date(new Date(date).getTime() + DHAKA_OFFSET).toISOString().slice(0, 10);
const dayBefore = (day) => new Date(Date.parse(`${day}T00:00:00Z`) - DAY).toISOString().slice(0, 10);

// The Saturday 00:00 (Bangladesh time) that starts the week containing `now`.
function weekStart(now = new Date()) {
  const day = dhakaDay(now);
  const midnight = Date.parse(`${day}T00:00:00Z`) - DHAKA_OFFSET; // that day's 00:00 in Bangladesh
  const sinceSaturday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 1) % 7; // Sat 0, Sun 1, … Fri 6
  return new Date(midnight - sinceSaturday * DAY);
}

// The first accepted submission of each (seeker, problem) pair, oldest first.
async function firstSolves(filter = {}) {
  const accepted = await CodeSubmission.find({ ...filter, verdict: "accepted" })
    .select("user problem createdAt")
    .sort({ createdAt: 1 })
    .lean();
  const seen = new Set();
  const firsts = [];
  for (const submission of accepted) {
    const key = `${idOf(submission.user)}:${idOf(submission.problem)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    firsts.push({ user: idOf(submission.user), problem: idOf(submission.problem), at: new Date(submission.createdAt) });
  }
  return firsts;
}

// Current streak and longest streak from the days with an accepted submission.
// Today without one yet doesn't break the streak: it counts up to yesterday.
function streaks(days, now = new Date()) {
  const set = new Set(days);
  const today = dhakaDay(now);
  let day = set.has(today) ? today : dayBefore(today);
  let current = 0;
  while (set.has(day)) {
    current += 1;
    day = dayBefore(day);
  }
  let longest = 0;
  let run = 0;
  let previous = null;
  for (const value of [...set].sort()) {
    run = previous && dayBefore(value) === previous ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = value;
  }
  return { current, longest, solvedToday: set.has(today) };
}

// GET /api/progress   (job seekers: their own progress)
async function getProgress(request, response) {
  try {
    const me = request.user._id;
    const [firsts, total, accepted, acceptedDays, problems, interviews] = await Promise.all([
      firstSolves({ user: me }),
      CodeSubmission.countDocuments({ user: me }),
      CodeSubmission.countDocuments({ user: me, verdict: "accepted" }),
      CodeSubmission.find({ user: me, verdict: "accepted" }).select("createdAt").lean(),
      Problem.find({ deletedAt: null }).select("difficulty").lean(),
      MockInterview.find({ seeker: me, status: "completed", scorecard: { $exists: true } })
        .select("startsAt scorecard referrer problem")
        .populate("referrer", "fullName")
        .populate("problem", "title difficulty")
        .sort({ startsAt: 1 })
        .lean(),
    ]);

    // Solved at each difficulty, out of the problems in the bank now.
    const solvedIds = new Set(firsts.map((first) => first.problem));
    const byDifficulty = Object.fromEntries(DIFFICULTIES.map((level) => [level, { solved: 0, total: 0 }]));
    for (const problem of problems) {
      const entry = byDifficulty[problem.difficulty];
      if (!entry) continue;
      entry.total += 1;
      if (solvedIds.has(idOf(problem))) entry.solved += 1;
    }
    const solved = Object.values(byDifficulty).reduce((sum, entry) => sum + entry.solved, 0);

    return response.status(200).json({
      solved: { total: solved, byDifficulty },
      submissions: {
        total,
        accepted,
        // accepted submissions ÷ all submissions; null before the first submission
        acceptanceRate: total ? Math.round((accepted / total) * 1000) / 10 : null,
      },
      streak: streaks(acceptedDays.map((submission) => dhakaDay(submission.createdAt))),
      mockInterviews: interviews.map((interview) => ({
        _id: idOf(interview),
        date: interview.startsAt,
        average: interview.scorecard.average,
        problemSolving: interview.scorecard.problemSolving,
        codeQuality: interview.scorecard.codeQuality,
        communication: interview.scorecard.communication,
        wouldRefer: interview.scorecard.wouldRefer,
        referrer: interview.referrer?.fullName || "",
        problem: interview.problem?.title || "",
      })),
    });
  } catch (error) {
    return serverError(response, "progress", error);
  }
}

function rank(firsts, from, to) {
  const counts = new Map();
  for (const first of firsts) {
    if (first.at < from || first.at >= to) continue;
    const entry = counts.get(first.user) || { user: first.user, solved: 0, reachedAt: null };
    entry.solved += 1;
    entry.reachedAt = first.at; // firsts are oldest first, so this is when they reached the count
    counts.set(first.user, entry);
  }
  // Most new problems first; on a tie, whoever got there first.
  return [...counts.values()].sort((a, b) => b.solved - a.solved || a.reachedAt - b.reachedAt);
}

// GET /api/progress/leaderboard   this week's and last week's top 10 (anyone signed in)
async function getLeaderboard(request, response) {
  try {
    const now = new Date();
    const thisWeek = weekStart(now);
    const lastWeek = new Date(thisWeek.getTime() - 7 * DAY);
    const nextWeek = new Date(thisWeek.getTime() + 7 * DAY);
    const firsts = await firstSolves();
    const boards = { thisWeek: rank(firsts, thisWeek, nextWeek), lastWeek: rank(firsts, lastWeek, thisWeek) };

    const shownIds = [...new Set([...boards.thisWeek.slice(0, 10), ...boards.lastWeek.slice(0, 10)].map((entry) => entry.user))];
    const users = await User.find({ _id: { $in: shownIds }, role: "job_seeker", accountStatus: "active" })
      .select("fullName username headline")
      .lean();
    const byId = new Map(users.map((user) => [idOf(user), user]));
    const top = (list) =>
      list
        .filter((entry) => byId.has(entry.user))
        .slice(0, 10)
        .map((entry, index) => ({
          rank: index + 1,
          _id: entry.user,
          fullName: byId.get(entry.user).fullName,
          username: byId.get(entry.user).username,
          headline: byId.get(entry.user).headline || "",
          solved: entry.solved,
          isMe: entry.user === request.user._id,
        }));
    const mine = (list) => {
      const index = list.findIndex((entry) => entry.user === request.user._id);
      return index === -1 ? null : { rank: index + 1, solved: list[index].solved };
    };

    return response.status(200).json({
      thisWeek: { from: thisWeek, to: nextWeek, top: top(boards.thisWeek), me: mine(boards.thisWeek) },
      lastWeek: { from: lastWeek, to: thisWeek, top: top(boards.lastWeek), me: mine(boards.lastWeek) },
    });
  } catch (error) {
    return serverError(response, "leaderboard", error);
  }
}

module.exports = { dhakaDay, getLeaderboard, getProgress, streaks, weekStart };
