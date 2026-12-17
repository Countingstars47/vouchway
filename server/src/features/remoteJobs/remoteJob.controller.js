const Job = require('./models/RemoteJob');
const Cache = require('./models/RemoteJobCache');
const Saved = require('./models/SavedRemoteJob');
const { fetchRemotePages } = require('./jobicy.service');
const { getRates, getRateDate } = require('./currency.service');
const { filters, normalize, matchesLevel } = require('./normalize');
const pending = new Map();
let ratesPending;
function dailyRates() {
  if (!ratesPending) ratesPending = getRates().finally(() => { ratesPending = null; });
  return ratesPending;
}
const validId = id => /^[a-f0-9]{24}$/i.test(id);
const wrap = fn => async (req,res) => { try { await fn(req,res); } catch (e) { console.error('Remote jobs:', e.name); res.status(e.status === 400 || e.status === 502 ? e.status : 500).json({message: e.status === 400 || e.status === 502 ? e.message : 'Unable to complete remote job request.'}); } };
async function load(base) {
  const key = JSON.stringify(Object.fromEntries(Object.entries(base).filter(([,v])=>v).sort(([a],[b])=>a.localeCompare(b))));
  const cached = await Cache.findOne({key,expiresAt:{$gt:new Date()}}).lean();
  if (cached) return {ids: cached.ids, truncated: cached.truncated, cached:true};
  if (pending.has(key)) return pending.get(key);
  const task = (async () => {
    const {jobs, truncated} = await fetchRemotePages(base);
    let rates = null, date = null;
    if (jobs.some(j => j.salaryCurrency && (j.salaryMin > 0 || j.salaryMax > 0))) {
      try { rates = await dailyRates(); date = getRateDate(); } catch { /* keep original pay if FX unavailable */ }
    }
    const ids = [];
    for (const raw of jobs) {
      const job = normalize(raw, rates, date);
      if (!job) continue;
      const saved = await Job.findOneAndUpdate({externalId:job.externalId}, {$set:job}, {upsert:true,new:true,runValidators:true});
      ids.push(saved._id);
    }
    await Cache.updateOne({key}, {$set:{ids,truncated,expiresAt:new Date(Date.now()+3600000)}}, {upsert:true});
    return {ids,truncated,cached:false};
  })();
  pending.set(key,task);
  try { return await task; } finally { pending.delete(key); }
}
exports.load = load;
exports.list = wrap(async (req,res) => {
  const {level,...base} = filters(req.query);
  const result = await load(base);
  const records = await Job.find({_id:{$in:result.ids}}).sort({publishedAt:-1}).lean();
  const jobs = records.filter(job=>matchesLevel(job,level) && (base.industry || job.industry.some(label => /engineer|data|design|devops|infrastructure|product|technology|technical|IT support|cybersecurity|quality assurance/i.test(label))));
  res.json({jobs,total:jobs.length,cached:result.cached,truncated:result.truncated});
});
exports.saved = wrap(async (req,res) => {
  const rows = await Saved.find({userId:req.user._id}).sort({createdAt:-1}).populate('jobId');
  res.json({jobs:rows.map(row=>row.jobId).filter(Boolean)});
});
exports.save = wrap(async (req,res) => {
  const id = req.params.id;
  if (!validId(id) || !(await Job.exists({_id:id}))) return res.status(404).json({message:'Remote job not found.'});
  const key = {userId:req.user._id,jobId:id};
  try { await Saved.updateOne(key,{$setOnInsert:key},{upsert:true}); } catch(e) { if (e.code !== 11000) throw e; }
  res.json({message:'Remote job saved.'});
});
exports.remove = wrap(async (req,res) => {
  if (!validId(req.params.id)) return res.status(404).json({message:'Remote job not found.'});
  await Saved.deleteOne({userId:req.user._id,jobId:req.params.id});
  res.json({message:'Remote job removed.'});
});
