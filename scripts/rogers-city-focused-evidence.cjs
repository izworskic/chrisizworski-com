'use strict';
// Execute the actual reviewed candidate handler on the GitHub runner, with the
// same credential contract as the existing Seaway logger. No Vercel access,
// secret output, anonymous fallback, public polling change or new service.
const fs=require('node:fs');
const handler=require('../api/freighter-ais');
const A=require('../public/assets/ais-movement');
const E=require('../public/rogers-city-freighter-watch/evidence');
const BBOX=[44.65,-84.89,46.19,-82.65];
// Actual component boxes in lib/freighter-feed.js, not its enclosing rectangle.
const WIDE=[[46,-93,49,-84],[41,-88,46,-81],[41,-81,45,-76]];
const SOURCES=['aishub','aisstream'];
const within=(v,b)=>v.lat>=b[0]&&v.lat<=b[2]&&v.lon>=b[1]&&v.lon<=b[3];
const intersection=v=>within(v,BBOX)&&WIDE.some(b=>within(v,b));
const out='artifacts/rogers-city';
fs.mkdirSync(out,{recursive:true});
function publish(e){fs.writeFileSync(out+'/focused-ais.json',JSON.stringify(e,null,2));console.log(JSON.stringify(e));}
async function ask(query){
 const start=Date.now(),r={code:0,body:null,setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'GET',query,headers:{}},r);
 return {http:r.code,payload:r.body,receivedAt:Date.now(),latencyMs:Date.now()-start};
}
function verified(r,now,scope){
 const p=r.payload;
 if(r.http!==200||p?.ok!==true||p.displayPolicy!=='authorized-ship-watch-v1'||!Array.isArray(p.vessels)||!Array.isArray(p.attribution)||!Number.isFinite(A.utcMs(p.checkedAt))||A.utcMs(p.checkedAt)>now||now-A.utcMs(p.checkedAt)>A.MAX_AGE_MS||(scope&&p.scope!==scope))return null;
 const credits=new Set(p.attribution.filter(x=>SOURCES.includes(x?.source)&&typeof x.credit==='string'&&x.credit.trim()).map(x=>x.source));
 if(p.vessels.some(v=>!v||!credits.has(v.source)))return null;
 return p;
}
function rows(p,now){return p.vessels.filter(v=>typeof v.mmsi==='string'&&/^\d{9}$/.test(v.mmsi)&&SOURCES.includes(v.source)&&A.positionFresh(v,now)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180);}
const summarize=v=>({mmsi:v.mmsi,name:v.name,source:v.source,seen:v.seen,lat:v.lat,lon:v.lon,shipType:v.shipType,destination:v.destination,distanceNm:E.nm([v.lat,v.lon],E.PORT)});
function compare(w,f){
 const result={};for(const source of SOURCES){
  const a=w.filter(v=>v.source===source&&intersection(v)),b=f.filter(v=>v.source===source&&intersection(v));
  const am=new Map(a.map(v=>[v.mmsi,v])),bm=new Map(b.map(v=>[v.mmsi,v]));
  const conflicts=a.filter(v=>{const x=bm.get(v.mmsi);return x&&A.utcMs(x.seen)===A.utcMs(v.seen)&&['lat','lon','speedKnots','course','heading'].some(k=>x[k]!==v[k]);}).map(v=>v.mmsi);
  const state=conflicts.length?'CONFLICT':!a.length||!b.length?'SAME_SOURCE_PAIR_INSUFFICIENT':'SAME_SOURCE_REPORTS_PRESENT';
  result[source]={state,wideCount:a.length,focusedCount:b.length,shared:state==='SAME_SOURCE_REPORTS_PRESENT'?a.filter(v=>bm.has(v.mmsi)).length:null,focusedOnly:state==='SAME_SOURCE_REPORTS_PRESENT'?b.filter(v=>!am.has(v.mmsi)).map(v=>v.mmsi):null,wideOnly:state==='SAME_SOURCE_REPORTS_PRESENT'?a.filter(v=>!bm.has(v.mmsi)).map(v=>v.mmsi):null,conflicts};
 }return result;
}
(async()=>{
 const evidence={kind:'CALCITE_GITHUB_RUNNER_PAIRED_PROVIDER',checkedAt:new Date().toISOString(),candidateSha:process.env.GITHUB_SHA||null,scope:BBOX,wideComponentBoxes:WIDE,limitation:'Candidate handler executed in CI using existing Seaway logger credential, not a deployed endpoint. Credential presence and HTTP success do not independently establish commercial entitlement. One paired observation is not continuous coverage or arrival/berth evidence.'};
 if(!String(process.env.OPEN_WATERS_API_TOKEN||'').trim()){publish({...evidence,state:'EXISTING_CREDENTIAL_NOT_AVAILABLE'});return;}
 // Sequential, at most two provider requests. Neither uses anonymous access.
 const w=await ask({shipWatch:'1'}),f=await ask({shipWatch:'1',region:'calcite'}),now=Date.now();
 const wp=verified(w,now),fp=verified(f,now,'calcite-regional-openwaters');
 evidence.wide={http:w.http,checkedAt:wp?.checkedAt||null,latencyMs:w.latencyMs};
 evidence.focused={http:f.http,checkedAt:fp?.checkedAt||null,latencyMs:f.latencyMs};
 if(!wp||!fp){publish({...evidence,state:'PAIRED_RESPONSE_NOT_VERIFIED'});return;}
 if(Math.abs(A.utcMs(wp.checkedAt)-A.utcMs(fp.checkedAt))>60000){publish({...evidence,state:'NOT_PAIRED'});return;}
 const wr=rows(wp,now),fr=rows(fp,now);
 const local=(p,rows)=>{const a=E.observations(p,now);return (a||[]).filter(v=>v.local&&rows.some(r=>r.mmsi===v.mmsi&&r.source===v.source)).map(summarize);};
 evidence.wide.freshCount=wr.length;evidence.focused.freshCount=fr.length;
 evidence.wide.regionalCount=wr.filter(v=>E.nm([v.lat,v.lon],E.PORT)<=45).length;
 evidence.focused.regionalCount=fr.filter(v=>E.nm([v.lat,v.lon],E.PORT)<=45).length;
 evidence.wide.localCommercial=local(wp,wr);evidence.focused.localCommercial=local(fp,fr);
 evidence.comparison=compare(wr,fr);
 evidence.focusedOutsideWideFootprintCount=fr.filter(v=>!intersection(v)).length;
 const conflicted=new Set(Object.values(evidence.comparison).flatMap(v=>v.conflicts));
 const localVerified=[...evidence.wide.localCommercial,...evidence.focused.localCommercial].filter(v=>!conflicted.has(v.mmsi));
 evidence.state=localVerified.length?'LOCAL_COMMERCIAL_REPORT_OBSERVED':'LOCAL_COVERAGE_NOT_ESTABLISHED';
 publish(evidence);
})().catch(()=>{publish({kind:'CALCITE_GITHUB_RUNNER_PAIRED_PROVIDER',state:'DIAGNOSTIC_FAILED',checkedAt:new Date().toISOString(),limitation:'No verified observations; errors intentionally omit credential-bearing request details.'});process.exitCode=1;});
