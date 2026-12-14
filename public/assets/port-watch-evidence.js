(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./ais-movement.js'):root.GreatLakesAisEvidence,typeof module==='object'&&module.exports?require('./seaway-vessel-icons.js'):root.SeawayVesselIcons);if(typeof module==='object'&&module.exports)module.exports=api;else root.PortWatchEvidence=api;})(typeof globalThis==='object'?globalThis:this,function(A,I){
'use strict';
// Shared port grouping uses only recent attributed positions and declared destinations.
// A reference box is not a channel, surveyed boundary, berth, trajectory or forecast.
const norm=x=>typeof x==='string'?x.trim().toUpperCase().replace(/\s+/g,' '):'';
const inBox=(v,b)=>v.lat>=b[0]&&v.lon>=b[1]&&v.lat<=b[2]&&v.lon<=b[3];
function create(config){
 if(!config||!Array.isArray(config.zones)||!config.zones.length||!Array.isArray(config.aliases))throw Error('Invalid port config');
 const zones=config.zones.map(z=>{if(typeof z.id!=='string'||!Array.isArray(z.box)||z.box.length!==4||!z.box.every(Number.isFinite)||z.box[0]>=z.box[2]||z.box[1]>=z.box[3]||Math.abs(z.box[0])>90||Math.abs(z.box[2])>90||Math.abs(z.box[1])>180||Math.abs(z.box[3])>180||z.id==='destination')throw Error('Invalid reference zone');return Object.freeze({id:z.id,box:Object.freeze([...z.box])});});
 if(new Set(zones.map(z=>z.id)).size!==zones.length)throw Error('Duplicate zone');
 const aliases=new Set(config.aliases.map(norm).filter(Boolean)),blank=state=>({state,groups:Object.fromEntries([...zones.map(z=>z.id),'destination'].map(id=>[id,[]])),checkedAt:null,forecast:null});
 function evaluate(payload,now=Date.now()){
  if(!A||!I||payload?.ok!==true||payload.displayPolicy!=='authorized-ship-watch-v1'||!Array.isArray(payload.vessels)||!Array.isArray(payload.attribution))return blank('unavailable');
  const checked=A.utcMs(payload.checkedAt),age=now-checked;if(!Number.isFinite(age)||age<0||age>A.MAX_AGE_MS)return blank('stale');
  const allowed=new Set(['aishub','aisstream']),credits=new Map(payload.attribution.filter(x=>x&&allowed.has(x.source)&&typeof x.credit==='string'&&x.credit.trim()).map(x=>[x.source,x.credit]));
  const identities=new Map();
  for(const v of payload.vessels){if(!v||typeof v.mmsi!=='string'||!/^\d{9}$/.test(v.mmsi)||!allowed.has(v.source))continue;const t=A.utcMs(v.seen);if(!Number.isFinite(t))continue;const old=identities.get(v.mmsi);if(!old||t>old.t)identities.set(v.mmsi,{t,rows:[v]});else if(t===old.t)old.rows.push(v);}
  const unambiguous=[...identities.values()].filter(x=>new Set(x.rows.map(v=>norm(v.destination))).size===1&&new Set(x.rows.map(v=>I.classify(v))).size===1).flatMap(x=>x.rows);
  const result=blank('no-qualifying-reports');result.checkedAt=payload.checkedAt;
  for(const v of A.latestReports(unambiguous)){
   if(!credits.has(v.source)||!A.positionFresh(v,now)||A.utcMs(v.seen)>checked||Math.abs(v.lat)>90||Math.abs(v.lon)>180||!['cargo','tanker','tug'].includes(I.classify(v)))continue;
   const zone=zones.find(z=>inBox(v,z.box))?.id||(aliases.has(norm(v.destination))?'destination':null);if(!zone)continue;
   result.groups[zone].push({...v,name:typeof v.name==='string'&&v.name.trim()?v.name.trim().slice(0,100):'Vessel '+v.mmsi,destination:typeof v.destination==='string'?v.destination.trim().slice(0,100):'',motion:A.motion(v,now),credit:credits.get(v.source),zone});
  }
  for(const rows of Object.values(result.groups))rows.sort((a,b)=>A.utcMs(b.seen)-A.utcMs(a.seen)||a.mmsi.localeCompare(b.mmsi));
  if(Object.values(result.groups).some(rows=>rows.length))result.state='reports';return result;
 }
 return Object.freeze({evaluate,zones:Object.freeze(zones)});
}
return Object.freeze({create});
});
