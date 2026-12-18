// All calendar boundaries are Michigan-local. A chart, a wind observation and
// a forecast can fail independently. None of them measures on-ice conditions.
import {day,offset,fresh} from '../assets/winter-trip-core.mjs';
import {WATERS as BAYS} from './waters.mjs';
export {BAYS};
const hour=3600000;
const dirs='N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ');
const between=(v,low,high)=>Number.isFinite(v)&&v>=low&&v<=high;
const mph=m=>Math.round(m*2.236936);
const direction=deg=>between(deg,0,360)?dirs[Math.round(deg/22.5)%16]:null;
function observation(row,now){
  if(!between(row?.t,now-90*60000,now)||!between(row.wind_spd,0,80))return null;
  return {at:row.t,mph:mph(row.wind_spd),gust:between(row.wind_gst,row.wind_spd,100)?mph(row.wind_gst):null,
    from:row.wind_spd>0?direction(row.wind_dir):null};
}
export function windAt(bay,packet,airport,now){
  const rows=bay.buoy&&packet?.id===bay.buoy&&Array.isArray(packet.samples)?packet.samples.filter(r=>
    between(r?.t,now-6*hour,now)&&between(r.wind_spd,0,80)).sort((a,b)=>b.t-a.t):[];
  const reading=observation(rows[0],now);
  // A motionless, directionless gauge for hours is ambiguous, especially
  // during winter. Do not label it calm or infer an offshore direction.
  const flat=rows.length>=6 && rows[0].t-rows.at(-1).t>=2*hour &&
    rows.every(r=>r.wind_spd===0&&!direction(r.wind_dir));
  if(reading&&!flat){
    const prior=rows.find(r=>Math.abs(reading.at-r.t-3*hour)<=15*60000);
    const earlier=prior?observation(prior,reading.at-3*hour+15*60000):null;
    return {...reading,source:bay.station,offWater:false,earlier};
  }
  const backup=airport?.station===bay.airport&&observation(airport,now);
  return backup?{...backup,source:bay.land,offWater:true}:null;
}

export function weatherWeek(packet,slug,now){
  const today=day(now);
  const valid=packet?.ok===true&&packet.active===true&&packet.slug===slug&&packet.station===BAYS[slug].airport&&
    (packet.climate||packet.station)===(BAYS[slug].climate||BAYS[slug].airport)&&
    packet.today===today&&Array.isArray(packet.days);
  return Array.from({length:7},(_,i)=>{
    const date=offset(today,i-7);
    const found=valid?packet.days.filter(d=>d?.date===date):[];
    const row=found[0];
    if(found.length!==1||!between(row?.low,-100,140)||!between(row.high,row.low,140))return {date};
    const {low,high}=row;
    return {date,low,high,state:high<=32?'cold':low>32?'mild':'cross'};
  });
}

export function outlook(packet,slug,now){
  const f=packet?.forecast;
  if(f?.region!==slug||!fresh(f.issuedAt,6,now)||!Array.isArray(f.bayHours))return null;
  const start=Math.floor(now/hour)*hour;
  // The official grid fallback sometimes starts at the next whole hour.
  const first=f.bayHours.some(r=>Date.parse(r?.t)===start)?start:start+hour;
  const hours=Array.from({length:24},(_,i)=>{
    const t=first+i*hour;
    const found=f.bayHours.filter(r=>Date.parse(r?.t)===t);
    const r=found.length===1?found[0]:null;
    return {t,temp:between(r?.tempF,-100,150)?r.tempF:null,
      mph:between(r?.mph,0,200)?r.mph:null,from:dirs.includes(r?.from)?r.from:null};
  });
  const blocks=[0,6,12,18].map(i=>{
    const slice=hours.slice(i,i+6);
    const temps=slice.map(r=>r.temp).filter(Number.isFinite);
    const winds=slice.filter(r=>r.mph!==null);
    const peak=winds.sort((a,b)=>b.mph-a.mph)[0];
    return {at:slice[0].t,temps:temps.length,thaw:temps.filter(t=>t>32).length,
      low:temps.length?Math.round(Math.min(...temps)):null,high:temps.length?Math.round(Math.max(...temps)):null,
      winds:winds.length,peak};
  });
  const count=hours.filter(h=>h.temp!==null).length;
  const thaw=hours.filter(h=>h.temp>32).length;
  if(!count&&!blocks.some(b=>b.winds))return null;
  const turn=hours.find((h,i)=>i&&h.temp!==null&&hours[i-1].temp!==null&&(h.temp>32)!==(hours[i-1].temp>32));
  // An incomplete series cannot establish the strongest wind of the day.
  const peak=hours.every(h=>h.mph!==null)?hours.reduce((a,b)=>a.mph>=b.mph?a:b):null;
  return {issued:f.issuedAt,blocks,count,thaw,turn,peak};
}
export function bayReadings(slug,{ice,wind,weather},now=Date.now()){
  const bay=BAYS[slug],month=Number(day(now).slice(5,7));
  if(!Object.hasOwn(BAYS,slug)||month>=4&&month<=10)return null;
  const ok=ice?.ok===true&&ice.iceSeason===true&&fresh(ice.generatedAt,3,now);
  const chart=ok&&ice.observed?.regions?.[slug];
  const usable=!!bay.lake&&chart?.slug===slug&&chart.scope==='local-bay'&&chart.available===true&&chart.supported===true&&
    chart.stale===false&&fresh(chart.validAt,48,now)&&typeof chart.rangeLabel==='string'&&chart.rangeLabel.trim()&&
    Number.isInteger(chart.samplesMatched)&&Number.isInteger(chart.samplesExpected)&&chart.samplesMatched>0&&
    chart.samplesMatched<=chart.samplesExpected;
  const summary=usable?sectorSummary(bay,chart):null;
  // Older responses can supply a regional range only. A contradictory
  // per-point response must not silently fall back to that range.
  const coherent=usable&&(!(chart.pointClasses||chart.sectors)||summary);
  const airport=weather?.ok===true&&weather.active===true&&weather.slug===slug&&weather.station===bay.airport?weather.airport:null;
  return {chart:coherent?chart:null,sectors:summary?.sectors||[],summary,wind:windAt(bay,wind,airport,now),
    week:weatherWeek(weather,slug,now),forecast:ok?outlook(ice,slug,now):null};
}

// Count only complete Michigan calendar days *after* a visitor's report.
// The observation time that day is unknown. Today's partial day and NWS
// predictions must never enter a measured high, a streak or a gap count.
export function sinceReport(view,reportDate,now=Date.now(),allowToday=false){
  if(!view||!Array.isArray(view.week))return null;
  const today=day(now);
  const dates=Array.from({length:7},(_,i)=>offset(today,i-7));
  if(reportDate!==null&&!(allowToday&&reportDate===today)&&!dates.includes(reportDate))return null;
  const interval=reportDate?dates.filter(d=>d>reportDate):dates.slice(-3);
  const readings=interval.flatMap(date=>{
    const rows=view.week.filter(r=>r?.date===date);
    const row=rows[0];
    return rows.length===1&&between(row?.low,-100,140)&&between(row.high,row.low,140)?[row]:[];
  });
  const warm=readings.filter(r=>r.high>32);
  const missing=interval.length-readings.length;
  const state=!interval.length?'same-day':warm.length?'above':missing?'gap':'cold';
  const chartDay=view.chart?day(Date.parse(view.chart.validAt)):null;
  const chartOrder=!chartDay||!reportDate?null:
    chartDay>reportDate?'later':chartDay<reportDate?'earlier':'same';
  const f=view.forecast;
  return {state,missing,observed:readings.length,above:warm.length,lastWarm:warm.at(-1)||null,
    start:interval[0]||null,end:interval.at(-1)||null,chartOrder,
    // A discontinuous forecast cannot establish the first crossing.
    forecast:f?.count===24?{thaw:f.thaw,turn:f.turn?.t??null,rising:f.turn?f.turn.temp>32:null}:null};
}

// A named sector is only comparable when the exact sampling grid and
// its per-point labels agree. Never estimate a percent of a bay from a count.
export function sectorSummary(bay,chart){
  if(!bay?.lake||!chart||chart.sampleSet!==bay.sampleSet||
    !Array.isArray(chart.pointClasses)||!Array.isArray(chart.sectors))return null;
  const groups=Object.entries(bay.sectors);
  const points=chart.pointClasses;
  if(points.length!==chart.samplesExpected||groups.length!==chart.sectors.length||
    points.filter(Boolean).length!==chart.samplesMatched)return null;
  const classes=['ice-free water','less than 1/10 ice','1/10–3/10 ice','4/10–6/10 ice',
    '7/10–8/10 ice','9/10–10/10 ice','fast ice'];
  if(points.some(p=>p!==null&&!classes.includes(p)))return null;
  function range(values){
    const labels=values.filter(Boolean).sort((a,b)=>classes.indexOf(a)-classes.indexOf(b));
    return !labels.length?null:labels[0]===labels.at(-1)?labels[0]:labels[0]+' to '+labels.at(-1);
  }
  if(chart.rangeLabel!==range(points))return null;
  let at=0;
  const sectors=[];
  for(const [name,coords] of groups){
    const cells=points.slice(at,at+coords.length),row=chart.sectors[sectors.length];
    const matched=cells.filter(Boolean).length;
    if(row?.name!==name||row.total!==coords.length||row.matched!==matched||row.cover!==range(cells))return null;
    sectors.push({...row,cells});
    at+=coords.length;
  }
  if(at!==points.length)return null;
  const gaps=sectors.filter(s=>s.matched<s.total).map(s=>s.name);
  const mixed=new Set(points.filter(Boolean)).size>1;
  return {sectors,gaps,mixed};
}
