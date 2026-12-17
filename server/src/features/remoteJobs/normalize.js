const text = value => String(value ?? '').trim();
const clean = value => text(value).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<\/(p|div|h[1-6]|li)>|<br\s*\/?\s*>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, m => ({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' ','&#39;':"'"})[m]).trim();
const array = value => (Array.isArray(value) ? value : value ? [value] : []).map(text).filter(Boolean);
const salary = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) || Number(value) <= 0 ? null : Number(value);
function filters(query = {}) {
  const result = {};
  for (const key of ['keyword','region','industry','level']) {
    if (query[key] == null) { result[key] = ''; continue; }
    if (typeof query[key] !== 'string' || query[key].length > 140) throw Object.assign(new Error('Invalid search filter.'), { status: 400 });
    result[key] = query[key].trim().toLowerCase();
    if (['region','industry'].includes(key) && !/^[a-z0-9-]*$/.test(result[key])) throw Object.assign(new Error('Invalid search filter.'), { status: 400 });
  }
  if (result.keyword && result.keyword.length < 2) throw Object.assign(new Error('Enter at least two search characters.'), {status:400});
  return result;
}
function normalize(raw, rates, rateDate) {
  if (!raw || raw.id == null || !text(raw.jobTitle) || !text(raw.companyName)) return null;
  let url;
  try { url = new URL(raw.url); if (url.protocol !== 'https:' && url.protocol !== 'http:') return null; } catch { return null; }
  const salaryMin = salary(raw.salaryMin), salaryMax = salary(raw.salaryMax);
  const currency = text(raw.salaryCurrency).toUpperCase() || null;
  const convert = n => n == null ? null : currency === 'BDT' ? n : rates?.[currency] > 0 && rates?.BDT > 0 ? Math.round(n / rates[currency] * rates.BDT) : null;
  const date = new Date(raw.pubDate);
  return { externalId: text(raw.id), title: text(raw.jobTitle), company: text(raw.companyName), industry: array(raw.jobIndustry), jobType: array(raw.jobType), region: text(raw.jobGeo), level: text(raw.jobLevel), description: clean(raw.jobDescription), excerpt: clean(raw.jobExcerpt), salaryMin, salaryMax, salaryCurrency: currency, salaryPeriod: text(raw.salaryPeriod).toLowerCase() || null, salaryMinBDT: convert(salaryMin), salaryMaxBDT: convert(salaryMax), exchangeRateDate: rates && currency !== 'BDT' && (convert(salaryMin) != null || convert(salaryMax) != null) ? rateDate : null, publishedAt: Number.isFinite(+date) ? date : null, applyUrl: url.href, source: 'Jobicy' };
}
function matchesLevel(job, level) { return !level || text(job.level).toLowerCase().replace(/[^a-z0-9]/g,'') === level.toLowerCase().replace(/[^a-z0-9]/g,''); }
module.exports = { filters, normalize, matchesLevel };
