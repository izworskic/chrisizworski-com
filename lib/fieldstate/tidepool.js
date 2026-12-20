'use strict';

// Only the tidepool client uses these policies. CO-OPS hourly and high/low
// predictions are local civil time, feet relative to MLLW. Observations are
// independent snapshots. Never project today's measured offset onto a visit.
const { number } = require('@izworskic/national-outdoor-core/observations/v1');
const { fitWindows } = require('@izworskic/national-outdoor-core/windows/v1');
const { localInstant } = require('../../public/assets/ferry-planning-core');
const { localDate, addDays, riseSet } = require('../../public/assets/daylight-core');
const { formatHour } = require('./solar');
const minute = 60000, hour = 60 * minute;
const latest = 18 * minute; // CO-OPS date=latest
const cache = 10 * minute;
const round = v => Math.round(v * 100) / 100;
const unknown = date => ({ date, state:'unknown', points:[], windows:[] });

// A local label alone cannot disambiguate a repeated hour. Hold that day,
// including a nominal 24-row response on a 23/25-hour clock change.
function midnight(date, zone) {
  const start = localInstant(date,'00:00',zone);
  const end = localInstant(addDays(date,1),'00:00',zone);
  return start != null && end - start === 24 * hour ? start : null;
}

function daylight(spot,date) {
  const {rise,set} = riseSet(date,spot.lat,spot.lon,spot.timeZone);
  return Number.isFinite(rise) && Number.isFinite(set) && rise < set
    ? {startMs:Math.ceil(rise/minute)*minute,endMs:Math.floor(set/minute)*minute} : null;
}

function readDay(spot,date,rows,nowMs,checkedMs) {
  const start = midnight(date,spot.timeZone);
  const light = daylight(spot,date);
  if (start == null || !light || rows.length !== 24) return unknown(date);
  const points = [], ranges = [];
  let first;
  for (let h=0; h<24; h++) {
    const t = date+' '+String(h).padStart(2,'0')+':00';
    const predFt = number(rows[h]?.v);
    if (rows[h]?.t !== t || predFt == null || Math.abs(predFt)>100) return unknown(date);
    const ms = start+h*hour;
    const exposed = predFt <= spot.exposeFt;
    const isDaylight = ms >= light.startMs && ms < light.endMs;
    points.push({t,date,hour:h,ms,predFt,isDaylight,exposed,prime:predFt<=spot.primeFt});
    if (exposed) first ??= ms;
    if ((!exposed || h===23) && first != null) {
      const endMs = exposed ? ms : ms-hour;
      if (endMs>first) ranges.push({startMs:first,endMs});
      first = null;
    }
  }
  const subject = 'tide:'+spot.id+':'+date;
  // The finder displays a remaining interval, with no assumed trip length.
  // An exact end is elapsed. Never add together separate qualifying spans.
  const fit = fitWindows({subject,nowMs,durationMs:1,required:['tide','daylight'],sources:[
    {id:'tide',kind:'report',subject,checkedMs,expiresMs:checkedMs+cache,
      ...(ranges.length ? {state:'ranges',ranges} : {state:'none'})},
    {id:'daylight',kind:'constraint',subject,state:'ranges',ranges:[light]}
  ]});
  if (fit.status==='unknown') return unknown(date);
  const windows = fit.windows.map(({startMs,endMs,starts})=>{
    const original = ranges.find(r=>r.startMs<=startMs && r.endMs>=endMs);
    const from = Math.max(original.startMs,light.startMs);
    const samples = points.filter(p=>p.ms>=startMs && p.ms<=endMs);
    const low = samples.length ? Math.min(...samples.map(p=>p.predFt)) : null;
    const label = ms=>formatHour((ms-start)/hour);
    return {date,startMs:from,endMs,ongoing:starts.includes('now'),start:label(from),end:label(endMs),
      startT:date+' '+new Date(from-start).toISOString().slice(11,16),
      endT:date+' '+new Date(endMs-start).toISOString().slice(11,16),minPredFt:low};
  });
  return {date,state:windows.length?'window':fit.reason==='elapsed'?'elapsed':'none',points,windows};
}

function reading(row,zone,nowMs,min,max) {
  if (typeof row?.t!=='string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(row.t)) return null;
  const [date,time] = row.t.split(' ');
  const ms = localInstant(date,time,zone);
  const value = number(row.v);
  if (ms==null || ms>nowMs || nowMs-ms>=latest || value==null || value<min || value>max ||
      midnight(date,zone)==null) return null;
  return {value,ms,time:row.t};
}

function lowCalendar(spot,hilo,today,nowMs) {
  const events = new Map();
  const last = addDays(today,13);
  for (const item of Array.isArray(hilo)?hilo:[]) {
    if (item?.type!=='L' || typeof item.t!=='string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(item.t)) continue;
    const [date,time] = item.t.split(' ');
    if (date<today || date>last) continue;
    const ms = localInstant(date,time,spot.timeZone);
    if (ms==null || ms<=nowMs || midnight(date,spot.timeZone)==null) continue;
    const light = daylight(spot,date), predictedFt = number(item.v);
    if (events.has(ms) || predictedFt==null || predictedFt < -100 || predictedFt>spot.exposeFt ||
        !light || ms<light.startMs || ms>=light.endMs) events.set(ms,null);
    else events.set(ms,{ms,date,time:formatHour(+time.slice(0,2)+Number(time.slice(3))/60),predictedFt});
  }
  return [...events.values()].filter(Boolean).sort((a,b)=>a.ms-b.ms).slice(0,12);
}

function analyzeTidepoolSpot(spot,{station,hourly=[],hilo=[],level,temp,nowMs=Date.now(),checkedMs=nowMs}) {
  const today = localDate(nowMs,spot.timeZone);
  const tomorrow = addDays(today,1);
  const valid = station===spot.station && Number.isSafeInteger(checkedMs) && checkedMs<=nowMs && nowMs<checkedMs+cache;
  const hasHourly = valid && Array.isArray(hourly) && hourly.length>0 && hourly.length<=50;
  const days = [today,tomorrow].map(date=>hasHourly
    ? readDay(spot,date,hourly.filter(r=>typeof r?.t==='string' && r.t.startsWith(date+' ')),nowMs,checkedMs) : unknown(date));
  const curve = days.flatMap(d=>d.points);
  const windows = days.flatMap(d=>d.windows);
  const nextWindow = windows[0] || null;
  const obs = valid ? reading(level,spot.timeZone,nowMs,-100,100) : null;
  const water = valid ? reading(temp,spot.timeZone,nowMs,20,120) : null;
  const same = obs && curve.find(p=>p.ms===obs.ms);
  const anomalyFt = same ? round(obs.value-same.predFt) : null;
  // Keep the original offset diagnostic for exact-hour comparisons only.
  // It never determines which hours qualify or what the visitor sees.
  if (nextWindow) nextWindow.minAdjFt = nextWindow.minPredFt!=null && anomalyFt!=null && nextWindow.date===today
    ? round(nextWindow.minPredFt+anomalyFt) : null;
  const calendar = valid ? lowCalendar(spot,hilo,today,nowMs) : [];
  const heights = curve.map(p=>p.predFt);
  const min = Math.min(...heights);
  const maxRangeFt = heights.length ? round(Math.max(...heights)-min) : null;
  const tideClass = !heights.length ? null : min<=-1.2 || maxRangeFt>=11.5 ? 'KING / SPRING TIDE'
    : min<=-0.3 ? 'SPRING MINUS TIDE' : min<=0.6 ? 'MODERATE LOW' : 'NEAP TIDE';
  const expiresMs = Math.min(checkedMs+cache,localInstant(tomorrow,'00:00',spot.timeZone),
    ...[obs,water].filter(Boolean).map(r=>r.ms+latest),
    ...[nextWindow?.startMs,nextWindow?.endMs,calendar[0]?.ms].filter(ms=>ms>nowMs));
  return {version:'tidepool-2.3',spotId:spot.id,name:spot.name,state:spot.state,station:spot.station,
    timeZone:spot.timeZone,authorityUrl:spot.authorityUrl,exposeFt:spot.exposeFt,primeFt:spot.primeFt,
    status:!curve.length?'UNAVAILABLE':'CAUTION',checkedMs,expiresMs,
    observedFt:obs?.value??null,observedAt:obs?.time??null,observedMs:obs?.ms??null,anomalyFt,
    waterTempF:water?.value??null,waterTempAt:water?.time??null,
    tideClass,maxRangeFt,hasHourly,days:days.map(({date,state})=>({date,state})),curve,nextWindow,calendar};
}

async function fetchTidepool(spot,fetchImpl) {
  const checkedMs = Date.now();
  const date = localDate(checkedMs,spot.timeZone).replaceAll('-','');
  const base = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station='+spot.station+
    '&units=english&format=json&time_zone=lst_ldt&application=ChrisIzworski_Tidepool';
  async function get(params) {
    try {
      const response = await fetchImpl(base+'&'+params,{signal:AbortSignal.timeout(5500)});
      if (!response.ok) return null;
      const body = await response.json();
      if (!body || body.error || (body.metadata && body.metadata.id!==spot.station)) return null;
      return body;
    } catch { return null; }
  }
  const forecast = 'product=predictions&datum=MLLW&begin_date='+date;
  const [h,l,o,w] = await Promise.all([get(forecast+'&range=48&interval=h'),
    get(forecast+'&range=336&interval=hilo'),get('date=latest&product=water_level&datum=MLLW'),
    get('date=latest&product=water_temperature')]);
  function sample(body,level) {
    if (body?.metadata?.id!==spot.station || !Array.isArray(body.data) || body.data.length!==1) return null;
    const r=body.data[0];
    if (!r || (level && (!['p','v'].includes(r.q) || !/^\d+,0,0,0$/.test(r.f) ||
        (r.q==='v' && r.f!=='0,0,0,0'))) || (!level && r.f!=null && !/^0(,0)*$/.test(r.f))) return null;
    return r;
  }
  return analyzeTidepoolSpot(spot,{station:spot.station,checkedMs,hourly:h?.predictions,
    hilo:l?.predictions,level:sample(o,true),temp:sample(w,false)});
}
module.exports = { analyzeTidepoolSpot, fetchTidepool };
