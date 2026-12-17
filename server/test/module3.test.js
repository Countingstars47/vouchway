const test=require('node:test');
const assert=require('node:assert/strict');
const {validateAlert,localQuery,remoteQuery,isRecent,messageFor,deliver,WEEK}=require('../src/features/jobAlerts/alertLogic');
const {filters,titleRegex,localSalary,remoteSalary,stats,eligibleRemote}=require('../src/features/salaryInsights/salaryLogic');
const now=new Date('2026-12-17T00:00:00Z');
const alert=validateAlert({keyword:'React',city:'Dhaka',region:'apac',jobType:'full-time',scope:'both'});
test('alert validation accepts both sources and strips client ownership',()=>{
 assert.deepEqual(validateAlert({...alert,userId:'another',active:false}),alert);
 assert.throws(()=>validateAlert({...alert,keyword:''}));
 assert.throws(()=>validateAlert({...alert,city:'Invalid'}));
 assert.throws(()=>validateAlert({...alert,scope:'other'}));
 assert.throws(()=>validateAlert({...alert,jobType:'contract'}));
 assert.equal(validateAlert({...alert,scope:'remote',jobType:'contract'}).city,'');
});
test('local alert uses open jobs, city, type and seven-day publication window',()=>{
 const q=localQuery(alert,now);
 assert.equal(q.status,'open');assert.equal(q.city,'Dhaka');assert.equal(q.jobType,'full-time');
 assert.equal(+q.createdAt.$gte,+now-WEEK);assert.equal(+q.createdAt.$lte,+now);
 assert.equal(remoteQuery(alert).jobType,'full-time');assert.equal(remoteQuery(alert).region,'apac');
});
test('recent remote dates are bounded and missing dates rejected',()=>{
 assert.equal(isRecent(new Date(+now-WEEK),now),true);
 assert.equal(isRecent(new Date(+now-WEEK-1),now),false);
 assert.equal(isRecent(new Date(+now+1),now),false);
 assert.equal(isRecent(null,now),false);
});
test('digest has local details link and actual remote listing link',()=>{
 const data=messageFor(alert,[{_id:'123',title:'React dev',company:{name:'Local Co'},city:'Dhaka'}],[{title:'Remote developer',company:'Global Co',applyUrl:'https://jobicy.com/jobs/42'}],'https://vouchway.example');
 assert.match(data.text,/https:\/\/vouchway.example\/jobs\?job=123/);
 assert.match(data.text,/https:\/\/jobicy.com\/jobs\/42/);
});
function deps(local=[],remote=[],configured=true){
 let sent=[];
 return {sent,getUser:async()=>({email:'seeker@example.com',role:'job_seeker',accountStatus:'active'}),findLocal:async()=>local,findRemote:async()=>({jobs:remote}),configured:()=>configured,appUrl:()=>'https://example.com',send:async data=>{sent.push(data);return 'sent'}};
}
test('no matching jobs means no email',async()=>{
 const d=deps([], [{publishedAt:new Date(+now-WEEK-1)}]);
 assert.deepEqual(await deliver(alert,d,now),{status:'no_matches',count:0});
 assert.equal(d.sent.length,0);
});
test('digest sends only to owner and excludes old remote posts',async()=>{
 const d=deps([{_id:'1',title:'React',city:'Dhaka'}],[{publishedAt:now,title:'React remote',company:'X',applyUrl:'https://jobicy.com/jobs/1'},{publishedAt:new Date(+now-WEEK-1),title:'Outdated'}]);
 assert.deepEqual(await deliver(alert,d,now),{status:'sent',count:2});
 assert.equal(d.sent[0].to,'seeker@example.com');assert.doesNotMatch(d.sent[0].text,/Outdated/);
});
test('Gmail not configured does not claim successful delivery',async()=>{
 const d=deps([{_id:'1'}],[],false);
 assert.deepEqual(await deliver(alert,d,now),{status:'not_configured',count:1});
 assert.equal(d.sent.length,0);
});
test('paused or inactive account cannot receive digest',async()=>{
 const d=deps([{_id:'1'}]);
 d.getUser=async()=>({role:'job_seeker',accountStatus:'suspended'});
 assert.equal((await deliver(alert,d,now)).status,'inactive_account');assert.equal(d.sent.length,0);
});
test('remote-only alert never searches local jobs',async()=>{
 const d=deps();d.findLocal=async()=>{throw Error('unexpected local call')};
 assert.equal((await deliver({...alert,scope:'remote'},d,now)).status,'no_matches');
});
test('salary filters validate input and title metacharacters are literal',()=>{
 assert.equal(filters({title:' C++ '}).title,'C++');
 assert.throws(()=>filters({title:'a'}));
 assert.throws(()=>filters({title:'Engineer',city:'wrong'}));
 assert.equal(titleRegex('C++').test('Senior C++ Developer'),true);
 assert.equal(titleRegex('.*').test('Engineer'),false);
});
test('local salary midpoint excludes negotiable and invalid pay',()=>{
 assert.equal(localSalary({salaryMin:30000,salaryMax:50000}),40000);
 assert.equal(localSalary({negotiable:true,salaryMin:30000}),null);
 assert.equal(localSalary({salaryMin:50000,salaryMax:30000}),null);
});
test('remote annual currency conversion yields monthly BDT',()=>{
 assert.equal(remoteSalary({salaryMin:12000,salaryMax:24000,salaryCurrency:'USD',salaryPeriod:'yearly'},{USD:1,BDT:120}),180000);
 assert.equal(remoteSalary({salaryMin:50000,salaryCurrency:'BDT',salaryPeriod:'monthly'},null),50000);
 assert.equal(remoteSalary({salaryMin:20,salaryCurrency:'USD',salaryPeriod:'hourly'},{USD:1,BDT:120}),null);
 assert.equal(remoteSalary({salaryMin:12000,salaryCurrency:'USD',salaryPeriod:'yearly'},null),null);
});
test('statistics have correct odd and even median and insufficient data',()=>{
 assert.deepEqual(stats([100,200,300,null]),{count:3,sufficient:true,min:100,median:200,max:300});
 assert.equal(stats([100,200,300,400]).median,250);
 assert.deepEqual(stats([1,2,null]),{count:2,sufficient:false,min:null,median:null,max:null});
});
test('remote region and experience match',()=>{
 assert.equal(eligibleRemote({level:'Midweight',region:'Europe'},{experienceLevel:'mid',region:'europe'}),true);
 assert.equal(eligibleRemote({level:'Senior',region:'USA'},{experienceLevel:'mid',region:'europe'}),false);
});
