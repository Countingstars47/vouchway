const test = require('node:test');
const assert = require('node:assert/strict');
const { isValidUsername, makeExcerpt, computeTopLanguages } = require('../src/services/github.service');
const Vouch = require('../src/features/showcase/models/Vouch');
const Project = require('../src/models/Project');
const { refresh } = require('../src/controllers/github.controller');

test('accepts only valid GitHub usernames', () => {
  assert.equal(isValidUsername('laminoir'), true);
  assert.equal(isValidUsername('a-b'), true);
  assert.equal(isValidUsername('-bad'), false);
  assert.equal(isValidUsername('has space'), false);
  assert.equal(isValidUsername(''), false);
  assert.equal(isValidUsername(undefined), false);
});

test('README excerpt drops badges, html, code and heading marks', () => {
  const readme = [
    '# My App',
    '![badge](https://img.shields.io/x.svg)',
    '<img src="logo.png">',
    '',
    'A small app that **helps** people [find jobs](https://x.com).',
    '```',
    'npm install',
    '```',
    'Second line.',
  ].join('\n');
  assert.equal(makeExcerpt(readme, 'My App'), 'A small app that helps people find jobs. Second line.');
});

test('README excerpt is cut to a short length', () => {
  const long = 'word '.repeat(300);
  assert.ok(makeExcerpt(long).length <= 502);
});

test('top languages are counted from imported projects only', () => {
  const result = computeTopLanguages([
    { github: { language: 'JavaScript' } },
    { github: { language: 'JavaScript' } },
    { github: { language: 'Python' } },
    { github: { language: '' } },
    {},
  ]);
  assert.deepEqual(result, [
    { language: 'JavaScript', count: 2, percent: 67 },
    { language: 'Python', count: 1, percent: 33 },
  ]);
});

test('vouch limits match the spec', () => {
  assert.equal(Vouch.LIMITS.maxPending, 3);
  assert.equal(Vouch.LIMITS.maxPerMonth, 10);
  assert.equal(Vouch.LIMITS.recommendationMax, 300);
  assert.deepEqual(Vouch.RELATIONSHIPS, ['worked_together', 'mentored', 'reviewed_project']);
});

test('README excerpt keeps underscores in names and links, but drops italic marks', () => {
  const readme = 'Set MONGODB_URI in `__init__`, see https://x.io/my_app. This is _very_ __fast__.';
  assert.equal(
    makeExcerpt(readme),
    'Set MONGODB_URI in __init__, see https://x.io/my_app. This is very fast.',
  );
});

test('refresh updates the other projects when one GitHub owner is gone', async (t) => {
  const saved = [];
  const projects = ['alive/one', 'gone/two'].map((repo) => ({
    github: { repo },
    save: async () => saved.push(repo),
  }));
  t.mock.method(Project, 'find', async () => projects);
  t.mock.method(global, 'fetch', async (url) =>
    url.includes('/users/gone/')
      ? { status: 404, ok: false }
      : { status: 200, ok: true, json: async () => [{ full_name: 'alive/one', stargazers_count: 7 }] },
  );

  const response = { status() { return this; }, json(body) { this.body = body; } };
  await refresh({ user: { _id: 'u' } }, response);

  assert.deepEqual(response.body, { status: 'ok', updated: 1, missing: 1 });
  assert.deepEqual(saved, ['alive/one']);
  assert.equal(projects[0].github.stars, 7);
});
