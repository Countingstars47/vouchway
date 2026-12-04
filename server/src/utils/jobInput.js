const categories = ['Software Engineering', 'QA', 'Data', 'DevOps', 'UI/UX Design', 'Product'];
const cities = ['Dhaka', 'Chattogram', 'Sylhet', 'Khulna', 'Rajshahi', 'Remote'];
const types = ['full-time', 'part-time', 'internship'];
const levels = ['fresher', 'junior', 'mid', 'senior'];
const choices = { category: categories, city: cities, jobType: types, experienceLevel: levels };
function bad(message) { throw Object.assign(new Error(message), { status: 400 }); }
function str(value, key, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) bad(`Invalid ${key}.`);
  return value.trim();
}
function money(value, key) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') bad(`Invalid ${key}.`);
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1e9) bad(`Invalid ${key}.`);
  return n;
}
function date(value, key) {
  if (typeof value !== 'string' && !(value instanceof Date)) bad(`Invalid ${key}.`);
  const d = new Date(value);
  if (!Number.isFinite(+d)) bad(`Invalid ${key}.`);
  return d;
}
function validateJob(body, now = new Date()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('Job data is required.');
  const result = { title: str(body.title, 'title', 120), description: str(body.description, 'description', 5000) };
  for (const [key, allowed] of Object.entries(choices)) {
    if (!allowed.includes(body[key])) bad(`Invalid ${key}.`);
    result[key] = body[key];
  }
  if (!Array.isArray(body.skills) || !body.skills.length || body.skills.length > 30) bad('Provide 1 to 30 skills.');
  result.skills = [...new Set(body.skills.map(s => str(s, 'skill', 60)))];
  if (typeof body.negotiable !== 'boolean') bad('Negotiable must be true or false.');
  result.negotiable = body.negotiable;
  result.salaryMin = result.negotiable ? null : money(body.salaryMin, 'minimum salary');
  result.salaryMax = result.negotiable ? null : money(body.salaryMax, 'maximum salary');
  if (!result.negotiable && result.salaryMin > result.salaryMax) bad('Minimum salary cannot exceed maximum salary.');
  result.deadline = date(body.deadline, 'deadline');
  if (result.deadline <= now) bad('Deadline must be in the future.');
  return result;
}
function regex(value, key) {
  return new RegExp(str(value, key, 120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}
function openFilter(now = new Date()) { return { source: 'local', status: 'open', deadline: { $gt: now } }; }
function searchFilter(q, now = new Date()) {
  const f = openFilter(now);
  if (q.keyword !== undefined && q.keyword !== '') {
    const r = regex(q.keyword, 'keyword');
    f.$or = ['title', 'description', 'skills'].map(k => ({ [k]: r }));
  }
  for (const [key, allowed] of Object.entries(choices)) {
    if (q[key] !== undefined && q[key] !== '') {
      if (!allowed.includes(q[key])) bad(`Invalid ${key}.`);
      f[key] = q[key];
    }
  }
  if (q.skill !== undefined && q.skill !== '') f.skills = regex(q.skill, 'skill');
  let min, max;
  if (q.minSalary !== undefined && q.minSalary !== '') { min = money(q.minSalary, 'minimum salary'); f.salaryMax = { $gte: min }; f.negotiable = false; }
  if (q.maxSalary !== undefined && q.maxSalary !== '') { max = money(q.maxSalary, 'maximum salary'); f.salaryMin = { $lte: max }; f.negotiable = false; }
  if (min !== undefined && max !== undefined && min > max) bad('Invalid salary filter range.');
  if (q.deadlineBefore !== undefined && q.deadlineBefore !== '') f.deadline.$lte = date(q.deadlineBefore, 'deadline filter');
  return f;
}
module.exports = { categories, cities, types, levels, validateJob, openFilter, searchFilter };
