(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('../../../../../public/assets/ais-movement.js'):root.GreatLakesAisEvidence);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.PortWatchPrototype=api;
})(typeof globalThis==='object'?globalThis:this,function(A){
'use strict';
// Staged offline prototype only. No provider requests, live adapter, or entitlement.
// The broad research rectangle is not a surveyed harbor, a berth or a navigation boundary.
const THUNDER_BAY=Object.freeze({id:'thunder-bay',aliases:Object.freeze(['THUNDER BAY','CATHU','CA THU']),bounds:Object.freeze([48.30,-89.30,48.50,-89.08])});
const normalize=v=>typeof v==='string'?v.trim().toUpperCase().replace(/\s+/g,' '):'';
const text=(v,limit)=>typeof v==='string'?v.trim().slice(0,limit):'';
const inArea=(v,p)=>v.lat>=p.bounds[0]&&v.lat<=p.bounds[2]&&v.lon>=p.bounds[1]&&v.lon<=p.bounds[3];
const empty=state=>({state,local:[],destinations:[],checkedAt:null,forecast:null});
function evaluate(snapshot,port=THUNDER_BAY,now=Date.now()){
 if(!A||snapshot?.kind!=='synthetic-port-fixture-v1'||!Array.isArray(snapshot.rows)||snapshot.rows.length>1000)return empty('unavailable');
 const age=now-A.utcMs(snapshot.checkedAt);
 if(!Number.isFinite(age)||age<0||age>A.MAX_AGE_MS)return empty('stale');
 const rows=snapshot.rows.filter(v=>v&&v.source==='synthetic'&&typeof v.mmsi==='string'&&/^\d{9}$/.test(v.mmsi)&&v.commercial===true&&Number.isFinite(v.lat)&&Math.abs(v.lat)<=90&&Number.isFinite(v.lon)&&Math.abs(v.lon)<=180);
 // Destination and position disagreements at the latest timestamp must not be
 // resolved by arbitrary input ordering. Never fall back to an older fix.
 const groups=new Map();
 for(const v of rows){const t=A.utcMs(v.seen);if(!Number.isFinite(t))continue;
  const g=groups.get(v.mmsi);if(!g||t>g.t)groups.set(v.mmsi,{t,rows:[v]});else if(t===g.t)g.rows.push(v);
 }
 const unambiguous=[...groups.values()].filter(g=>new Set(g.rows.map(v=>normalize(v.destination))).size===1).flatMap(g=>g.rows);
 const local=[],destinations=[];
 for(const v of A.latestReports(unambiguous)){
  if(!A.positionFresh(v,now)||A.utcMs(v.seen)>A.utcMs(snapshot.checkedAt))continue;
  const destination=normalize(v.destination),matches=port.aliases.includes(destination),near=inArea(v,port);
  if(!near&&!matches)continue;
  const obs={id:v.mmsi,name:text(v.name,100)||'Example vessel',lat:v.lat,lon:v.lon,destination:text(v.destination,100),seen:v.seen,motion:A.motion(v,now).state,region:near?'local-reference-area':'outside-reference-area',destinationMatch:matches};
  (near?local:destinations).push(obs);
 }
 for(const list of [local,destinations])list.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 return {state:local.length||destinations.length?'reports':'no-qualifying-reports',local,destinations,checkedAt:snapshot.checkedAt,forecast:null};
}
function sample(scenario,now){
 const iso=m=>new Date(now-m*60000).toISOString(),base={kind:'synthetic-port-fixture-v1',checkedAt:iso(1),rows:[]};
 const vessel=(id,name,lat,lon,destination,seen=iso(4),speedKnots=9)=>({mmsi:String(id),name,lat,lon,destination,seen,speedKnots,course:290,heading:290,source:'synthetic',commercial:true});
 if(scenario==='unavailable')return null;
 if(scenario==='stale')return {...base,checkedAt:iso(45),rows:[vessel(999000001,'Example grain ship',48.39,-89.21,'CATHU',iso(50))]};
 if(scenario==='empty')return base;
 if(scenario==='destination-only')return {...base,rows:[vessel(999000002,'Example lake freighter',47.8,-87.9,'CA THU')]};
 return {...base,rows:[vessel(999000001,'Example grain ship',48.39,-89.21,'CATHU',iso(4),0.2),vessel(999000002,'Example lake freighter',47.8,-87.9,'THUNDER BAY'),vessel(999000003,'Example departing ship',48.38,-89.18,'DULUTH')]};
}
return Object.freeze({THUNDER_BAY,evaluate,sample});
});
