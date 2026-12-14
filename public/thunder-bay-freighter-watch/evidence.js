(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('../assets/ais-movement.js'):root.GreatLakesAisEvidence,typeof module==='object'&&module.exports?require('../assets/seaway-vessel-icons.js'):root.SeawayVesselIcons);if(typeof module==='object'&&module.exports)module.exports=api;else root.ThunderBayEvidence=api;})(typeof globalThis==='object'?globalThis:this,function(A,I){
'use strict';
const port=Object.freeze({aliases:Object.freeze(['THUNDER BAY','CATHU','CA THU']),bounds:Object.freeze([48.30,-89.30,48.50,-89.08])});
const normalize=v=>typeof v==='string'?v.trim().toUpperCase().replace(/\s+/g,' '):'';
const text=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const inArea=v=>v.lat>=port.bounds[0]&&v.lat<=port.bounds[2]&&v.lon>=port.bounds[1]&&v.lon<=port.bounds[3];
const empty=state=>({state,local:[],destinations:[],checkedAt:null,forecast:null});
function evaluate(p,now=Date.now()){
 if(!A||!I||p?.ok!==true||p.displayPolicy!=='authorized-ship-watch-v1'||!Array.isArray(p.vessels)||!Array.isArray(p.attribution))return empty('unavailable');
 const age=now-A.utcMs(p.checkedAt);if(!Number.isFinite(age)||age<0||age>A.MAX_AGE_MS)return empty('stale');
 const allowed=new Set(['aishub','aisstream']),credits=new Map(p.attribution.filter(a=>a&&allowed.has(a.source)&&typeof a.credit==='string'&&a.credit.trim()).map(a=>[a.source,a.credit]));
 const rows=p.vessels.filter(v=>v&&typeof v.mmsi==='string'&&/^\d{9}$/.test(v.mmsi)&&allowed.has(v.source));
 const groups=new Map();
 for(const v of rows){const t=A.utcMs(v.seen);if(!Number.isFinite(t))continue;const g=groups.get(v.mmsi);if(!g||t>g.t)groups.set(v.mmsi,{t,rows:[v]});else if(t===g.t)g.rows.push(v);}
 const local=[],destinations=[];
 for(const v of A.latestReports([...groups.values()].filter(g=>new Set(g.rows.map(v=>normalize(v.destination))).size===1&&new Set(g.rows.map(v=>I.classify(v))).size===1).flatMap(g=>g.rows))){
  if(!credits.has(v.source)||!A.positionFresh(v,now)||A.utcMs(v.seen)>A.utcMs(p.checkedAt)||Math.abs(v.lat)>90||Math.abs(v.lon)>180||!['cargo','tanker','tug'].includes(I.classify(v)))continue;
  const matches=port.aliases.includes(normalize(v.destination)),near=inArea(v);if(!near&&!matches)continue;
  const obs={...v,name:text(v.name,100)||'Vessel '+v.mmsi,destination:text(v.destination,100),motion:A.motion(v,now),credit:credits.get(v.source),region:near?'local-reference-area':'outside-reference-area',destinationMatch:matches};
  (near?local:destinations).push(obs);
 }
 for(const list of [local,destinations])list.sort((a,b)=>A.utcMs(b.seen)-A.utcMs(a.seen)||a.mmsi.localeCompare(b.mmsi));
 return {state:local.length||destinations.length?'reports':'no-qualifying-reports',local,destinations,checkedAt:p.checkedAt,forecast:null};
}
return Object.freeze({port,evaluate});
});
