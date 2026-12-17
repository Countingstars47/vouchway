import {useState} from 'react';
const input='w-full rounded-lg border border-slate-300 p-2';
const primary='rounded-lg bg-indigo-700 px-4 py-2 text-white font-semibold disabled:opacity-50';
const secondary='rounded-lg border border-slate-300 bg-white px-3 py-2';
const panel='rounded-xl border border-slate-200 bg-white p-5 grid gap-3';
const fmt=n=>'৳'+Number(n).toLocaleString('en-BD');
export default function SalaryInsights({user,request,onLogout}){
  const [form,setForm]=useState({title:'',city:'',experienceLevel:'',region:''});
  const [result,setResult]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const select=(key,label,opts)=><label className="grid gap-1 text-sm">{label}<select className={input} value={form[key]} onChange={e=>set(key,e.target.value)}><option value="">Any</option>{opts.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>;
  async function calculate(e){e.preventDefault();setLoading(true);setResult(null);setError('');try{const data=await request('/salary-insights?'+new URLSearchParams(form));setResult(data)}catch(e){setError(e.message)}finally{setLoading(false)}}
  const max=Math.max(1,result?.local.max||0,result?.remote.max||0);
  return <main className="min-h-screen bg-slate-50 text-slate-900"><header className="border-b bg-white"><div className="mx-auto flex max-w-5xl justify-between p-5"><a href="/dashboard" className="text-xl font-bold text-indigo-900">VouchWay.</a><button className={secondary} onClick={onLogout}>Log out</button></div></header>
    <section className="mx-auto grid max-w-5xl gap-5 p-5"><nav className="flex flex-wrap gap-2">{[['/dashboard','Dashboard'],['/jobs','Local jobs'],['/remote-jobs','Remote jobs'],['/job-alerts','Job alerts']].map(([path,title])=><a key={path} className={secondary} href={path}>{title}</a>)}</nav>
    <h1 className="text-3xl font-bold">Salary Insights</h1>
    {user.role!=='job_seeker'?<p>Only job seekers can access salary insights.</p>:<>
    <p className="text-slate-600">Compare disclosed monthly salaries in BDT from VouchWay local and stored Jobicy postings.</p>
    <form className={panel} onSubmit={calculate}>
      <label className="grid gap-1 text-sm">Job title<input className={input} required minLength={2} maxLength={120} placeholder="Software Engineer" value={form.title} onChange={e=>set('title',e.target.value)}/></label>
      <div className="grid gap-3 sm:grid-cols-3">
        {select('city','Local city',['Dhaka','Chattogram','Sylhet','Khulna','Rajshahi','Remote'].map(v=>[v,v]))}
        {select('experienceLevel','Experience',[['fresher','Fresher'],['junior','Junior'],['mid','Mid-level'],['senior','Senior']])}
        {select('region','Remote region',[['apac','Asia-Pacific'],['europe','Europe'],['usa','USA'],['canada','Canada'],['latam','Latin America'],['worldwide','Worldwide']])}
      </div><button className={primary} disabled={loading}>{loading?'Calculating...':'Compare salaries'}</button>
    </form>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    {result&&<>
      {result.warning&&<p role="status" className="bg-amber-50 rounded-lg p-3">{result.warning}</p>}
      <section className="grid gap-4 sm:grid-cols-2">{[['Local',result.local,'bg-indigo-600'],['Remote',result.remote,'bg-teal-600']].map(([label,data,color])=><article className={panel} key={label}><h2 className="text-xl font-bold">{label}</h2><p>{data.count} eligible salary sample(s)</p>{!data.sufficient?<p className="text-slate-600">Not enough data (at least 3 postings required).</p>:['min','median','max'].map(key=><div key={key}><div className="flex justify-between text-sm"><span>{{min:'Lowest',median:'Median',max:'Highest'}[key]}</span><strong>{fmt(data[key])}</strong></div><div className="h-3 rounded bg-slate-100" role="meter" aria-label={label+' '+key+' monthly BDT'} aria-valuemin={0} aria-valuemax={max} aria-valuenow={data[key]}><div className={color+' h-full rounded'} style={{width:(data[key]/max*100)+'%'}}/></div></div>)}</article>)}</section>
      <p className="text-sm text-slate-600">Each listing contributes the midpoint of its disclosed salary range (or its sole disclosed bound). Annual pay is divided by 12. Negotiable, undisclosed, unsupported-period and unconvertible amounts are excluded. These are posting samples, not guaranteed market salaries. Bars share one scale.</p>
      {result.exchangeRateDate&&<p className="text-sm">Exchange rate date: {new Date(result.exchangeRateDate).toISOString().slice(0,10)}</p>}
    </>}
    <p className="text-xs text-slate-600">Remote data: <a className="underline" href="https://jobicy.com" target="_blank" rel="noreferrer">Jobicy</a> · <a className="underline" href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates By Exchange Rate API</a></p>
    </>}
    </section></main>
}
