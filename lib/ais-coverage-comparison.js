'use strict';
const A=require('../public/assets/ais-movement');
const box=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]>=-90&&b[2]<=90&&b[1]>=-180&&b[3]<=180&&b[0]<b[2]&&b[1]<b[3];
const inside=(v,b)=>v.lat>=b[0]&&v.lat<=b[2]&&v.lon>=b[1]&&v.lon<=b[3];
function compare({wide,focused,bbox,wideFootprints,focusedFootprints,now,approvedSources,source}){
 if(!box(bbox)||!Number.isFinite(now)||!Array.isArray(approvedSources)||!approvedSources.includes(source))throw Error('Invalid comparison contract');
 const valid=p=>p?.ok===true&&p.displayPolicy==='authorized-ship-watch-v1'&&Array.isArray(p.vessels)&&Array.isArray(p.attribution)&&Number.isFinite(A.utcMs(p.checkedAt))&&now>=A.utcMs(p.checkedAt)&&now-A.utcMs(p.checkedAt)<=A.MAX_AGE_MS;
 if(!valid(wide)||!valid(focused))return {state:'NOT_VERIFIED'};
 if(Math.abs(A.utcMs(wide.checkedAt)-A.utcMs(focused.checkedAt))>60000)return {state:'NOT_PAIRED'};
 if(![wideFootprints,focusedFootprints].every(x=>Array.isArray(x)&&x.length&&x.every(box)))return {state:'FOOTPRINT_NOT_VERIFIED'};
 const intersections=wideFootprints.flatMap(w=>focusedFootprints.map(f=>[Math.max(w[0],f[0],bbox[0]),Math.max(w[1],f[1],bbox[1]),Math.min(w[2],f[2],bbox[2]),Math.min(w[3],f[3],bbox[3])])).filter(box);
 if(!intersections.length)return {state:'NO_SHARED_FOOTPRINT'};
 const credited=p=>p.attribution.some(a=>a?.source===source&&typeof a.credit==='string'&&a.credit.trim());
 if(!credited(wide)||!credited(focused))return {state:'ATTRIBUTION_NOT_VERIFIED'};
 const rows=p=>A.latestReports(p.vessels.filter(v=>v&&typeof v.mmsi==='string'&&/^[0-9]{9}$/.test(v.mmsi)&&v.source===source)).filter(v=>A.positionFresh(v,now)&&intersections.some(b=>inside(v,b)));
 const w=rows(wide),f=rows(focused),wm=new Map(w.map(v=>[v.mmsi,v])),fm=new Map(f.map(v=>[v.mmsi,v]));
 const conflicts=w.filter(v=>{const other=fm.get(v.mmsi);return other&&A.utcMs(v.seen)===A.utcMs(other.seen)&&['lat','lon','speedKnots','course','heading'].some(k=>v[k]!==other[k]);}).map(v=>v.mmsi);
 if(conflicts.length)return {state:'CONTRADICTORY_PAIR',conflicts};
 const focusedOnly=f.filter(v=>!wm.has(v.mmsi)).map(v=>v.mmsi),wideOnly=w.filter(v=>!fm.has(v.mmsi)).map(v=>v.mmsi);
 return {state:focusedOnly.length?'FOCUSED_ONLY_OBSERVED':w.length||f.length?'OBSERVATIONS_PRESENT':'NO_QUALIFYING_OBSERVATIONS',source,wideCount:w.length,focusedCount:f.length,focusedOnly,wideOnly,shared:w.filter(v=>fm.has(v.mmsi)).length};
}
module.exports={compare};
