'use strict';
// One public two-day Michigan request, independent of town and trip origin.
// ACIS snwd = measured snow on the ground. snow = daily snowfall, never depth.
const ACIS = 'https://data.rcc-acis.org/MultiStnData';
const dayFormat = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Detroit'});
function daysAt(now) {
  const today = dayFormat.format(now);
  return [new Date(Date.parse(today) - 86400000).toISOString().slice(0,10), today];
}
function reading(raw) {
  if (raw === 'T') return 'T';
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  if (!/^(?:\d+|\d*\.\d+)$/.test(String(raw).trim())) return null;
  const n = Number(raw);
  return n >= 0 && n <= 300 ? n : null;
}
function stations(raw) {
  if (!Array.isArray(raw?.data)) throw Error('ACIS returned no data array');
  const rows = new Map();
  for (const item of raw.data) {
    const m = item?.meta;
    if (m?.state !== 'MI' || !Array.isArray(m.ll) || !Number.isInteger(m.uid) ||
        typeof m.name !== 'string' || !m.name.trim() || !Array.isArray(item.data) || item.data.length !== 2) continue;
    const [lon,lat] = m.ll;
    if (!Number.isFinite(lat) || lat < 41.5 || lat > 48.5 || !Number.isFinite(lon) || lon < -91 || lon > -82) continue;
    const days = item.data.map(row => Array.isArray(row) ? [reading(row[0]),reading(row[1])] : [null,null]);
    if (days.every(row => row[0] === null)) continue;
    rows.set(m.uid,{id:m.uid,name:m.name.trim().slice(0,85),lat,lon,days});
  }
  return Array.from(rows.values());
}
module.exports = async function depth(req,res) {
  res.setHeader('X-Robots-Tag','noindex');
  if (req.method !== 'GET') {
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'GET only'});
  }
  const now = new Date(), dates = daysAt(now);
  const query = {state:'MI',sdate:dates[0],edate:dates[1],elems:['snwd','snow'],
    meta:['name','ll','sids','uid','state','county'],output:'json'};
  try {
    const response = await fetch(ACIS+'?params='+encodeURIComponent(JSON.stringify(query)), {
      headers:{Accept:'application/json','User-Agent':'Michigan snow station map (https://chrisizworski.com/michigan-snow-depth/)'},
      signal:AbortSignal.timeout(8500)
    });
    if (!response.ok) throw Error('ACIS unavailable');
    const rows = stations(await response.json());
    res.setHeader('Cache-Control','public, max-age=60, s-maxage=1800, stale-while-revalidate=300');
    return res.status(200).json({checked:now.toISOString(),dates,rows,source:ACIS});
  } catch {
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=60');
    return res.status(503).json({error:'Station readings temporarily unavailable'});
  }
};
module.exports._test = {reading,stations,daysAt};
