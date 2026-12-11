'use strict';
// Shared NWS point/grid discovery, extracted from the Michigan ski request pattern.
const points=new Map();
const UA='ChrisIzworski outdoor tools (https://chrisizworski.com/)';
async function fetchJson(url,timeout=7000){
 const u=new URL(url);
 if(!['api.weather.gov','mesonet.agron.iastate.edu'].includes(u.hostname))throw Error('UNTRUSTED_SOURCE');
 const r=await fetch(u.href,{signal:AbortSignal.timeout(timeout),headers:{Accept:'application/geo+json, application/json','User-Agent':UA}});
 if(!r.ok)throw Error('UPSTREAM_'+r.status);
 return r.json();
}
async function pointAt({lat,lon},now=Date.now()){
 const key=lat.toFixed(3)+','+lon.toFixed(3);let info=points.get(key);
 if(!info||now-info.at>24*60*60*1000){
  try{
   const p=await fetchJson('https://api.weather.gov/points/'+lat+','+lon);
   const z=p.properties||{};if(!z.forecastGridData)throw Error('NWS_POINT_NO_GRID');
   info={at:now,forecastGridData:z.forecastGridData,forecastHourly:z.forecastHourly||null,observationStations:z.observationStations||null,forecastZone:z.forecastZone,county:z.county,fireWeatherZone:z.fireWeatherZone,gridId:z.gridId,gridX:z.gridX,gridY:z.gridY,relativeLocation:z.relativeLocation||null};points.set(key,info);
  }catch(error){return {error:String(error.message||error).slice(0,120)}}
 }
 return {...info,updatedAt:new Date(info.at).toISOString()};
}
async function gridAt(point,now=Date.now()){
 const info=await pointAt(point,now);if(info.error)return info;
 try{return {grid:await fetchJson(info.forecastGridData),zones:info,updatedAt:info.updatedAt};}
 catch(error){return {error:String(error.message||error).slice(0,120)}}
}
module.exports={fetchJson,pointAt,gridAt};
