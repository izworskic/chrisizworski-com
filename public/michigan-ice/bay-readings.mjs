// All calendar boundaries are Michigan-local. A chart, a wind observation and
// a forecast can fail independently. None of them measures on-ice conditions.
import {day,offset,fresh} from '../assets/winter-trip-core.mjs';
export const BAYS={
  'saginaw-bay':{name:'Saginaw Bay',buoy:'SBLM4',station:'Saginaw Bay Light',airport:'KMBS',land:'MBS International',lat:43.76,lon:-83.86,
    detail:'The inner bay and the water out toward Lake Huron can have different cover. A chart cannot resolve a crack between shore and your fishing spot.'},
  'tawas-bay':{name:'Tawas Bay',buoy:'TAWM4',station:'Tawas Point',airport:'KOSC',land:'Oscoda–Wurtsmith',lat:44.27,lon:-83.50,
    detail:'These samples are inside Tawas Bay. Conditions beyond Tawas Point on open Lake Huron can be different.'},
  'thunder-bay':{name:'Thunder Bay · Alpena',buoy:'TBIM4',station:'Thunder Bay Island',airport:'KAPN',land:'Alpena County Regional',lat:45.064,lon:-83.431,
    detail:'The island station is exposed to Lake Huron. Its wind can differ from Alpena Harbor. The river mouth and small shoreline pockets are unresolved.'}
};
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
  const rows=packet?.id===bay.buoy&&Array.isArray(packet.samples)?packet.samples.filter(r=>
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
  return {issued:f.issuedAt,blocks,count,thaw,turn};
}
export function bayReadings(slug,{ice,wind,weather},now=Date.now()){
  const bay=BAYS[slug],month=Number(day(now).slice(5,7));
  if(!Object.hasOwn(BAYS,slug)||month>=4&&month<=10)return null;
  const ok=ice?.ok===true&&ice.iceSeason===true&&fresh(ice.generatedAt,3,now);
  const chart=ok&&ice.observed?.regions?.[slug];
  const usable=chart?.slug===slug&&chart.scope==='local-bay'&&chart.available===true&&chart.supported===true&&
    chart.stale===false&&fresh(chart.validAt,48,now)&&typeof chart.rangeLabel==='string'&&chart.rangeLabel.trim()&&
    Number.isInteger(chart.samplesMatched)&&Number.isInteger(chart.samplesExpected)&&chart.samplesMatched>0&&
    chart.samplesMatched<=chart.samplesExpected;
  const sectors=usable&&Array.isArray(chart.sectors)?chart.sectors.filter(s=>s&&Number.isInteger(s.matched)&&
    Number.isInteger(s.total)&&s.total>0&&s.matched>=0&&s.matched<=s.total&&typeof s.name==='string'):[];
  const airport=weather?.ok===true&&weather.active===true&&weather.slug===slug&&weather.station===bay.airport?weather.airport:null;
  return {chart:usable?chart:null,sectors,wind:windAt(bay,wind,airport,now),
    week:weatherWeek(weather,slug,now),forecast:ok?outlook(ice,slug,now):null};
}
