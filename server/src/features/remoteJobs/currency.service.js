let cache, pending;
async function getRates() {
  if (cache && Date.now() < cache.expires) return cache.rates;
  if (!pending) pending = (async () => {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {signal:AbortSignal.timeout(12000)});
    if (!res.ok) throw new Error('Exchange rates unavailable');
    const data = await res.json();
    if (data.result !== 'success' || !(data.rates?.USD > 0) || !(data.rates?.BDT > 0)) throw new Error('Invalid exchange rates');
    const date = new Date(data.time_last_update_unix * 1000);
    if (!Number.isFinite(+date)) throw new Error('Invalid exchange-rate date');
    cache = {rates:data.rates, date, expires:Math.max(Date.now()+3600000, data.time_next_update_unix*1000 || 0)};
    return cache.rates;
  })().finally(()=>{pending=null});
  return pending;
}
const getRateDate = () => cache?.date || null;
async function convertToBDT(amount,currency) {
  const rates = await getRates();
  if (!Number.isFinite(amount) || !(rates[currency] > 0)) throw new Error('Unsupported conversion');
  return Math.round(amount / rates[currency] * rates.BDT);
}
module.exports = {getRates,getRateDate,convertToBDT};
