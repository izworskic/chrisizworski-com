(function(root){
"use strict";
const DAY=86400000;
function dateMs(x){if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return NaN;const n=Date.parse(x+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===x?n:NaN;}
function localDay(now){return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Detroit",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(now));}
function usableWeather(w,now){const age=dateMs(localDay(now))-dateMs(w?.throughDate);return Number.isFinite(w?.lowestRecent)&&w.lowestRecent>=-80&&w.lowestRecent<=130&&Number.isInteger(w?.coolNights)&&w.coolNights>=0&&w.coolNights<=15&&typeof w.frostRecent==="boolean"&&typeof w.hardFreezeRecent==="boolean"&&age>=0&&age<=DAY;}
function usableNdvi(n,now){const age=now-dateMs(n?.date);return Number.isFinite(n?.senescence)&&n.senescence>=0&&n.senescence<=1&&Number.isFinite(n?.canopyPct)&&n.canopyPct>=0&&n.canopyPct<=100&&n.qualityChecked===true&&age>=0&&age<=30*DAY;}
function select(payload,knownIds,now=Date.now()){
 const stamp=typeof payload?.updated==="string"?Date.parse(payload.updated):NaN;
 if(!Number.isFinite(stamp)||now-stamp< -300000||now-stamp>30*3600000||payload.error||!Array.isArray(payload.regions))return {};
 const result={};for(const id of knownIds){const matches=payload.regions.filter(r=>r?.id===id);if(matches.length!==1)continue;const r=matches[0],w=usableWeather(r.weather,now)?r.weather:null,n=usableNdvi(r.ndvi,now)?r.ndvi:null;if(w||n)result[id]={weather:w,ndvi:n,forecast:w&&Array.isArray(r.forecast)?r.forecast.filter(d=>dateMs(d.date)>=dateMs(localDay(now))&&dateMs(d.date)<=dateMs(localDay(now))+6*DAY):null};}
 return result;
}
function assess(payload,knownIds,now=Date.now()){const regionIds=Object.keys(select(payload,knownIds,now));return regionIds.length?{updated:new Date(payload.updated).toISOString(),regionIds}:null;}
if(typeof module==="object"&&module.exports)module.exports={assess,select,usableWeather,usableNdvi,dateMs,localDay};else root.FallColorFreshness={assess,select};
})(typeof window==="object"?window:globalThis);
