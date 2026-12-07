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
 const credited=p=>new Set(p.attribution.filter(a=>typeof a?.source==='string'&&approvedSources.includes(a.source)&&typeof a.credit==='string'&&a.credit.trim()).map(a=>a.source));
 const hasVerifiedAttribution=p=>{
  const credits=credited(p);
  return credits.has(source)&&p.vessels.every(v=>typeof v?.source==='string'&&credits.has(v.source));
 };
 if(!hasVerifiedAttribution(wide)||!hasVerifiedAttribution(focused))return {state:'ATTRIBUTION_NOT_VERIFIED'};
 const fixKey=v=>v.mmsi+'@'+A.utcMs(v.seen);
 const scopedReports=p=>{
  const validRows=p.vessels.filter(v=>v.source===source&&typeof v.mmsi==='string'&&/^[0-9]{9}$/.test(v.mmsi)&&A.positionFresh(v,now));
  const inScope=new Set(),byFix=new Map();
  for(const v of validRows){
   const key=fixKey(v);
   if(intersections.some(b=>inside(v,b)))inScope.add(key);
   if(!byFix.has(key))byFix.set(key,[]);
   byFix.get(key).push(v);
  }
  // Select the latest observation in shared geography, not the latest fix anywhere.
  // Keep same-time peers, including those across the boundary, to detect conflicts.
  return {rows:A.latestReports(validRows.filter(v=>inScope.has(fixKey(v)))),byFix};
 };
 const wr=scopedReports(wide),fr=scopedReports(focused);
 const w=wr.rows,f=fr.rows,wm=new Map(w.map(v=>[v.mmsi,v])),fm=new Map(f.map(v=>[v.mmsi,v]));
 const conflicting=(local,other)=>local.rows.filter(v=>other.byFix.get(fixKey(v))?.some(peer=>['lat','lon','speedKnots','course','heading'].some(k=>v[k]!==peer[k]))).map(v=>v.mmsi);
 const conflicts=[...new Set([...conflicting(wr,fr),...conflicting(fr,wr)])].sort();
 if(conflicts.length)return {state:'CONTRADICTORY_PAIR',conflicts};
 const focusedOnly=f.filter(v=>!wm.has(v.mmsi)).map(v=>v.mmsi),wideOnly=w.filter(v=>!fm.has(v.mmsi)).map(v=>v.mmsi);
 return {state:focusedOnly.length?'FOCUSED_ONLY_OBSERVED':w.length||f.length?'OBSERVATIONS_PRESENT':'NO_QUALIFYING_OBSERVATIONS',source,wideCount:w.length,focusedCount:f.length,focusedOnly,wideOnly,shared:w.filter(v=>fm.has(v.mmsi)).length};
}
module.exports={compare};
