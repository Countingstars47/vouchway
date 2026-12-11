const CodeRunUsage = require("./models/CodeRunUsage");
const { LIMITS } = require("./constants");

// Daily limits (reset at midnight in Bangladesh) and one-run-at-a-time per user.

const MAX = { runs: LIMITS.runsPerDay, submits: LIMITS.submitsPerDay, authorTests: LIMITS.authorTestsPerDay };

function todayInDhaka(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
}

async function usageOf(userId) {
  const usage = await CodeRunUsage.findOne({ user: userId, day: todayInDhaka() }).lean();
  return {
    runs: { used: usage?.runs || 0, max: MAX.runs },
    submits: { used: usage?.submits || 0, max: MAX.submits },
    authorTests: { used: usage?.authorTests || 0, max: MAX.authorTests },
  };
}

// Takes one from today's allowance. Returns the day it was counted on, or null when the
// limit is reached. The check and the increase are one database operation.
async function reserve(userId, kind) {
  const day = todayInDhaka();
  try {
    await CodeRunUsage.updateOne(
      { user: userId, day },
      { $setOnInsert: { runs: 0, submits: 0, authorTests: 0 } },
      { upsert: true },
    );
  } catch (error) {
    if (error?.code !== 11000) throw error; // another request created today's document first
  }
  const result = await CodeRunUsage.updateOne(
    { user: userId, day, [kind]: { $lt: MAX[kind] } },
    { $inc: { [kind]: 1 } },
  );
  return result.matchedCount === 1 ? day : null;
}

// Gives it back when the code never ran (the service failed or was busy).
async function release(userId, kind, day) {
  await CodeRunUsage.updateOne({ user: userId, day, [kind]: { $gt: 0 } }, { $inc: { [kind]: -1 } });
}

// One run, submit or test at a time per user, so a double click can't run (or count) twice.
// Kept in memory: VouchWay runs as a single server process.
const busy = new Set();
function lock(userId) {
  const key = String(userId);
  if (busy.has(key)) return null;
  busy.add(key);
  return () => busy.delete(key);
}

module.exports = { lock, release, reserve, todayInDhaka, usageOf };
