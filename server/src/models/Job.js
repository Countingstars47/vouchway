const mongoose = require('mongoose');
const { categories, cities, types, levels } = require('../utils/jobInput');
const schema = new mongoose.Schema({
  title: { type: String, required: true, maxlength: 120 },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  category: { type: String, enum: categories, required: true },
  skills: { type: [String], required: true },
  description: { type: String, required: true, maxlength: 5000 },
  city: { type: String, enum: cities, required: true },
  jobType: { type: String, enum: types, required: true },
  experienceLevel: { type: String, enum: levels, required: true },
  salaryMin: { type: Number, min: 0, default: null },
  salaryMax: { type: Number, min: 0, default: null },
  negotiable: { type: Boolean, default: false },
  deadline: { type: Date, required: true },
  status: { type: String, enum: ['open', 'closed'], default: 'open' },
  source: { type: String, enum: ['local'], default: 'local' },
}, { timestamps: true });
schema.index({ status: 1, deadline: 1 });
schema.index({ postedBy: 1, createdAt: -1 });
module.exports = mongoose.models.Job || mongoose.model('Job', schema);
