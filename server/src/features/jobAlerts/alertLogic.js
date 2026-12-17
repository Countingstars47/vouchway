const {cities,types,searchFilter} = require('../../utils/jobInput');
const WEEK = 7 * 86400000;
const regions = ['apac','europe','usa','canada','latam','worldwide'];
const invalid = message => Object.assign(new Error(message), {status:400});
function validateAlert(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid('Alert data required.');
  const result = {};
  for (const key of ['keyword','city','region','jobType','scope']) {
    const value = body[key] ?? '';
    if (typeof value !== 'string' || value.trim().length > 120) throw invalid('Invalid '+key+'.');
    result[key] = value.trim();
  }
  if (result.keyword.length < 2) throw invalid('Enter at least two keyword or skill characters.');
  if (!['local','remote','both'].includes(result.scope)) throw invalid('Choose local, remote or both.');
  if (result.city && !cities.includes(result.city)) throw invalid('Invalid city.');
  if (result.region && !regions.includes(result.region)) throw invalid('Invalid region.');
  if (result.jobType && ![...types,'contract'].includes(result.jobType)) throw invalid('Invalid job type.');
  if (result.scope !== 'remote' && result.jobType === 'contract') throw invalid('Contract is available for remote-only alerts.');
  if (result.scope === 'remote') result.city = '';
  if (result.scope === 'local') result.region = '';
  return result;
}
function localQuery(alert,now=new Date()) {
  return {...searchFilter({keyword:alert.keyword,city:alert.city,jobType:alert.jobType},now),
    createdAt:{$gte:new Date(+now-WEEK),$lte:now}};
}
function remoteQuery(alert) {
  return {keyword:alert.keyword.toLowerCase(), region:alert.region, jobType:alert.jobType};
}
function isRecent(date,now=new Date()) {
  return date != null && Number.isFinite(+new Date(date)) && +new Date(date) >= +now-WEEK && +new Date(date) <= +now;
}
function messageFor(alert,local,remote,appUrl,truncated=false) {
  const out = [];
  for (const j of local) out.push(`${j.title} — ${j.company?.name || 'Local employer'} (${j.city})\n${new URL('/jobs?job='+encodeURIComponent(j._id),appUrl)}`);
  for (const j of remote) out.push(`${j.title} — ${j.company} (${j.region || 'Remote'})\n${j.applyUrl}`);
  return {subject:'VouchWay weekly jobs: '+alert.keyword,
    text:`Jobs posted in the past seven days matching "${alert.keyword}":\n\n${out.join('\n\n')}${truncated?'\n\nResults limited to the first 300 Jobicy records.':''}\n\nManage alerts: ${new URL('/job-alerts',appUrl)}\nRemote listings by Jobicy.`};
}
// Dependency injection keeps the matching and send behavior testable without real email.
async function deliver(alert,deps,now=new Date()) {
  const user=await deps.getUser(alert.userId);
  if (!user || user.role!=='job_seeker' || user.accountStatus!=='active') return {status:'inactive_account',count:0};
  const local=alert.scope==='remote'?[]:await deps.findLocal(localQuery(alert,now));
  const found=alert.scope==='local'?{jobs:[],truncated:false}:await deps.findRemote(remoteQuery(alert));
  const remote=found.jobs.filter(j=>isRecent(j.publishedAt,now));
  const count=local.length+remote.length;
  if (!count) return {status:'no_matches',count};
  if (!deps.configured()) return {status:'not_configured',count};
  const payload=messageFor(alert,local,remote,deps.appUrl(),found.truncated);
  const result=await deps.send({...payload,to:user.email});
  return {status:result==='sent'?'sent':result==='skipped'?'not_configured':'failed',count};
}
module.exports={WEEK,regions,validateAlert,localQuery,remoteQuery,isRecent,messageFor,deliver};
