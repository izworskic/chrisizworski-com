(function(root,factory){const api=typeof module==='object'&&module.exports?factory(require('../assets/ais-movement'),require('../assets/mackinac-straits'),require('../assets/mackinac-ship-window')):factory(root.GreatLakesAisEvidence,root.MackinacStraits,root.MackinacShipWindow);if(typeof module==='object'&&module.exports)module.exports=api;else root.MackinacPassagePlanner=api;})(typeof window==='object'?window:globalThis,function(A,S,W){
'use strict';
const MIN=60000, DURATIONS=[15,30,60,90], DELAYS=[0,10,20,30], DEFAULT=Object.freeze({shore:'north',delay:0,duration:30});
function preferences(x){return {shore:x?.shore==='south'?'south':'north',delay:DELAYS.includes(x?.delay)?x.delay:DEFAULT.delay,duration:DURATIONS.includes(x?.duration)?x.duration:DEFAULT.duration};}
function session(p,now){const x=preferences(p);return {start:now+x.delay*MIN,end:now+(x.delay+x.duration)*MIN};}
function overlap(w,s){if(w.end<s.start)return 'before';if(w.start>s.end)return 'after';if(w.start>=s.start&&w.end<=s.end)return 'fits';return 'partial';}
function createPlanner(){
 let watch=W.createWatch(),lastRights='',lastChecked=-Infinity;
 const reset=()=>{watch=W.createWatch();lastRights='';lastChecked=-Infinity;};
 function read({data,failed,blocked}={},now=Date.now()){
  const checked=A.utcMs(data?.checkedAt);
  if(failed||blocked||data?.ok!==true||data.displayPolicy!=='authorized-ship-watch-v1'||!Array.isArray(data.vessels)||!Array.isArray(data.attribution)||!Number.isFinite(now)||!Number.isFinite(checked)||checked>now||now-checked>A.MAX_AGE_MS){reset();return {state:'unavailable',west:[],east:[],span:[],windows:[],timing:'unavailable'};}
  const credits=new Set(data.attribution.filter(x=>['aishub','aisstream'].includes(x?.source)&&typeof x.credit==='string'&&x.credit.trim()).map(x=>x.source));
  const rows=data.vessels.filter(v=>credits.has(v?.source)&&A.utcMs(v.seen)<=checked);
  const classified=S.classify(rows,now);
  const west=classified.approaching.filter(v=>v.side==='west'),east=classified.approaching.filter(v=>v.side==='east'),span=classified.under;
  const allowed=(Array.isArray(data.mackinacPassageSources)?data.mackinacPassageSources:[]).filter(s=>['aishub','aisstream'].includes(s));
  const key=[...new Set(allowed)].sort().join(',');
  if(checked<lastChecked){reset();return {state:'unavailable',west:[],east:[],span:[],windows:[],timing:'unavailable'};}
  if(lastRights!==key){reset();lastRights=key;}
  lastChecked=checked;
  const eligible=rows.filter(v=>allowed.includes(v.source));
  // A newer display-only report must not promote an older derivative-authorized fix.
  // Pass only its identity and timestamp as a barrier, not its position or motion.
  watch.update(rows.map(v=>allowed.includes(v.source)?v:{mmsi:v.mmsi,seen:v.seen,source:null}),now);
  const windows=[];for(const fix of A.latestReports(eligible)){const w=watch.next([fix],now);if(w)windows.push(w);}
  windows.sort((a,b)=>a.midpoint-b.midpoint||a.mmsi.localeCompare(b.mmsi));
  return {state:'observed',west,east,span,windows,timing:!key?'not-authorized':windows.length?'experimental':'insufficient'};
 }
 return Object.freeze({read});
}
return Object.freeze({createPlanner,preferences,session,overlap});
});