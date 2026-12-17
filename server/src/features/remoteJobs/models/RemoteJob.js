const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  externalId: {type:String, required:true, unique:true},
  title: {type:String, required:true}, company: {type:String, required:true},
  industry: [String], jobType: [String], region:String, level:String,
  description:String, excerpt:String, companyLogo:String,
  salaryMin:Number, salaryMax:Number, salaryCurrency:String, salaryPeriod:String,
  salaryMinBDT:Number, salaryMaxBDT:Number, exchangeRateDate:Date,
  publishedAt:Date, applyUrl:{type:String, required:true},
  source:{type:String, default:'Jobicy'}
}, {timestamps:true});
schema.index({publishedAt:-1});
module.exports = mongoose.models.RemoteJob || mongoose.model('RemoteJob', schema);
