// Only use stations attached to a configured water.
import {WATERS} from '../../public/michigan-ice/waters.mjs';
import {acisRange} from './thermal.mjs';
import {michiganIceClock} from './season.mjs';
export const AIRPORTS=Object.fromEntries(Object.entries(WATERS).map(([id,w])=>[id,w.airport]));
const localDate=(date,n)=>new Date(Date.parse(date+'T12:00Z')+n*86400000).toISOString().slice(0,10);
const fahrenheit=value=>/^-?\d+(\.\d+)?$/.test(String(value)) && +value>=-100 && +value<=140 ? +value : null;
export function history(rows,today){
  const days=new Map();
  for(const row of Array.isArray(rows)?rows:[]){
    if(!Array.isArray(row))continue;
    const [date,max,min]=row,high=fahrenheit(max),low=fahrenheit(min);
    days.set(date,days.has(date)||low===null||high===null||high<low?null:{low,high});
  }
  // Calendar days in Michigan, including explicit gaps, never today.
  return Array.from({length:7},(_,i)=>{
    const date=localDate(today,i-7);
    return {date,...days.get(date)};
  });
}
export async function airportWind(station){
  const r=await fetch('https://api.weather.gov/stations/'+station+'/observations/latest',{
    headers:{'User-Agent':'Michigan Ice Report (chrisizworski.com/michigan-ice/)'},signal:AbortSignal.timeout(5000)
  });
  if(!r.ok)return null;
  const o=(await r.json())?.properties;
  if((o?.stationId||o?.station?.split('/').pop())!==station ||
    (o.station&&o.station.split('/').pop()!==station))return null;
  const value=o.windSpeed?.value;
  const scale={'wmoUnit:km_h-1':1/3.6,'wmoUnit:m_s-1':1,'wmoUnit:kn':0.514444}[o.windSpeed?.unitCode];
  if(!Number.isFinite(value)||!scale||value<0||value*scale>80||!Number.isFinite(Date.parse(o.timestamp)))return null;
  return {station,t:Date.parse(o.timestamp),wind_spd:value*scale,wind_dir:o.windDirection?.value??null};
}
export async function bayWeather(slug,now=new Date()){
  const headers={'x-robots-tag':'noindex, nofollow','cache-control':'public, max-age=300, s-maxage=900, stale-while-revalidate=600'};
  if(!Object.hasOwn(AIRPORTS,slug))return Response.json({ok:false},{headers,status:400});
  const {today,active}=michiganIceClock(now),station=AIRPORTS[slug];
  const climate=WATERS[slug].climate||station;
  const [rows,airport]=active?await Promise.all([
    acisRange(climate,localDate(today,-7),localDate(today,-1)).catch(()=>null),
    airportWind(station).catch(()=>null)
  ]):[null,null];
  return Response.json({ok:true,slug,station,climate,today,active,airport,days:active?history(rows,today):[]},{headers});
}
