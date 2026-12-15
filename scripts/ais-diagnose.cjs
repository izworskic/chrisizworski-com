'use strict';
// Read-only evidence collector. No direct provider traffic, credentials, writes,
// scheduling, new routes or activation. Public endpoint reports are normalized;
// upstream rejection and per-source query inclusion cannot be reconstructed.
const fs=require('node:fs');
const A=require('../lib/ais-movement');
const C=require('../public/rogers-city-freighter-watch/evidence');
const T=require('../public/toledo-freighter-watch/evidence');
const {BBOX:SOO}=require('../lib/soo-ais');
const policy=require('../data/ship-watch-ais-display-policy.json');
const ORIGIN='https://chrisizworski.com';
const WIDE=[[46,-93,49,-84],[41,-88,46,-81],[41,-81,45,-76]];
const CALCITE=[44.65,-84.89,46.19,-82.65];
const box=(v,b)=>v.lat>=b[0]&&v.lat<=b[2]&&v.lon>=b[1]&&v.lon<=b[3];
const rect=b=>[b.south,b.west,b.north,b.east];
const PORTS=Object.freeze({
 calcite:{queries:{wide:'/api/freighter-ais?shipWatch=1',focused:'/api/freighter-ais?shipWatch=1&region=calcite'},policyRequired:true,regions:{wide:WIDE,focused:[CALCITE]},localLabel:'Calcite 2.5 nautical mile observation zone',regionalLabel:'45 nautical mile Calcite context'},
 toledo:{queries:{wide:'/api/freighter-ais?shipWatch=1'},policyRequired:true,regions:{wide:WIDE},localLabel:'Toledo broad geographic area, not river geometry',regionalLabel:'Toledo Bay broad geographic window including area'},
 'soo-locks':{queries:{focused:'/api/soo-ais'},policyRequired:false,regions:{focused:[SOO]},localLabel:'Existing Soo Locks map rectangle',regionalLabel:null}
});
const SOURCE_NAMES=Object.freeze(['aishub','aisstream']);
const allowed=()=>new Set(SOURCE_NAMES.filter(s=>policy.sources.includes(s)));
const MAX_BYTES=2*1024*1024;
const fields=['lat','lon','speedKnots','course','heading'];
const iso=n=>new Date(n).toISOString();
function getPort(port){if(!Object.hasOwn(PORTS,port))throw new Error('Unknown port');return PORTS[port];}
function conflicts(rows){
 const byId=new Map();
 for(const v of rows){
  const time=A.utcMs(v.seen),prior=byId.get(v.mmsi);
  if(!prior||time>prior.time)byId.set(v.mmsi,{v,time,conflict:false});
  else if(time===prior.time&&fields.some(k=>prior.v[k]!==v[k]))prior.conflict=true;
 }
 return new Set([...byId.values()].filter(x=>x.conflict).map(x=>x.v.mmsi));
}
function scope(port,rows,now){
 if(port==='calcite'){
  const commercial=rows.filter(v=>Number.isInteger(v.shipType)&&((v.shipType>=70&&v.shipType<80)||[31,32,52].includes(v.shipType)));
  return {local:commercial.filter(v=>C.nm([v.lat,v.lon],C.PORT)<=2.5),regional:commercial.filter(v=>C.nm([v.lat,v.lon],C.PORT)<=45)};
 }
 if(port==='toledo'){
  const commercial=rows.filter(v=>Number.isInteger(v.shipType)&&((v.shipType>=70&&v.shipType<=89)||[31,32,52,57].includes(v.shipType)));
  return {local:commercial.filter(v=>box(v,rect(T.AREA))),regional:commercial.filter(v=>box(v,rect(T.BAY))||box(v,rect(T.AREA)))};
 }
 return {local:rows.filter(v=>box(v,SOO)),regional:null};
}
function assess(port,kind,record,now){
 const cfg=getPort(port),p=record?.payload;
 const http=Number.isInteger(record?.http)&&record.http>=100&&record.http<=599?record.http:null;
 const result={http,transport:http===200?'HTTP_200':http===null?'REQUEST_FAILED':'HTTP_ERROR',
  displayPolicy:cfg.policyRequired?'NOT_VERIFIED':'NOT_APPLICABLE_TO_ENDPOINT',
  providerEntitlement:'NOT_VERIFIED',checkedAt:null,fetchAgeSeconds:null,
  state:'NOT_VERIFIED',counts:null,ages:null,sourceCounts:null,
  upstreamRawRejects:null,upstreamConflicts:null};
 const done=(state,rows=[])=>({report:{...result,state},rows});
 if(http!==200){
  if(http===403&&p?.code==='AIS_DISPLAY_NOT_AUTHORIZED'){result.displayPolicy='DENIED';return done('DISPLAY_DENIED');}
  if(http===503&&p?.code==='AIS_REGIONAL_ENTITLEMENT_NOT_VERIFIED')return done('ENTITLEMENT_NOT_VERIFIED');
  if(http===429)return done('RATE_LIMITED');
  return done('UNAVAILABLE');
 }
 if(p?.ok!==true||!Array.isArray(p.vessels)||!Array.isArray(p.attribution))return done('INVALID_RESPONSE');
 if(cfg.policyRequired){
  if(policy.approved!==true||p.displayPolicy!=='authorized-ship-watch-v1')return done('DISPLAY_POLICY_NOT_VERIFIED');
  result.displayPolicy='ENDPOINT_REPORTED_AUTHORIZED_POLICY';
 }
 if(port==='calcite'&&kind==='focused'&&p.scope!=='calcite-regional-openwaters')return done('REGION_NOT_VERIFIED');
 const checked=A.utcMs(p.checkedAt);
 if(!Number.isFinite(checked)||checked>now)return done('INVALID_RESPONSE_TIME');
 result.checkedAt=iso(checked);result.fetchAgeSeconds=Math.floor((now-checked)/1000);
 if(now-checked>A.MAX_AGE_MS)return done('STALE_RESPONSE');
 const sources=allowed(),credited=new Set(p.attribution.filter(x=>x&&sources.has(x.source)&&typeof x.credit==='string'&&x.credit.trim()).map(x=>x.source));
 const accepted=[];let invalid=0,uncredited=0,stale=0,outside=0;
 for(const v of p.vessels){
  if(!v||typeof v.mmsi!=='string'||!/^\d{9}$/.test(v.mmsi)||!Number.isFinite(v.lat)||!Number.isFinite(v.lon)||Math.abs(v.lat)>90||Math.abs(v.lon)>180||!Number.isFinite(A.utcMs(v.seen))){invalid++;continue;}
  if(!credited.has(v.source)){uncredited++;continue;}
  if(!A.positionFresh(v,now)){stale++;continue;}
  if(!cfg.regions[kind].some(b=>box(v,b))){outside++;continue;}
  accepted.push(v);
 }
 const conflict=conflicts(accepted),rows=A.latestReports(accepted).filter(v=>!conflict.has(v.mmsi));
 const areas=scope(port,rows,now),ages=rows.map(v=>Math.floor((now-A.utcMs(v.seen))/1000));
 result.counts={received:p.vessels.length,eligible:rows.length,local:areas.local.length,regional:areas.regional?.length??null,
  invalid,uncredited,staleOrFuture:stale,outsideQueryFootprint:outside,conflictingIdentities:conflict.size,
  removedDuplicates:accepted.filter(v=>!conflict.has(v.mmsi)).length-rows.length,
  recentMotionEligible:rows.filter(v=>A.motion(v,now).approachEligible).length};
 result.ages=ages.length?{newestSeconds:Math.min(...ages),oldestSeconds:Math.max(...ages)}:null;
 result.sourceCounts=Object.fromEntries(SOURCE_NAMES.map(s=>[s,rows.filter(v=>v.source===s).length]));
 if(invalid||uncredited||outside||conflict.size)return done('DEGRADED_RESPONSE',rows);
 if(areas.local.length)return done('LOCAL_REPORT_OBSERVED',rows);
 if(areas.regional?.length)return done('REGIONAL_REPORTS_ONLY',rows);
 if(stale)return done('NO_RECENT_LOCAL_REPORTS',rows);
 return done('NO_LOCAL_REPORTS_RECEIVED',rows);
}
function compare(port,a,b,now){
 if(port!=='calcite')return null;
 const ra=a.report,rb=b.report;
 const usable=r=>['LOCAL_REPORT_OBSERVED','REGIONAL_REPORTS_ONLY','NO_RECENT_LOCAL_REPORTS','NO_LOCAL_REPORTS_RECEIVED'].includes(r.state);
 if(!usable(ra)||!usable(rb))return {state:'NOT_VERIFIED'};
 if(Math.abs(A.utcMs(ra.checkedAt)-A.utcMs(rb.checkedAt))>60000)return {state:'NOT_PAIRED'};
 const conflict=conflicts([...a.rows,...b.rows]);
 const intersect=v=>box(v,CALCITE)&&WIDE.some(x=>box(v,x));
 const ids=rs=>new Set(rs.filter(v=>intersect(v)&&!conflict.has(v.mmsi)).map(v=>v.mmsi));
 const wa=ids(a.rows),fb=ids(b.rows);
 const localIds=rs=>ids(scope(port,rs,now).local);
 const wl=localIds(a.rows),fl=localIds(b.rows);
 const pair=(w,f)=>({wide:w.size,focused:f.size,shared:[...w].filter(x=>f.has(x)).length,wideOnly:[...w].filter(x=>!f.has(x)).length,focusedOnly:[...f].filter(x=>!w.has(x)).length});
 return {state:conflict.size?'PAIRED_WITH_CONFLICTS':'PAIRED_NORMALIZED_OBSERVATIONS',commonFootprint:pair(wa,fb),localCommonFootprint:pair(wl,fl),conflictingIdentities:conflict.size,focusedOutsideWideFootprint:b.rows.filter(v=>!intersect(v)&&!conflict.has(v.mmsi)).length,
  limitation:'Normalized endpoint comparison only; upstream source inclusion, complete coverage and incremental reliability are NOT VERIFIED.'};
}
function diagnose(port,records,now=Date.now(),mode='REPLAY'){
 const cfg=getPort(port);
 if(!Number.isFinite(now)||!['LIVE_PUBLIC_ENDPOINT','REPLAY'].includes(mode))throw new Error('Invalid diagnostic context');
 const data=Object.fromEntries(Object.keys(cfg.queries).map(k=>[k,assess(port,k,records?.[k],now)]));
 const reports=Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.report]));
 const comparison=compare(port,data.wide,data.focused,now);
 const states=Object.values(reports).map(r=>r.state);
 let nextAction='Inspect source response and existing bounded authorization; keep affected claims disabled or degraded.';
 if(states.some(s=>s==='DISPLAY_DENIED'||s==='ENTITLEMENT_NOT_VERIFIED'||s==='DISPLAY_POLICY_NOT_VERIFIED'))nextAction='Resolve existing display permission or provider entitlement; do not switch providers or fall back anonymously.';
 else if(states.some(s=>s==='DEGRADED_RESPONSE')||comparison?.state==='PAIRED_WITH_CONFLICTS')nextAction='Investigate report conflicts, source credits or geography before relying on these observations.';
 else if(states.some(s=>['UNAVAILABLE','RATE_LIMITED','INVALID_RESPONSE','REGION_NOT_VERIFIED','INVALID_RESPONSE_TIME','STALE_RESPONSE'].includes(s)))nextAction='Investigate the unavailable, invalid or stale endpoint before paired assessment; preserve independently observed valid reports without claiming coverage.';
 else if(states.some(s=>s==='LOCAL_REPORT_OBSERVED'))nextAction='Review the observed local scope and existing rights; repeat against known vessel opportunities before making reliability claims.';
 else if(states.some(s=>['REGIONAL_REPORTS_ONLY','NO_RECENT_LOCAL_REPORTS','NO_LOCAL_REPORTS_RECEIVED'].includes(s)))nextAction='Check known vessel opportunities; empty local reception is not proof of absence. Preserve honest limited-coverage state.';
 return {schema:1,mode,port,assessedAt:iso(now),localScope:cfg.localLabel,regionalScope:cfg.regionalLabel,
  queryFootprints:cfg.regions,reports,comparison,providerEntitlement:'NOT_VERIFIED',
  activation:'NOT_CERTIFIED',nextAction,
  limitations:['Endpoint observation reports only; no upstream raw rejects or source-inclusion proof.','Bounding rectangles and proximity are not channel, berth or passage proof.',...(port==='soo-locks'?['A live request may invoke the existing Soo next-ship ranking service; do not poll repeatedly.']:[]),'No arrival prediction, absence claim, commercial entitlement verification or automatic activation.',...(mode==='REPLAY'?['Replay is not current live evidence.']:[])]};
}
async function readBounded(response){
 const reader=response.body?.getReader();if(!reader)throw new Error('Missing response body');
 const chunks=[];let bytes=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES){await reader.cancel();throw new Error('Response too large');}chunks.push(Buffer.from(value));}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 }finally{reader.releaseLock();}
}
async function probe(port,fetcher=fetch){
 const cfg=getPort(port);
 const entries=await Promise.all(Object.entries(cfg.queries).map(async([kind,path])=>{
  let response;
  try{response=await fetcher(ORIGIN+path,{method:'GET',headers:{Accept:'application/json','User-Agent':'AISDiagnostic/1.0'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});}
  catch{return [kind,{http:null,payload:null}];}
  try{return [kind,{http:response.status,payload:await readBounded(response)}];}
  catch{return [kind,{http:response.status,payload:null}];}
 }));
 return Object.fromEntries(entries);
}
function args(argv){
 let port=null,live=false,input=null;
 for(let i=0;i<argv.length;i++){
  const v=argv[i];
  if(v==='--port'&&!port&&argv[i+1])port=argv[++i];
  else if(v==='--live'&&!live)live=true;
  else if(v==='--input'&&!input&&argv[i+1])input=argv[++i];
  else throw new Error('Invalid arguments');
 }
 getPort(port);
 if(live===Boolean(input))throw new Error('Choose exactly one mode');
 return {port,live,input};
}
async function main(argv){
 const opt=args(argv);
 if(opt.live)return diagnose(opt.port,await probe(opt.port),Date.now(),'LIVE_PUBLIC_ENDPOINT');
 if(fs.statSync(opt.input).size>MAX_BYTES)throw new Error('Input too large');
 const raw=JSON.parse(fs.readFileSync(opt.input,'utf8'));
 const now=A.utcMs(raw?.assessedAt);
 if(!Number.isFinite(now))throw new Error('Replay requires assessedAt UTC timestamp');
 return diagnose(opt.port,raw.records,now,'REPLAY');
}
module.exports={diagnose,probe,args,main};
if(require.main===module)main(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{console.error('Usage: npm run ais:diagnose -- --port calcite|toledo|soo-locks (--live | --input replay.json). Invalid input or diagnostic failure.');process.exitCode=1;});
