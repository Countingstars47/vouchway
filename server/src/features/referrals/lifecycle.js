const ReferralRequest = require("./models/ReferralRequest");
const ReferrerMonthlyCount = require("./models/ReferrerMonthlyCount");
const ReferrerSettings = require("./models/ReferrerSettings");
const { EXPIRY_DAYS, MONTHLY_LIMIT } = require("./constants");

// Rules that change a request over time: the 7-day expiry, and each referrer's monthly limit.

const DAY_MS = 24 * 60 * 60 * 1000;
const idOf = (value) => (value?._id ?? value)?.toString();

// ---------- expiry ----------

// Marks requests that have waited longer than EXPIRY_DAYS as expired. It runs before anything
// reads or answers requests, so nobody ever sees an overdue request as still waiting.
// `scope` narrows it (e.g. { seeker } or { referrer }). expiredAt is the moment it expired.
async function expireOverdue(scope = {}) {
  const cutoff = new Date(Date.now() - EXPIRY_DAYS * DAY_MS);
  const overdue = await ReferralRequest.find({ ...scope, status: "sent", sentAt: { $lt: cutoff } })
    .select("sentAt")
    .limit(500)
    .lean();
  for (const request of overdue) {
    // The status check is part of the update, so an answer arriving at the same moment wins.
    await ReferralRequest.updateOne(
      { _id: request._id, status: "sent" },
      { $set: { status: "expired", expiredAt: new Date(request.sentAt.getTime() + EXPIRY_DAYS * DAY_MS) } },
    );
  }
  return overdue.length;
}

const expiresAt = (sentAt) => (sentAt ? new Date(new Date(sentAt).getTime() + EXPIRY_DAYS * DAY_MS) : null);

// ---------- monthly limit ----------

// This month in Bangladesh, as YYYY-MM.
function monthInDhaka(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }).slice(0, 7);
}

// { referrerId: { limit, received, full } } for this month.
async function monthlyStatus(referrerIds) {
  const ids = referrerIds.map(idOf);
  if (!ids.length) return {};
  const month = monthInDhaka();
  const [settings, counts] = await Promise.all([
    ReferrerSettings.find({ user: { $in: ids } }).select("user monthlyLimit").lean(),
    ReferrerMonthlyCount.find({ referrer: { $in: ids }, month }).select("referrer count").lean(),
  ]);
  const limitOf = new Map(settings.map((item) => [idOf(item.user), item.monthlyLimit]));
  const countOf = new Map(counts.map((item) => [idOf(item.referrer), item.count]));
  return Object.fromEntries(
    ids.map((id) => {
      const limit = limitOf.get(id) ?? MONTHLY_LIMIT.default;
      const received = countOf.get(id) || 0;
      return [id, { limit, received, full: received >= limit }];
    }),
  );
}

// Takes one place in this referrer's month. Returns the month it was counted in, or null when
// they are full. The check and the increase are one database operation.
async function reserveMonthlySlot(referrerId) {
  const month = monthInDhaka();
  const settings = await ReferrerSettings.findOne({ user: referrerId }).select("monthlyLimit").lean();
  const limit = settings?.monthlyLimit ?? MONTHLY_LIMIT.default;
  try {
    await ReferrerMonthlyCount.updateOne({ referrer: referrerId, month }, { $setOnInsert: { count: 0 } }, { upsert: true });
  } catch (error) {
    if (error?.code !== 11000) throw error; // another request created this month's counter first
  }
  const result = await ReferrerMonthlyCount.updateOne(
    { referrer: referrerId, month, count: { $lt: limit } },
    { $inc: { count: 1 } },
  );
  return result.matchedCount === 1 ? month : null;
}

// Gives the place back when the request could not be sent after all.
async function releaseMonthlySlot(referrerId, month) {
  await ReferrerMonthlyCount.updateOne({ referrer: referrerId, month, count: { $gt: 0 } }, { $inc: { count: -1 } });
}

module.exports = { expireOverdue, expiresAt, monthInDhaka, monthlyStatus, releaseMonthlySlot, reserveMonthlySlot };
