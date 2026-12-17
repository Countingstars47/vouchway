// Turns raw visits into the numbers on the Showcase Insights page.
const { DAY_MS, startOfDhakaDay } = require("./dates");

const WEEKS = 8;

function summarizeVisits(visits, now = new Date()) {
  const tomorrow = startOfDhakaDay(now).getTime() + DAY_MS;
  // 0 = today, 1 = yesterday, ...
  const ages = visits.map((visit) => ({
    age: Math.floor((tomorrow - 1 - new Date(visit.visitedAt).getTime()) / DAY_MS),
    loggedIn: visit.loggedIn,
  }));
  const between = (from, to) => ages.filter((visit) => visit.age >= from && visit.age < to).length;
  const period = (days) => ({ current: between(0, days), previous: between(days, days * 2) });

  // Oldest week first. Each week is 7 days; the last one ends today.
  const weeks = [];
  for (let index = WEEKS - 1; index >= 0; index -= 1) {
    const inWeek = ages.filter((visit) => visit.age >= index * 7 && visit.age < (index + 1) * 7);
    weeks.push({
      start: new Date(tomorrow - (index + 1) * 7 * DAY_MS),
      end: new Date(tomorrow - index * 7 * DAY_MS - 1),
      loggedIn: inWeek.filter((visit) => visit.loggedIn).length,
      anonymous: inWeek.filter((visit) => !visit.loggedIn).length,
    });
  }

  return { last7: period(7), last30: period(30), weeks };
}

// How far back the page needs visits: two 30-day periods, or 8 weeks.
const HISTORY_DAYS = Math.max(60, WEEKS * 7);

module.exports = { HISTORY_DAYS, summarizeVisits };
