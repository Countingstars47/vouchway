// VouchWay counts days and months in Bangladesh time (UTC+6, no daylight saving).
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// "2026-12" for the month that `now` falls in.
function dhakaMonth(now = new Date()) {
  return new Date(now.getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 7);
}

// The instant the current Dhaka day began.
function startOfDhakaDay(now = new Date()) {
  const local = now.getTime() + DHAKA_OFFSET_MS;
  return new Date(local - (local % DAY_MS) - DHAKA_OFFSET_MS);
}

module.exports = { DAY_MS, dhakaMonth, startOfDhakaDay };
