const BASE_URL = 'https://jobicy.com/api/jobs';
let queue = Promise.resolve();
let nextRequest = 0;
function requestPage(params) {
  const run = queue.then(async () => {
    if (nextRequest - Date.now() > 2000) throw Object.assign(new Error('Jobicy rate limit reached. Please try later.'), {status:502});
    await new Promise(resolve => setTimeout(resolve, Math.max(0, nextRequest - Date.now())));
    nextRequest = Date.now() + 1100;
    const response = await fetch(`${BASE_URL}?${params}`, { signal: AbortSignal.timeout(15000) });
    if (response.status === 429) {
      const retry = Number(response.headers.get('Retry-After'));
      nextRequest = Math.max(nextRequest, Date.now() + (Number.isFinite(retry) && retry > 0 ? retry * 1000 : 60000));
      throw Object.assign(new Error('Jobicy rate limit reached. Please try again later.'), {status:502});
    }
    if (!response.ok) throw Object.assign(new Error(`Jobicy unavailable (${response.status}). Please try again later.`), { status: 502 });
    const data = await response.json();
    if (!Array.isArray(data.jobs)) throw Object.assign(new Error('Invalid Jobicy response.'), { status: 502 });
    return data;
  });
  queue = run.catch(() => {});
  return run;
}
async function fetchRemotePages(filters = {}) {
  const params = new URLSearchParams({ count: '100' });
  for (const [key, name] of [['keyword','tag'],['region','geo'],['industry','industry'],['jobType','type'],['level','level']]) if (filters[key]) params.set(name, filters[key]);
  const jobs = new Map();
  let cursor = null;
  for (let page = 0; page < 3; page++) {
    if (cursor) params.set('cursor', cursor);
    const data = await requestPage(params);
    for (const job of data.jobs) if (job?.id != null) jobs.set(String(job.id), job);
    cursor = data.nextCursor || null;
    if (!cursor) break;
  }
  return { jobs: [...jobs.values()], truncated: Boolean(cursor) };
}
async function fetchRemoteJobs(filters) { return (await fetchRemotePages(filters)).jobs; }
module.exports = { fetchRemoteJobs, fetchRemotePages };
