const router=require('express').Router();
const Job=require('../../models/Job');
const RemoteJob=require('../remoteJobs/models/RemoteJob');
const {getRates,getRateDate}=require('../remoteJobs/currency.service');
const {load}=require('../remoteJobs/remoteJob.controller');
const {filters,titleRegex,localSalary,remoteSalary,stats,eligibleRemote}=require('./salaryLogic');
const {authenticateToken}=require('../../middleware/auth.middleware');
const {authorizeRoles}=require('../../middleware/authorization.middleware');
router.use(authenticateToken,authorizeRoles('job_seeker'));
router.get('/',async(req,res)=>{
  try{
    const f=filters(req.query);
    const title=titleRegex(f.title);
    const localFilter={title,source:'local',negotiable:false};
    if(f.city)localFilter.city=f.city;
    if(f.experienceLevel)localFilter.experienceLevel=f.experienceLevel;
    const local=await Job.find(localFilter).select('salaryMin salaryMax negotiable').lean();
    // Refresh recent matching remote postings; retain previously fetched postings for historical comparisons.
    let providerWarning=null;
    try{await load({keyword:f.title.toLowerCase(),region:f.region});}
    catch{providerWarning='Live Jobicy search unavailable; using stored postings only.';}
    const remote=(await RemoteJob.find({title}).select('salaryMin salaryMax salaryCurrency salaryPeriod region level').lean()).filter(j=>eligibleRemote(j,f));
    let rates=null,rateDate=null;
    if(remote.some(j=>j.salaryCurrency&&j.salaryCurrency!=='BDT')){
      try{rates=await getRates();rateDate=getRateDate();}
      catch{providerWarning=[providerWarning,'Exchange rates unavailable; foreign-currency samples excluded.'].filter(Boolean).join(' ');}
    }
    res.json({currency:'BDT',period:'monthly',local:stats(local.map(localSalary)),remote:stats(remote.map(j=>remoteSalary(j,rates))),exchangeRateDate:rateDate,warning:providerWarning});
  }catch(e){
    res.status(e.status===400?400:500).json({message:e.status===400?e.message:'Unable to calculate salary insights.'});
  }
});
module.exports=router;
