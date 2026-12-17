const {randomUUID}=require('node:crypto');
const Alert=require('./JobAlert');
const User=require('../../models/User');
const Job=require('../../models/Job');
const RemoteJob=require('../remoteJobs/models/RemoteJob');
const {load}=require('../remoteJobs/remoteJob.controller');
const {gmailConfigured,sendEmail}=require('../referrals/email');
const {WEEK,deliver}=require('./alertLogic');
const RETRY=60*60*1000;
const lockFree=now=>({$or:[{lockUntil:null},{lockUntil:{$lte:now}}]});
function appUrl() {
  const url=new URL(process.env.JOB_ALERTS_APP_URL || process.env.CLIENT_URL || 'http://localhost:5173');
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid job alert app URL');
  return url.origin;
}
const dependencies={
  getUser:id=>User.findById(id).select('email role accountStatus').lean(),
  findLocal:query=>Job.find(query).populate('company','name').sort({createdAt:-1}).lean(),
  findRemote:async query=>{
    const data=await load(query);
    return {jobs:await RemoteJob.find({_id:{$in:data.ids}}).sort({publishedAt:-1}).lean(),truncated:data.truncated};
  },
  configured:gmailConfigured,send:sendEmail,appUrl
};
async function runAlert(filter,{manual=false}={}) {
  const now=new Date();
  const lockToken=randomUUID();
  const alert=await Alert.findOneAndUpdate({...filter,active:true,...lockFree(now),...(manual?{}:{nextRunAt:{$lte:now}})},
    {$set:{lockToken,lockUntil:new Date(+now+30*60*1000)}},{new:true}).lean();
  if (!alert) return null;
  let result;
  try { result=await deliver(alert,dependencies,now); }
  catch(error) { console.error('Job alert failed:',error.name); result={status:'failed',count:0}; }
  const success=['sent','no_matches','inactive_account'].includes(result.status);
  await Alert.updateOne({_id:alert._id,lockToken},{$set:{
    lastRunAt:now,lastResult:result.status,lastCount:result.count,
    nextRunAt:manual&&!success?alert.nextRunAt:new Date(+now+(success?WEEK:RETRY)),
    lockUntil:null,lockToken:null
  }});
  return result;
}
let timer,running=false;
async function tick() {
  if (running || !gmailConfigured()) return;
  running=true;
  try {
    const now=new Date();
    const due=await Alert.find({active:true,nextRunAt:{$lte:now},...lockFree(now)}).select('_id').sort({nextRunAt:1}).limit(20).lean();
    for (const row of due) await runAlert({_id:row._id});
  } catch(e) { console.error('Job alerts scheduler:',e.name); }
  finally {running=false;}
}
function startAlertScheduler() {
  if (process.env.JOB_ALERTS_SCHEDULER_ENABLED!=='true' || timer) return;
  timer=setInterval(()=>void tick(),60000);
  timer.unref();
  void tick();
}
function stopAlertScheduler(){if(timer) clearInterval(timer); timer=null;}
module.exports={runAlert,deliver,lockFree,startAlertScheduler,stopAlertScheduler};
