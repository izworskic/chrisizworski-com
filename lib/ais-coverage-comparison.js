'use strict';
const A=require('../public/assets/ais-movement');
const box=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]>=-90&&b[2]<=90&&b[1]>=-180&&b[3]<=180&&b[0]<b[2]&&b[1]<b[3];
const inside=(v,b)=>v.lat>=b[0]&&v.lat<=b[2]&&v.lon>=b[1]&&v.lon<=b[3];
// These receipts are passed out of band by the trusted experiment adapter that
// actually issued each authorized provider request. This pure function validates
// their bindings; it cannot authenticate a provider or turn a claim into proof.
const footprintKeys=footprints=>footprints.map(b=>JSON.stringify(b)).sort();
const queryMatches=(receipt,payload,footprints,scope,source,now)=>{
 if(receipt?.kind!=='authenticated-provider-query-v1'||receipt.scope!==scope||receipt.source!==source||
  typeof receipt.requestId!=='string'||!receipt.requestId.trim()||
  !Array.isArray(receipt.footprints)||!receipt.footprints.every(box))return false;
 const started=A.utcMs(receipt.requestedAt),ended=A.utcMs(receipt.completedAt),checked=A.utcMs(payload.checkedAt);
 // The adapter checked the response at query completion; a stale cache or an
 // observation timestamp cannot be substituted for the authenticated query.
 if(!Number.isFinite(started)||ended!==checked||started>ended||ended>now||now-started>A.MAX_AGE_MS)return false;
 const actual=footprintKeys(receipt.footprints),expected=footprintKeys(footprints);
 return actual.length===expected.length&&actual.every((key,i)=>key===expected[i]);
};
function compare({wide,focused,bbox,wideFootprints,focusedFootprints,now,approvedSources,source,queryEvidence}){
 if(!box(bbox)||!Number.isFinite(now)||!Array.isArray(approvedSources)||!approvedSources.includes(source))throw Error('Invalid comparison contract');
 const valid=p=>p?.ok===true&&p.displayPolicy==='authorized-ship-watch-v1'&&Array.isArray(p.vessels)&&Array.isArray(p.attribution)&&Number.isFinite(A.utcMs(p.checkedAt))&&now>=A.utcMs(p.checkedAt)&&now-A.utcMs(p.checkedAt)<=A.MAX_AGE_MS;
 if(!valid(wide)||!valid(focused))return {state:'NOT_VERIFIED'};
 if(Math.abs(A.utcMs(wide.checkedAt)-A.utcMs(focused.checkedAt))>60000)return {state:'NOT_PAIRED'};
 if(![wideFootprints,focusedFootprints].every(x=>Array.isArray(x)&&x.length&&x.every(box)))return {state:'FOOTPRINT_NOT_VERIFIED'};
 const intersections=wideFootprints.flatMap(w=>focusedFootprints.map(f=>[Math.max(w[0],f[0],bbox[0]),Math.max(w[1],f[1],bbox[1]),Math.min(w[2],f[2],bbox[2]),Math.min(w[3],f[3],bbox[3])])).filter(box);
 if(!intersections.length)return {state:'NO_SHARED_FOOTPRINT'};
 if(!queryMatches(queryEvidence?.wide,wide,wideFootprints,'wide',source,now)||
  !queryMatches(queryEvidence?.focused,focused,focusedFootprints,'focused',source,now)||
  queryEvidence.wide.requestId===queryEvidence.focused.requestId||
  Math.abs(A.utcMs(queryEvidence.wide.requestedAt)-A.utcMs(queryEvidence.focused.requestedAt))>60000)return {state:'NOT_VERIFIED'};
 const credited=p=>new Set(p.attribution.filter(a=>typeof a?.source==='string'&&approvedSources.includes(a.source)&&typeof a.credit==='string'&&a.credit.trim()).map(a=>a.source));
 const hasVerifiedAttribution=p=>{
  const credits=credited(p);
  return p.vessels.every(v=>typeof v?.source==='string'&&credits.has(v.source));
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
