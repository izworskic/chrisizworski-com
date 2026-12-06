'use strict';
const A=require('../public/assets/ais-movement');
// Compare only normalized, authorized observations from the same geographic scope.
function compare({wide,focused,bbox,now,approvedSources}){
 if(!Array.isArray(bbox)||bbox.length!==4||!bbox.every(Number.isFinite)||bbox[0]<-90||bbox[2]>90||bbox[1]<-180||bbox[3]>180||bbox[0]>=bbox[2]||bbox[1]>=bbox[3]||!Number.isFinite(now)||!Array.isArray(approvedSources)||!approvedSources.length)throw Error('Invalid comparison contract');
 const valid=p=>p?.ok===true&&p.displayPolicy==='authorized-ship-watch-v1'&&Array.isArray(p.vessels)&&Array.isArray(p.attribution)&&Number.isFinite(A.utcMs(p.checkedAt))&&now>=A.utcMs(p.checkedAt)&&now-A.utcMs(p.checkedAt)<=A.MAX_AGE_MS;
 if(!valid(wide)||!valid(focused))return {state:'NOT_VERIFIED'};
 if(Math.abs(A.utcMs(wide.checkedAt)-A.utcMs(focused.checkedAt))>60000)return {state:'NOT_PAIRED'};
 const rows=p=>{const credits=new Set(p.attribution.filter(a=>approvedSources.includes(a?.source)&&typeof a.credit==='string'&&a.credit.trim()).map(a=>a.source));return A.latestReports(p.vessels.filter(v=>v&&typeof v.mmsi==='string'&&/^[0-9]{9}$/.test(v.mmsi)&&credits.has(v.source))).filter(v=>A.positionFresh(v,now)&&v.lat>=bbox[0]&&v.lat<=bbox[2]&&v.lon>=bbox[1]&&v.lon<=bbox[3]);};
 const w=rows(wide),f=rows(focused),wi=new Set(w.map(v=>v.mmsi)),fi=new Set(f.map(v=>v.mmsi));const focusedOnly=f.filter(v=>!wi.has(v.mmsi)).map(v=>v.mmsi),wideOnly=w.filter(v=>!fi.has(v.mmsi)).map(v=>v.mmsi);
 return {state:focusedOnly.length?'FOCUSED_ONLY_OBSERVED':w.length||f.length?'OBSERVATIONS_PRESENT':'NO_QUALIFYING_OBSERVATIONS',wideCount:w.length,focusedCount:f.length,focusedOnly,wideOnly,shared:w.filter(v=>fi.has(v.mmsi)).length};
}
module.exports={compare};
