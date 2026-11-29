'use strict';
// Leafcutter bees: weather evidence, not a biological readiness forecast.
// All timestamps are NWS-local ISO values. USDA hardiness zone is deliberately excluded.
const {LOCATIONS}=require('./maple-sap-engine.cjs');
const Evidence=require('../public/assets/garden-tools/leafcutter-evidence.js');
const LOCATIONS_BY_ID=new Map(LOCATIONS.map(x=>[x.id,x]));
function location(id){return LOCATIONS_BY_ID.get(String(id||''))||null;}
function tempF(p){return Evidence.temperature(p);}
function localDate(p){
 const t=String(p&&p.startTime||'');
 return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)?t.slice(0,10):null;
}
function localHour(p){const s=String(p&&p.startTime||'');return /^\d{4}-\d{2}-\d{2}T\d{2}/.test(s)?Number(s.slice(11,13)):null;}
function precipitation(p){const v=p&&p.probabilityOfPrecipitation&&p.probabilityOfPrecipitation.value;return v===null||v===undefined||v===''?null:Number.isFinite(Number(v))?Math.max(0,Math.min(100,Number(v))):null;}
function daytime(p){const h=localHour(p);return h!==null&&h>=9&&h<=18&&p.isDaytime===true;}
// Descriptive growing-degree-day forecast (base 50F) for gardening context.
// NOT an incubation/emergence model. Uses hourly NWS values across complete local days;
// a partial today, a missing hour, or a stale source may never be shown as a zero-heat day.
function summarizeHeat(periods,fresh,now=new Date(),timeZone='America/Detroit'){
 return Evidence.summarizeHeat(periods,fresh,now,timeZone);
}
function reducePeriods(periods,issuedAt,now=new Date(),timeZone='America/Detroit'){
 return Evidence.reducePeriods(periods,issuedAt,now,timeZone);
}
module.exports={LOCATIONS,location,tempF,localDate,localHour,precipitation,daytime,summarizeHeat,reducePeriods};
