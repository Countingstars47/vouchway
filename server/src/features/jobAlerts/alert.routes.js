const router=require('express').Router();
const Alert=require('./JobAlert');
const {authenticateToken}=require('../../middleware/auth.middleware');
const {authorizeRoles}=require('../../middleware/authorization.middleware');
const {validateAlert,WEEK}=require('./alertLogic');
const {runAlert,lockFree}=require('./alert.service');
router.use(authenticateToken,authorizeRoles('job_seeker'));
const publicFields='keyword city region jobType scope active nextRunAt lastRunAt lastResult lastCount createdAt updatedAt';
const owner=req=>({_id:req.params.id,userId:req.user._id});
router.param('id',(req,res,next,id)=>/^[a-f0-9]{24}$/i.test(id)?next():res.status(404).json({message:'Alert not found.'}));
const wrap=fn=>async(req,res)=>{try{await fn(req,res)}catch(e){res.status(e.status===400?400:500).json({message:e.status===400?e.message:'Unable to process job alert.'})}};
async function missing(req,res) {
  if(await Alert.exists(owner(req))) return res.status(409).json({message:'Alert is currently processing or paused. Try again later.'});
  return res.status(404).json({message:'Alert not found.'});
}
router.get('/',wrap(async(req,res)=>res.json({alerts:await Alert.find({userId:req.user._id}).select(publicFields).sort({createdAt:-1}).lean()})));
router.post('/',wrap(async(req,res)=>{
  const input=validateAlert(req.body);
  if(await Alert.countDocuments({userId:req.user._id})>=20) return res.status(400).json({message:'Maximum 20 alerts per account.'});
  const a=await Alert.create({...input,userId:req.user._id,nextRunAt:new Date(Date.now()+WEEK)});
  res.status(201).json({id:a._id,message:'Weekly alert created.'});
}));
router.put('/:id',wrap(async(req,res)=>{
  const input=validateAlert(req.body);
  const row=await Alert.findOneAndUpdate({...owner(req),...lockFree(new Date())},{$set:input},{new:true});
  if(!row)return missing(req,res);
  res.json({message:'Alert updated.'});
}));
router.patch('/:id/status',wrap(async(req,res)=>{
  if(typeof req.body?.active!=='boolean')return res.status(400).json({message:'active must be boolean.'});
  const now=new Date();
  const row=await Alert.findOneAndUpdate({...owner(req),...lockFree(now)},{$set:{active:req.body.active,...(req.body.active?{nextRunAt:new Date(+now+WEEK)}:{})}});
  if(!row)return missing(req,res);
  res.json({message:req.body.active?'Alert resumed.':'Alert paused.'});
}));
router.delete('/:id',wrap(async(req,res)=>{
  const result=await Alert.deleteOne({...owner(req),...lockFree(new Date())});
  if(!result.deletedCount)return missing(req,res);
  res.json({message:'Alert deleted.'});
}));
router.post('/:id/send',wrap(async(req,res)=>{
  const result=await runAlert(owner(req),{manual:true});
  if(!result)return missing(req,res);
  const messages={sent:'Email sent.',no_matches:'No matching jobs in the last seven days. No email sent.',not_configured:'Matching jobs found, but Gmail is not configured. No email sent.',failed:'Could not complete delivery. No confirmed email send.',inactive_account:'Account inactive.'};
  res.json({...result,message:messages[result.status]});
}));
module.exports=router;
