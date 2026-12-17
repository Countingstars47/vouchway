const test = require('node:test');
const assert = require('node:assert/strict');
const { dhakaMonth, startOfDhakaDay } = require('../src/features/showcase/dates');
const { summarizeVisits } = require('../src/features/showcase/stats');

const now = new Date('2026-12-17T08:00:00Z'); // 2 pm in Dhaka
const visit = (date, loggedIn = false) => ({ visitedAt: new Date(date), loggedIn });

test('days and months are counted in Bangladesh time', () => {
  assert.equal(startOfDhakaDay(now).toISOString(), '2026-12-16T18:00:00.000Z');
  assert.equal(dhakaMonth(new Date('2026-11-30T19:00:00Z')), '2026-12');
  assert.equal(dhakaMonth(new Date('2026-11-30T17:00:00Z')), '2026-11');
});

test('splits visits into the last 7 and 30 days and the periods before', () => {
  const result = summarizeVisits([
    visit('2026-12-17T07:00:00Z', true),
    visit('2026-12-10T18:00:00Z'), // first minute of the 7th day back
    visit('2026-12-10T17:59:00Z'), // one minute earlier: previous 7 days
    visit('2026-11-10T08:00:00Z'), // previous 30 days
  ], now);
  assert.deepEqual(result.last7, { current: 2, previous: 1 });
  assert.deepEqual(result.last30, { current: 3, previous: 1 });
  assert.equal(result.weeks.length, 8);
  assert.deepEqual([result.weeks[7].loggedIn, result.weeks[7].anonymous], [1, 1]);
  assert.equal(result.weeks[6].anonymous, 1);
});
