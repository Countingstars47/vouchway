const { DAILY_ANALYSIS_LIMIT } = require("../constants");
const { dhakaDateKey } = require("../validation");

class DailyUsageLimitError extends Error {
  constructor() {
    super("You have reached the daily AI Fit Check limit. Try again tomorrow.");
    this.name = "DailyUsageLimitError";
    this.status = 429;
  }
}

function isDuplicateKeyError(error) {
  return error?.code === 11000;
}

async function reserveDailyUsage(UsageModel, owner, now = new Date()) {
  const day = dhakaDateKey(now);
  try {
    await UsageModel.updateOne(
      { owner, day },
      { $setOnInsert: { owner, day, used: 0 } },
      { upsert: true },
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }

  const usage = await UsageModel.findOneAndUpdate(
    { owner, day, used: { $lt: DAILY_ANALYSIS_LIMIT } },
    { $inc: { used: 1 } },
    { new: true },
  );
  if (!usage) throw new DailyUsageLimitError();
  return { day, used: usage.used, remaining: DAILY_ANALYSIS_LIMIT - usage.used };
}

module.exports = { DailyUsageLimitError, reserveDailyUsage };
