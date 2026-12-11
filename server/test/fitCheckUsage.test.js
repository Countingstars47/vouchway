const test = require("node:test");
const assert = require("node:assert/strict");
const { DAILY_ANALYSIS_LIMIT } = require("../src/features/fit-check/constants");
const {
  DailyUsageLimitError,
  reserveDailyUsage,
} = require("../src/features/fit-check/services/dailyUsage.service");

function createAtomicUsageModel() {
  const records = new Map();
  return {
    records,
    async updateOne({ owner, day }, update) {
      const key = `${owner}:${day}`;
      if (!records.has(key)) records.set(key, { owner, day, used: update.$setOnInsert.used });
    },
    async findOneAndUpdate(filter, update) {
      const key = `${filter.owner}:${filter.day}`;
      const record = records.get(key);
      if (!record || record.used >= filter.used.$lt) return null;
      record.used += update.$inc.used;
      return { ...record };
    },
  };
}

test("daily reservations are limited atomically during concurrent requests", async () => {
  const UsageModel = createAtomicUsageModel();
  const attempts = await Promise.allSettled(
    Array.from({ length: 25 }, () =>
      reserveDailyUsage(UsageModel, "user-1", new Date("2026-12-11T00:00:00Z")),
    ),
  );
  const successful = attempts.filter((attempt) => attempt.status === "fulfilled");
  const limited = attempts.filter((attempt) => attempt.status === "rejected");
  assert.equal(successful.length, DAILY_ANALYSIS_LIMIT);
  assert.equal(limited.length, 15);
  assert.ok(limited.every((attempt) => attempt.reason instanceof DailyUsageLimitError));
  assert.equal([...UsageModel.records.values()][0].used, DAILY_ANALYSIS_LIMIT);
});

test("daily reservation keys roll over at Dhaka midnight", async () => {
  const UsageModel = createAtomicUsageModel();
  await reserveDailyUsage(UsageModel, "user-1", new Date("2026-12-10T17:59:59.000Z"));
  await reserveDailyUsage(UsageModel, "user-1", new Date("2026-12-10T18:00:00.000Z"));
  assert.deepEqual([...UsageModel.records.keys()].sort(), [
    "user-1:2026-12-10",
    "user-1:2026-12-11",
  ]);
});
