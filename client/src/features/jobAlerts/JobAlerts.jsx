import {useEffect,useState,useCallback} from 'react';
const box='rounded-xl border border-slate-200 bg-white p-5 grid gap-3';
const input='w-full rounded-lg border border-slate-300 p-2';
const primary='rounded-lg bg-indigo-700 px-4 py-2 text-white font-semibold disabled:opacity-50';
const secondary='rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:opacity-50';
const blank={keyword:'',city:'',region:'',jobType:'',scope:'both'};
const statuses={sent:'Email sent',no_matches:'No matching jobs',not_configured:'Gmail not configured',failed:'Delivery not confirmed',inactive_account:'Account inactive'};
const stamp=value=>value?new Date(value).toLocaleString():'Not yet';
export default function JobAlerts({user,request,onLogout}){
  const [alerts,setAlerts]=useState([]),[form,setForm]=useState(blank),[editing,setEditing]=useState(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const allowed=user.role==='job_seeker';
  const reload=useCallback(async()=>{const data=await request('/job-alerts');setAlerts(data.alerts)},[request]);
  useEffect(()=>{if(!allowed)return;reload().catch(e=>setError(e.message)).finally(()=>setLoading(false))},[allowed,reload]);
  const set=(k,v)=>setForm(f=>({...f,[k]:v,...(k==='scope'?{jobType:v!=='remote'&&f.jobType==='contract'?'':f.jobType}:{})}));
  async function action(fn,reset=false){
    setBusy(true);setNotice('');setError('');
    try{const data=await fn();if(data.message)setNotice(data.message);if(reset){setForm(blank);setEditing(null)}await reload()}
    catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const select=(key,label,options,any=true)=><label className="grid gap-1 text-sm">{label}<select className={input} value={form[key]} onChange={e=>set(key,e.target.value)}>{any&&<option value="">Any</option>}{options.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>;
  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b bg-white"><div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 p-5"><a href="/dashboard" className="text-xl font-bold text-indigo-900">VouchWay.</a><button className={secondary} onClick={onLogout}>Log out</button></div></header>
    <section className="mx-auto grid max-w-5xl gap-5 p-5">
      <nav className="flex flex-wrap gap-2">{[['/dashboard','Dashboard'],['/jobs','Local jobs'],['/remote-jobs','Remote jobs'],['/salary-insights','Salary insights']].map(([path,title])=><a key={path} className={secondary} href={path}>{title}</a>)}</nav>
      <h1 className="text-3xl font-bold">Job Alerts</h1>
      {!allowed?<p>Only job seekers can create alerts.</p>:<>
      <p className="text-slate-600">Save a search and receive a weekly email when jobs posted in the last seven days match it.</p>
      <form className={box} onSubmit={e=>{e.preventDefault();action(()=>request(editing?'/job-alerts/'+editing:'/job-alerts',{method:editing?'PUT':'POST',body:form}),true)}}>
        <h2 className="text-xl font-semibold">{editing?'Edit alert':'Create alert'}</h2>
        <label className="grid gap-1 text-sm">Keyword or skill<input className={input} required minLength={2} maxLength={120} value={form.keyword} onChange={e=>set('keyword',e.target.value)} placeholder="React, Python, software engineer"/></label>
        {select('scope','Search source',[['both','Local and remote'],['local','Local only'],['remote','Remote only']],false)}
        <div className="grid gap-3 sm:grid-cols-3">
          {form.scope!=='remote'&&select('city','Local city',['Dhaka','Chattogram','Sylhet','Khulna','Rajshahi','Remote'].map(v=>[v,v]))}
          {form.scope!=='local'&&select('region','Remote region',[['apac','Asia-Pacific'],['europe','Europe'],['usa','USA'],['canada','Canada'],['latam','Latin America'],['worldwide','Worldwide']])}
          {select('jobType','Employment type',[['full-time','Full time'],['part-time','Part time'],['internship','Internship'],...(form.scope==='remote'?[['contract','Contract']]:[])])}
        </div>
        <div className="flex gap-2"><button className={primary} disabled={busy}>{editing?'Save changes':'Create weekly alert'}</button>{editing&&<button type="button" className={secondary} onClick={()=>{setForm(blank);setEditing(null)}}>Cancel</button>}</div>
      </form>
      {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
      {notice&&<p role="status" className="rounded-lg bg-indigo-50 p-3">{notice}</p>}
      <h2 className="text-xl font-bold">Your alerts</h2>
      {loading?<p>Loading alerts...</p>:!alerts.length?<p>No alerts yet.</p>:alerts.map(a=><article key={a._id} className={box}>
        <div className="flex flex-wrap justify-between gap-2"><h3 className="text-lg font-bold">{a.keyword}</h3><span className={a.active?'text-green-700':'text-slate-500'}>{a.active?'Active':'Paused'}</span></div>
        <p className="text-sm">{[a.scope,a.city,a.region,a.jobType].filter(Boolean).join(' · ')}</p>
        <p className="text-sm text-slate-600">Next weekly run: {a.active?stamp(a.nextRunAt):'Paused'}<br/>Last run: {stamp(a.lastRunAt)} {a.lastResult?' · '+statuses[a.lastResult]+' · '+a.lastCount+' match(es)':''}</p>
        <div className="flex flex-wrap gap-2"><button disabled={busy} className={secondary} onClick={()=>{setEditing(a._id);setForm(Object.fromEntries(Object.keys(blank).map(k=>[k,a[k]||blank[k]])));window.scrollTo({top:0,behavior:'smooth'})}}>Edit</button><button disabled={busy} className={secondary} onClick={()=>action(()=>request('/job-alerts/'+a._id+'/status',{method:'PATCH',body:{active:!a.active}}))}>{a.active?'Pause':'Resume'}</button><button disabled={busy||!a.active} className={primary} onClick={()=>action(()=>request('/job-alerts/'+a._id+'/send',{method:'POST'}))}>Send Now</button><button disabled={busy} className={secondary} onClick={()=>{if(window.confirm('Delete this alert?'))action(()=>request('/job-alerts/'+a._id,{method:'DELETE'}))}}>Delete</button></div>
      </article>)}
      </>}
    </section>
  </main>
}
