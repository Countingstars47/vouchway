const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  userId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true,index:true},
  keyword:{type:String,required:true,maxlength:120},
  city:String, region:String, jobType:String,
  scope:{type:String,enum:['local','remote','both'],required:true},
  active:{type:Boolean,default:true},
  nextRunAt:{type:Date,required:true}, lastRunAt:Date,
  lastResult:{type:String,enum:['sent','no_matches','failed','not_configured','inactive_account']},
  lastCount:{type:Number,default:0},
  lockUntil:{type:Date,default:null}, lockToken:{type:String,default:null}
},{timestamps:true});
schema.index({active:1,nextRunAt:1,lockUntil:1});
module.exports=mongoose.models.JobAlert || mongoose.model('JobAlert',schema);
