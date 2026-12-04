const test = require('node:test');
const assert = require('node:assert/strict');
const { validateJob, searchFilter, openFilter } = require('../src/utils/jobInput');
const now = new Date('2026-12-03T00:00:00Z');
const sample = { title: 'Backend Developer', description: 'Build APIs', category: 'Software Engineering', city: 'Dhaka', jobType: 'full-time', experienceLevel: 'junior', skills: ['Node.js', 'MongoDB'], salaryMin: 35000, salaryMax: 50000, negotiable: false, deadline: '2027-12-31T17:59:59.999Z' };
test('valid job ignores client-supplied owner and company', () => { const x = validateJob({ ...sample, postedBy: 'fake', company: 'fake', status: 'closed' }, now); assert.equal(x.title, sample.title); assert.equal(x.postedBy, undefined); assert.equal(x.company, undefined); assert.equal(x.status, undefined); });
test('rejects reversed salary, blank salary, invalid enums and expired deadline', () => { for (const data of [{ salaryMin: 60000 }, { salaryMin: '' }, { city: 'Unknown' }, { deadline: now.toISOString() }, { skills: [] }]) assert.throws(() => validateJob({ ...sample, ...data }, now), { status: 400 }); });
test('negotiable salary has no numeric bounds', () => { const x = validateJob({ ...sample, negotiable: true }, now); assert.equal(x.salaryMin, null); assert.equal(x.salaryMax, null); });
test('only open unexpired local jobs', () => { assert.deepEqual(openFilter(now), { source: 'local', status: 'open', deadline: { $gt: now } }); });
test('filter applies ranges, deadline and literal regex', () => { const f = searchFilter({ keyword: 'Node.js', city: 'Dhaka', minSalary: '30000', maxSalary: '60000', deadlineBefore: '2027-12-31' }, now); assert.equal(f.city, 'Dhaka'); assert.equal(f.negotiable, false); assert.deepEqual(f.salaryMax, { $gte: 30000 }); assert.deepEqual(f.salaryMin, { $lte: 60000 }); assert.equal(f.$or[0].title.test('Node.js'), true); assert.equal(f.$or[0].title.test('NodeXjs'), false); assert.equal(+f.deadline.$gt, +now); assert.ok(f.deadline.$lte instanceof Date); });
test('invalid filters rejected', () => { for (const q of [{ minSalary: 'NaN' }, { minSalary: '50', maxSalary: '10' }, { category: 'unknown' }, { keyword: ['one','two'] }]) assert.throws(() => searchFilter(q, now), { status: 400 }); });
const { authorizeRoles, requireApprovedReferrer } = require('../src/middleware/authorization.middleware');
function outcome(middleware, user) {
  let status = 0;
  const res = { status(n) { status = n; return this; }, json() {} };
  middleware({ user }, res, () => { status = 200; });
  return status;
}
test('existing role middleware restricts posting and seeker access', () => {
  assert.equal(outcome(requireApprovedReferrer, { role: 'referrer', verificationStatus: 'approved' }), 200);
  assert.equal(outcome(requireApprovedReferrer, { role: 'referrer', verificationStatus: 'pending' }), 403);
  assert.equal(outcome(requireApprovedReferrer, { role: 'job_seeker' }), 403);
  assert.equal(outcome(requireApprovedReferrer, undefined), 401);
  assert.equal(outcome(authorizeRoles('job_seeker'), { role: 'job_seeker' }), 200);
  assert.equal(outcome(authorizeRoles('job_seeker'), { role: 'referrer' }), 403);
});
