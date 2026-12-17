import { useEffect, useState } from 'react';
const panel = 'rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm grid gap-3';
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2';
const button = 'rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50';
const blank = {keyword:'',industry:'',region:'',level:''};
const money = n => Number(n).toLocaleString('en-BD');
function pay(min,max,currency,period) {
  if (min == null && max == null) return null;
  const values = [min,max].filter(x=>x!=null).map(money);
  return `${currency || 'Currency unspecified'} ${values.join(' – ')}${period ? ` / ${period}` : ' (period unspecified)'}`;
}
function Card({job, saved, onToggle, busy}) {
  const [expanded,setExpanded] = useState(false);
  const original = pay(job.salaryMin,job.salaryMax,job.salaryCurrency,job.salaryPeriod);
  const converted = pay(job.salaryMinBDT,job.salaryMaxBDT,'BDT',job.salaryPeriod);
  return <article className={panel}>
    <h2 className="text-xl font-bold">{job.title}</h2><p>{job.company} · {job.region || 'Region unspecified'}</p>
    <p className="text-sm text-slate-600">{job.jobType?.join(', ')} · {job.level || 'Level unspecified'} · {job.industry?.join(', ')}</p>
    <p className="text-sm">Posted: {job.publishedAt ? new Date(job.publishedAt).toLocaleDateString() : 'Not specified'}</p>
    <p className="font-semibold">{original || 'Salary not disclosed'}</p>
    {original && <p>{converted || 'BDT conversion unavailable'}{converted && job.exchangeRateDate ? ` (rate: ${new Date(job.exchangeRateDate).toISOString().slice(0,10)})` : ''}</p>}
    <p className="whitespace-pre-wrap break-words text-sm">{expanded ? job.description || job.excerpt : job.excerpt || job.description?.slice(0,250)}</p>
    <p className="text-xs text-slate-600">Source: Jobicy · Confirm eligibility and availability on the listing.</p>
    <div className="flex flex-wrap gap-2"><button className={secondary} onClick={()=>setExpanded(v=>!v)}>{expanded?'Hide details':'View full description'}</button><button disabled={busy} className={secondary} onClick={onToggle}>{saved?'Remove saved job':'Save job'}</button><a className={button} href={job.applyUrl} target="_blank" rel="noopener noreferrer">Apply on Jobicy</a></div>
  </article>;
}
function Attribution(){return <p className="text-xs text-slate-600">Listings by <a className="underline" href="https://jobicy.com" target="_blank" rel="noreferrer">Jobicy</a> · <a className="underline" href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates By Exchange Rate API</a></p>}
export function SavedRemoteJobs({request}) {
  const [jobs,setJobs]=useState([]), [error,setError]=useState(''), [loading,setLoading]=useState(true), [busy,setBusy]=useState(false);
  useEffect(()=>{let active=true; request('/remote-jobs/saved').then(data=>{if(active)setJobs(data.jobs)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)}); return ()=>{active=false}},[request]);
  async function remove(job){setBusy(true);setError('');try{await request(`/remote-jobs/${job._id}/save`,{method:'DELETE'});setJobs(old=>old.filter(j=>j._id!==job._id));}catch(e){setError(e.message)}finally{setBusy(false)}}
  return <section className="grid gap-3"><h2 className="text-xl font-bold">Saved remote jobs</h2>{error&&<p role="alert" className="text-red-700">{error}</p>}{loading?<p>Loading remote bookmarks...</p>:!jobs.length?<p>No remote jobs saved.</p>:jobs.map(job=><Card key={job._id} job={job} saved busy={busy} onToggle={()=>remove(job)}/>)}<Attribution/></section>;
}
export default function RemoteJobBoard({user,request,onLogout}) {
  const [form,setForm]=useState(blank),[jobs,setJobs]=useState([]),[saved,setSaved]=useState([]),[error,setError]=useState(''),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[meta,setMeta]=useState(null);
  const allowed=user.role==='job_seeker';
  useEffect(()=>{if(!allowed)return;let active=true;request('/remote-jobs/saved').then(data=>{if(active)setSaved(data.jobs.map(j=>j._id))}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[request,allowed]);
  async function search(e){e.preventDefault();setLoading(true);setError('');setJobs([]);setMeta(null);try{const q=new URLSearchParams(Object.entries(form).filter(([,v])=>v.trim()));const data=await request(`/remote-jobs?${q}`);setJobs(data.jobs);setMeta(data);}catch(e){setError(e.message)}finally{setLoading(false)}}
  async function toggle(job){setBusy(true);setError('');const exists=saved.includes(job._id);try{await request(`/remote-jobs/${job._id}/save`,{method:exists?'DELETE':'POST'});setSaved(old=>exists?old.filter(x=>x!==job._id):[...old,job._id]);}catch(e){setError(e.message)}finally{setBusy(false)}}
  const select=(key,label,options)=><label className="grid gap-1 text-sm">{label}<select className={input} value={form[key]} onChange={e=>setForm(f=>({...f,[key]:e.target.value}))}><option value="">Any</option>{options.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>;
  return <main className="min-h-screen bg-slate-50 text-slate-900"><header className="border-b bg-white"><div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 p-5"><a href="/dashboard" className="text-xl font-bold text-indigo-900">VouchWay.</a><button onClick={onLogout} className={secondary}>Log out</button></div></header><section className="mx-auto grid max-w-5xl gap-5 px-5 py-8"><nav className="flex flex-wrap gap-2"><a className={secondary} href="/dashboard">Dashboard</a><a className={secondary} href="/jobs">Local Jobs</a><a className={secondary} href="/jobs?saved=1">Saved Jobs</a></nav><h1 className="text-3xl font-bold">Remote Job Search</h1>{!allowed?<p>Only job seekers can access remote job search.</p>:<><form onSubmit={search} className={panel}><label className="grid gap-1 text-sm">Keyword or skill<input className={input} maxLength={140} placeholder="React, Python..." value={form.keyword} onChange={e=>setForm(f=>({...f,keyword:e.target.value}))}/></label><div className="grid gap-3 sm:grid-cols-3">{select('industry','Field',[['engineering','Engineering'],['data-science','Data Science']])}{select('region','Hiring region',[['apac','Asia-Pacific'],['europe','Europe'],['usa','USA'],['canada','Canada']])}{select('level','Job level',[['entry-level','Entry level'],['junior','Junior'],['midweight','Midweight'],['senior','Senior'],['director','Director']])}</div><button className={button} disabled={loading}>{loading?'Searching...':'Search remote jobs'}</button></form>{error&&<p role="alert" className="text-red-700">{error}</p>}{meta&&<p role="status">{jobs.length} result(s) · {meta.cached?'Cached search':'Fresh search'}{meta.truncated?' · Limited to the first 300 upstream results.':''}</p>}{jobs.map(job=><Card key={job._id} job={job} saved={saved.includes(job._id)} busy={busy} onToggle={()=>toggle(job)}/>)}<Attribution/></>}</section></main>;
}
