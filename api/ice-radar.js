// A single public Sentinel-1 catalog query for all waters, with no location,
// date or visitor data sent upstream. Imagery is loaded only on expansion.
import {provider,validScene} from '../public/michigan-ice/radar-core.mjs';
import {michiganIceClock} from '../lib/michigan-ice/season.mjs';

export const config={runtime:'edge'};
const search=provider+'/stac/v1/search?collections=sentinel-1-rtc&bbox=-87.2,42.28,-82.4,46.0&limit=100';

export function catalog(features,now){
  const scenes=new Map();
  for(const f of features){
    const p=f?.properties;
    if(f?.type!=='Feature'||f.collection!=='sentinel-1-rtc'||f.geometry?.type!=='Polygon'||
      f.geometry.coordinates?.length!==1||!f.assets?.vv||p?.['sar:instrument_mode']!=='IW'||
      !Array.isArray(p['sar:polarizations'])||!p['sar:polarizations'].includes('VV'))continue;
    const start=p.start_datetime,end=p.end_datetime;
    if(typeof start!=='string'||typeof end!=='string'||!start.endsWith('Z')||!end.endsWith('Z'))continue;
    const row={id:f.id,start:Date.parse(start),end:Date.parse(end),
      track:p['sat:relative_orbit'],direction:p['sat:orbit_state'],ring:f.geometry.coordinates[0]};
    if(validScene(row,now)&&p.platform==='sentinel-1'+row.id[2].toLowerCase())scenes.set(f.id,row);
  }
  return {checked:now,scenes:[...scenes.values()]};
}
function reply(data,ttl,status=200){
  return Response.json(data,{status,headers:{
    'X-Robots-Tag':'noindex','Cache-Control':'public, max-age=0, must-revalidate',
    'Vercel-CDN-Cache-Control':'public, s-maxage='+ttl
  }});
}
export default async function handler(req){
  if(req.method!=='GET')return reply({},0,405);
  const now=Date.now();
  if(!michiganIceClock(new Date(now)).active)return reply({checked:now,scenes:[]},300);
  try{
    const res=await fetch(search,{signal:AbortSignal.timeout(8000),redirect:'error'});
    if(!res.ok||Number(res.headers.get('content-length'))>1500000)throw Error('Radar catalog unavailable');
    const body=await res.text();
    if(body.length>1500000)throw Error('Unexpected catalog size');
    const data=JSON.parse(body);
    if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||data.features.length>100)
      throw Error('Unexpected catalog');
    const packet=catalog(data.features,now);
    return reply(packet,packet.scenes.length?1200:120);
  }catch{
    return reply({unavailable:true},90);
  }
}
