import { useEffect, useState } from 'react';
import { SavedRemoteJobs } from './features/remoteJobs/RemoteJobBoard.jsx';

const choices = {
  category: ['Software Engineering', 'QA', 'Data', 'DevOps', 'UI/UX Design', 'Product'],
  city: ['Dhaka', 'Chattogram', 'Sylhet', 'Khulna', 'Rajshahi', 'Remote'],
  jobType: ['full-time', 'part-time', 'internship'],
  experienceLevel: ['fresher', 'junior', 'mid', 'senior'],
};
const labels = { category: 'Category', city: 'City', jobType: 'Job type', experienceLevel: 'Experience' };
const blank = () => ({ title: '', description: '', skills: '', category: choices.category[0], city: choices.city[0], jobType: choices.jobType[0], experienceLevel: choices.experienceLevel[0], salaryMin: '', salaryMax: '', negotiable: false, deadline: '' });
const emptyFilters = { keyword: '', skill: '', category: '', city: '', jobType: '', experienceLevel: '', minSalary: '', maxSalary: '', deadlineBefore: '' };
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const primary = 'rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50';
const panel = 'rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm';
function Field({ label, children }) { return <label className="grid gap-1 text-sm font-medium">{label}{children}</label>; }
function Choice({ name, value, onChange, any = false }) {
  return <Field label={labels[name]}><select className={input} value={value} onChange={e => onChange(e.target.value)}>{any && <option value="">Any</option>}{choices[name].map(x => <option key={x}>{x}</option>)}</select></Field>;
}
const money = n => Number(n).toLocaleString('en-BD');
// The application deadline is the end of the chosen calendar day in Bangladesh.
const deadlineISO = day => new Date(`${day}T23:59:59.999+06:00`).toISOString();
const dayBD = date => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(date));
  const get = key => parts.find(p => p.type === key).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
};
function JobForm({ initial, onSubmit, onCancel, busy }) {
  const [form, setForm] = useState(() => initial ? { ...blank(), ...initial, skills: initial.skills.join(', '), salaryMin: initial.salaryMin ?? '', salaryMax: initial.salaryMax ?? '', deadline: dayBD(initial.deadline) } : blank());
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  function submit(e) {
    e.preventDefault();
    const { title, description, skills, category, city, jobType, experienceLevel, salaryMin, salaryMax, negotiable, deadline } = form;
    onSubmit({ title, description, skills: skills.split(',').map(s => s.trim()).filter(Boolean), category, city, jobType, experienceLevel, salaryMin: negotiable ? null : Number(salaryMin), salaryMax: negotiable ? null : Number(salaryMax), negotiable, deadline: deadlineISO(deadline) });
  }
  return <form className={`${panel} grid gap-4`} onSubmit={submit}>
    <h2 className="text-xl font-bold">{initial ? 'Edit job' : 'Post a local job'}</h2>
    <p className="text-sm text-slate-600">Your company is taken from your verified account.</p>
    <Field label="Job title"><input className={input} required maxLength={120} value={form.title} onChange={e => set('title', e.target.value)} /></Field>
    <div className="grid gap-3 sm:grid-cols-2">{Object.keys(choices).map(k => <Choice key={k} name={k} value={form[k]} onChange={v => set(k, v)} />)}</div>
    <Field label="Skills (comma separated)"><input className={input} required placeholder="React, JavaScript" value={form.skills} onChange={e => set('skills', e.target.value)} /></Field>
    <Field label="Job description"><textarea className={input} required rows={5} maxLength={5000} value={form.description} onChange={e => set('description', e.target.value)} /></Field>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.negotiable} onChange={e => set('negotiable', e.target.checked)} /> Salary negotiable</label>
    {!form.negotiable && <div className="grid gap-3 sm:grid-cols-2">{[['salaryMin','Minimum monthly salary (BDT)'],['salaryMax','Maximum monthly salary (BDT)']].map(([k,label]) => <Field key={k} label={label}><input className={input} type="number" min="0" max="1000000000" step="1" required value={form[k]} onChange={e => set(k,e.target.value)} /></Field>)}</div>}
    <Field label="Application deadline (Bangladesh time)"><input className={input} type="date" min={dayBD(new Date())} required value={form.deadline} onChange={e => set('deadline',e.target.value)} /></Field>
    <div className="flex gap-2"><button className={primary} disabled={busy}>{initial ? 'Save changes' : 'Publish job'}</button><button type="button" className={secondary} onClick={onCancel} disabled={busy}>Cancel</button></div>
  </form>;
}
function JobCard({ job, children, onDetails }) {
  return <article className={`${panel} grid gap-3`}>
    <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-xl font-semibold">{job.title}</h2><p className="text-slate-600">{job.company?.name || 'Company unavailable'} · {job.city}</p></div><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">{job.status}</span></div>
    <p className="text-sm">{job.category} · {job.jobType} · {job.experienceLevel}</p>
    <div className="flex flex-wrap gap-2">{job.skills.map(s => <span key={s} className="rounded bg-slate-100 px-2 py-1 text-xs">{s}</span>)}</div>
    <p className="font-semibold">{job.negotiable ? 'Salary negotiable' : `BDT ${money(job.salaryMin)} – ${money(job.salaryMax)} / month`}</p>
    <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{job.description}</p>
    <p className="text-xs text-slate-600">Posted by {job.postedBy?.fullName || 'Referrer'} · Deadline {dayBD(job.deadline)}</p>
    <div className="flex flex-wrap gap-2">{onDetails && <button className={secondary} onClick={onDetails}>View details</button>}{children}</div>
  </article>;
}
export default function JobBoard({ user, request, onLogout }) {
  const seeker = user.role === 'job_seeker';
  const approved = user.role === 'referrer' && user.verificationStatus === 'approved';
  const [tab, setTab] = useState(seeker ? (new URLSearchParams(window.location.search).has('saved') ? 'saved' : 'browse') : 'mine');
  const [filters, setFilters] = useState(emptyFilters);
  const [query, setQuery] = useState('');
  const [jobs, setJobs] = useState([]);
  const [savedIds, setSavedIds] = useState([]);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if ((!seeker && !approved) || !['browse','saved','mine'].includes(tab)) return;
    let active = true;
    setLoading(true); setError(''); setJobs([]);
    async function load() {
      try {
        const path = tab === 'browse' ? `/jobs${query ? `?${query}` : ''}` : `/jobs/${tab}`;
        const data = await request(path);
        const bookmarks = tab === 'browse' ? await request('/jobs/saved') : null;
        if (active) { setJobs(data.jobs); if (bookmarks) setSavedIds(bookmarks.jobs.map(j => j._id)); }
      } catch(e) { if (active) setError(e.message); }
      finally { if (active) setLoading(false); }
    }
    load(); return () => { active = false; };
  }, [tab, query, revision, seeker, approved, request]);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('job');
    if (!seeker || !id || !/^[a-f0-9]{24}$/i.test(id)) return;
    let active = true;
    request('/jobs/'+id).then(data=>{if(active)setDetail(data.job)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[seeker,request]);
  function navigate(next) { setTab(next); setEditing(null); setDetail(null); setError(''); setNotice(''); }
  async function act(fn, message, next) {
    setBusy(true); setError(''); setNotice('');
    try { await fn(); if (next) navigate(next); setNotice(message); setRevision(v => v + 1); }
    catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function search(e) {
    e.preventDefault();
    const q = Object.fromEntries(Object.entries(filters).filter(([,v]) => v.trim()));
    if (q.deadlineBefore) q.deadlineBefore = deadlineISO(q.deadlineBefore);
    setQuery(new URLSearchParams(q).toString()); setRevision(v=>v+1);
  }
  const updateFilter = (k,v) => setFilters(f => ({ ...f,[k]:v }));
  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <header className="border-b border-indigo-100 bg-white"><div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4"><a href="/dashboard" className="text-xl font-bold text-indigo-900">VouchWay.</a><div className="flex items-center gap-3 text-sm"><span>@{user.username}</span><a href="/dashboard" className={secondary}>Dashboard</a><button className={secondary} onClick={onLogout}>Log out</button></div></div></header>
    <section className="mx-auto grid max-w-5xl gap-5 px-5 py-8">
      <div><p className="text-xs font-bold uppercase tracking-widest text-indigo-700">Module 1 · Local opportunities</p><h1 className="mt-2 text-3xl font-bold">Local Job Board</h1><p className="mt-2 text-slate-600">Explore technology careers in Bangladesh.</p></div>
      {!seeker && !approved ? <div className={panel}>Only job seekers and approved referrers can use the job board. Referrer verification: {user.verificationStatus || 'not applicable'}.</div> : <>
        <nav className="flex flex-wrap gap-2">{(seeker ? [['browse','Browse jobs'],['saved','Saved jobs']] : [['mine','Manage jobs'],['post','Post a job']]).map(([k,label]) => <button key={k} disabled={busy} className={tab===k ? primary : secondary} onClick={()=>navigate(k)}>{label}</button>)}</nav>
        {seeker && <div className="flex flex-wrap gap-2"><a className={secondary} href="/remote-jobs">Explore remote jobs</a><a className={secondary} href="/job-alerts">Job alerts</a><a className={secondary} href="/salary-insights">Salary insights</a></div>}
        {seeker && tab==='saved' && <><SavedRemoteJobs request={request}/><h2 className="text-xl font-bold">Saved local jobs</h2></>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-green-800">{notice}</p>}
        {(tab==='post'||tab==='edit') ? <JobForm key={editing?._id || 'new'} initial={editing} busy={busy} onCancel={()=>navigate('mine')} onSubmit={body=>act(()=>request(editing?`/jobs/${editing._id}`:'/jobs',{method:editing?'PUT':'POST',body}),editing?'Job updated.':'Job published.','mine')} /> : <>
          {tab==='browse' && <form className={`${panel} grid gap-3`} onSubmit={search}>
            <div className="grid gap-3 sm:grid-cols-2">{[['keyword','Search title, description or skills'],['skill','Specific skill']].map(([k,label])=><Field key={k} label={label}><input className={input} value={filters[k]} onChange={e=>updateFilter(k,e.target.value)} /></Field>)}{Object.keys(choices).map(k=><Choice key={k} name={k} any value={filters[k]} onChange={v=>updateFilter(k,v)} />)}{[['minSalary','Minimum salary'],['maxSalary','Maximum salary']].map(([k,label])=><Field key={k} label={label}><input className={input} type="number" min="0" value={filters[k]} onChange={e=>updateFilter(k,e.target.value)} /></Field>)}<Field label="Deadline on or before"><input className={input} type="date" value={filters.deadlineBefore} onChange={e=>updateFilter('deadlineBefore',e.target.value)} /></Field></div>
            <div className="flex gap-2"><button className={primary}>Search jobs</button><button className={secondary} type="button" onClick={()=>{setFilters(emptyFilters);setQuery('');setRevision(v=>v+1);}}>Clear filters</button></div>
          </form>}
          {detail && <section className={`${panel} grid gap-2`}><div className="flex items-center justify-between"><h2 className="font-bold">Job details</h2><button className={secondary} onClick={()=>setDetail(null)}>Close details</button></div><JobCard job={detail}/></section>}
          {loading ? <p role="status">Loading jobs…</p> : <><p className="text-sm text-slate-600">{jobs.length} job(s)</p>{jobs.length===0 && <p className={panel}>No jobs found.</p>}{jobs.map(job=><JobCard key={job._id} job={job} onDetails={tab==='browse'?()=>act(async()=>setDetail((await request(`/jobs/${job._id}`)).job),'Job details loaded.'):undefined}>
            {tab==='browse' && <button className={secondary} disabled={busy} onClick={()=>{const saved=savedIds.includes(job._id);act(()=>request(`/jobs/${job._id}/save`,{method:saved?'DELETE':'POST'}),saved?'Job removed.':'Job saved.');}}>{savedIds.includes(job._id)?'Remove saved job':'Save job'}</button>}
            {tab==='saved' && <button className={secondary} disabled={busy} onClick={()=>act(()=>request(`/jobs/${job._id}/save`,{method:'DELETE'}),'Job removed.')}>Remove saved job</button>}
            {tab==='mine' && job.status==='open' && <><button className={secondary} disabled={busy} onClick={()=>{navigate('edit');setEditing(job);}}>Edit job</button><button className={secondary} disabled={busy} onClick={()=>{if(window.confirm('Close this job posting?'))act(()=>request(`/jobs/${job._id}/close`,{method:'PATCH'}),'Job closed.');}}>Close job</button></>}
          </JobCard>)}</>}
        </>}
      </>}
    </section>
  </main>;
}
