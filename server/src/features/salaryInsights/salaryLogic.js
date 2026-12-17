const {cities,levels}=require('../../utils/jobInput');
const invalid=message=>Object.assign(new Error(message),{status:400});
function filters(query={}) {
  const {title,city='',experienceLevel='',region=''}=query;
  if(typeof title!=='string'||title.trim().length<2||title.trim().length>120) throw invalid('Enter a job title (2–120 characters).');
  if(typeof city!=='string'||(city&&!cities.includes(city))) throw invalid('Invalid city.');
  if(typeof experienceLevel!=='string'||(experienceLevel&&!levels.includes(experienceLevel))) throw invalid('Invalid experience level.');
  if(typeof region!=='string'||(region&&!['apac','europe','usa','canada','latam','worldwide'].includes(region))) throw invalid('Invalid remote region.');
  return {title:title.trim(),city,experienceLevel,region};
}
const titleRegex=title=>new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');
function midpoint(min,max) {
  const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
  if(valid(min)&&valid(max)) return min<=max?(min+max)/2:null;
  return valid(min)?min:valid(max)?max:null;
}
function localSalary(job) {return job.negotiable ? null : midpoint(job.salaryMin,job.salaryMax);}
function remoteSalary(job,rates) {
  const amount=midpoint(job.salaryMin,job.salaryMax);
  if(amount===null) return null;
  const period=String(job.salaryPeriod||'').toLowerCase();
  const divisor=['yearly','annual','annually','year'].includes(period)?12:['monthly','month'].includes(period)?1:null;
  if(!divisor) return null;
  const currency=job.salaryCurrency;
  if(currency==='BDT') return amount/divisor;
  if(!(rates?.[currency]>0&&rates?.BDT>0)) return null;
  return amount/rates[currency]*rates.BDT/divisor;
}
function stats(values) {
  const sorted=values.filter(v=>typeof v==='number'&&Number.isFinite(v)&&v>0).sort((a,b)=>a-b);
  const count=sorted.length;
  if(count<3)return {count,sufficient:false,min:null,median:null,max:null};
  const mid=Math.floor(count/2);
  return {count,sufficient:true,min:Math.round(sorted[0]),median:Math.round(count%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2),max:Math.round(sorted[count-1])};
}
const remoteLevel={fresher:/entry.?level/i,junior:/junior/i,mid:/mid/i,senior:/senior/i};
const regionLabels={apac:/asia|apac|pacific/i,europe:/europe/i,usa:/usa|united states/i,canada:/canada/i,latam:/latin america|latam/i,worldwide:/worldwide|anywhere|global/i};
function eligibleRemote(job,filter) {
  return (!filter.experienceLevel||remoteLevel[filter.experienceLevel].test(job.level||'')) &&
    (!filter.region||regionLabels[filter.region].test(job.region||''));
}
module.exports={filters,titleRegex,localSalary,remoteSalary,stats,eligibleRemote};
