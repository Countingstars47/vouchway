const mongoose = require('mongoose');
const Job = require('../models/Job');
const SavedJob = require('../models/SavedJob');
const User = require('../models/User');
const Company = require('../models/Company');
const { validateJob, openFilter, searchFilter } = require('../utils/jobInput');
const wrap = fn => async (req, res) => {
  try { await fn(req, res); }
  catch (error) {
    if (error.status === 400 || error.name === 'ValidationError') return res.status(400).json({ message: error.status === 400 ? error.message : 'Invalid job information.' });
    console.error('Local Job Board request failed:', error.name);
    return res.status(500).json({ message: 'Unable to complete job request.' });
  }
};
const populate = q => q.populate('company', 'name').populate('postedBy', 'fullName username');
const validId = id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id) && mongoose.Types.ObjectId.isValid(id);
const missing = res => res.status(404).json({ message: 'Job not found.' });
async function expire() {
  await Job.updateMany({ source: 'local', status: 'open', deadline: { $lte: new Date() } }, { $set: { status: 'closed' } });
}
async function activeCompany(req, res) {
  const user = await User.findById(req.user._id).select('company');
  if (!user?.company || !(await Company.exists({ _id: user.company, isActive: true }))) {
    res.status(403).json({ message: 'An active registered company is required.' });
    return null;
  }
  return user.company;
}
exports.create = wrap(async (req, res) => {
  const fields = validateJob(req.body);
  const company = await activeCompany(req, res);
  if (!company) return;
  const job = await Job.create({ ...fields, company, postedBy: req.user._id, source: 'local' });
  res.status(201).json({ job: await populate(Job.findById(job._id)) });
});
exports.list = wrap(async (req, res) => {
  const filter = searchFilter(req.query);
  await expire();
  const jobs = await populate(Job.find(filter).sort({ createdAt: -1 }));
  res.json({ total: jobs.length, jobs });
});
exports.detail = wrap(async (req, res) => {
  if (!validId(req.params.id)) return missing(res);
  await expire();
  const job = await populate(Job.findOne({ ...openFilter(), _id: req.params.id }));
  if (!job) return missing(res);
  res.json({ job });
});
exports.mine = wrap(async (req, res) => {
  await expire();
  const jobs = await populate(Job.find({ source: 'local', postedBy: req.user._id }).sort({ createdAt: -1 }));
  res.json({ jobs });
});
exports.update = wrap(async (req, res) => {
  if (!validId(req.params.id)) return missing(res);
  await expire();
  const existing = await Job.findOne({ _id: req.params.id, source: 'local', postedBy: req.user._id });
  if (!existing) return missing(res);
  if (existing.status !== 'open') return res.status(409).json({ message: 'Closed jobs cannot be edited.' });
  const company = await activeCompany(req, res);
  if (!company) return;
  if (String(existing.company) !== String(company)) return res.status(403).json({ message: 'Job belongs to a different company.' });
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({ message: 'Job data is required.' });
  const fields = validateJob({ ...existing.toObject(), ...req.body });
  const job = await populate(Job.findOneAndUpdate({ ...openFilter(), _id: existing._id, postedBy: req.user._id, company }, { $set: fields }, { new: true, runValidators: true }));
  if (!job) return res.status(409).json({ message: 'Job is no longer open.' });
  res.json({ job });
});
exports.close = wrap(async (req, res) => {
  if (!validId(req.params.id)) return missing(res);
  const job = await populate(Job.findOneAndUpdate({ _id: req.params.id, source: 'local', postedBy: req.user._id }, { $set: { status: 'closed' } }, { new: true }));
  if (!job) return missing(res);
  res.json({ job });
});
exports.save = wrap(async (req, res) => {
  if (!validId(req.params.id) || !(await Job.exists({ ...openFilter(), _id: req.params.id }))) return missing(res);
  const filter = { userId: req.user._id, jobId: req.params.id };
  try { await SavedJob.updateOne(filter, { $setOnInsert: filter }, { upsert: true }); }
  catch (e) { if (e.code !== 11000) throw e; }
  res.json({ message: 'Job saved.' });
});
exports.saved = wrap(async (req, res) => {
  await expire();
  const rows = await SavedJob.find({ userId: req.user._id }).sort({ createdAt: -1 }).populate({ path: 'jobId', match: { source: 'local' }, populate: [{ path: 'company', select: 'name' }, { path: 'postedBy', select: 'fullName username' }] });
  res.json({ jobs: rows.map(row => row.jobId).filter(Boolean) });
});
exports.remove = wrap(async (req, res) => {
  if (!validId(req.params.id)) return missing(res);
  await SavedJob.deleteOne({ userId: req.user._id, jobId: req.params.id });
  res.json({ message: 'Saved job removed.' });
});
