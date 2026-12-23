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
// Completed navigation seasons, not the current year. Port Authority public annual statistics,
// retrieved 2026-12-14. Close is in January of the following calendar year.
const seasons=Object.freeze([
[2025,321,331,115,488,8971918,10755979],
[2024,323,328,115,504,8198727,10830870],
[2023,326,407,111,453,7262437,9631725],
[2022,330,418,113,395,6234144,8195104],
[2021,326,404,114,407,7311726,8650077],
[2020,326,410,112,482,9210240,10195605],
[2019,328,418,112,429,7900365,9297373],
[2018,327,422,113,408,7401647,8734931],
[2017,324,406,104,393,7275492,8819270],
[2016,326,331,109,403,7464799,8830414]
].map(([year,open,first,close,visits,grain,total])=>Object.freeze({year,open,first,close,visits,grain,total})));
const ordinal=d=>d<300?d+1200:d;
function historyForDate(month,day){
 if(!Number.isInteger(month)||!Number.isInteger(day)||month<1||month>12||day<1||day>new Date(Date.UTC(2000,month,0)).getUTCDate())return null;
 const date=ordinal(month*100+day);let operating=0,first=0;
 for(const s of seasons){if(date>=ordinal(s.open)&&date<=ordinal(s.close)){operating++;if(date>=ordinal(s.first))first++;}}
 return {operating,first,total:seasons.length};
}
// Public place references, not surveyed viewing platforms or access guarantees.
const viewpoints=Object.freeze([
 {id:'north',name:"Lorne Allard Fisherman's Park",lat:48.4536,lon:-89.1845,source:'https://www.visitthunderbay.com/places/lorne-allard-fishermans-park/'},
 {id:'central',name:"Prince Arthur's Landing",lat:48.43309,lon:-89.21718,source:'https://www.openstreetmap.org/node/12125071819'},
 {id:'south',name:'Mission Island Marsh',lat:48.374867,lon:-89.212332,source:'https://geonames.nrcan.gc.ca/search-place-names/unique?id=FEVEZ'}
].map(Object.freeze));
function distanceTo(v,point){
 if(![v,point].every(x=>x&&Number.isFinite(x.lat)&&Number.isFinite(x.lon)&&Math.abs(x.lat)<=90&&Math.abs(x.lon)<=180))return null;
 const {lat,lon}=point,rad=x=>x*Math.PI/180;
 const h=Math.sin(rad(v.lat-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(v.lat))*Math.sin(rad(v.lon-lon)/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
function distanceKm(v){
 // Geometric centre of the port reference box, not a berth or routed distance.
 return distanceTo(v,{lat:(port.bounds[0]+port.bounds[2])/2,lon:(port.bounds[1]+port.bounds[3])/2});
}
function shoreComparison(result,id){
 const place=viewpoints.find(x=>x.id===id);
 if(!place)return null;
 const known=['reports','no-qualifying-reports'].includes(result?.state);
 const rows=known?result.local.filter(v=>v.region==='local-reference-area'&&inArea(v)).map(v=>({v,km:distanceTo(v,place)})).filter(x=>x.km!==null).sort((a,b)=>a.km-b.km||a.v.mmsi.localeCompare(b.v.mmsi)):[];
 return {place,known,nearest:rows[0]||null,rows};
}
function destinationOrder(rows){return [...rows].sort((a,b)=>(distanceKm(a)??Infinity)-(distanceKm(b)??Infinity)||a.mmsi.localeCompare(b.mmsi));}
return Object.freeze({port,evaluate,seasons,historyForDate,distanceKm,destinationOrder,viewpoints,distanceTo,shoreComparison});
});
