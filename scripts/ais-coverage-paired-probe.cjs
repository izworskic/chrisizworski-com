'use strict';
// Offline evidence only. Four authenticated requests per invocation, no retry,
// no public API or production polling, and no raw fixes or credentials in output.
const {randomUUID}=require('node:crypto');
const {normalize}=require('../lib/soo-ais');
const A=require('../public/assets/ais-movement');
const SOURCES=['aishub','aisstream'];
const URL_ROOT='https://ais.openwaters.io/v1/vessels';
const REGIONS=[
 {id:'welland',reference:'existing-lake-wide-footprint',wide:[[46,-93,49,-84],[41,-88,46,-81],[41,-81,45,-76]],focused:[[42.78,-79.40,43.27,-79.05]]},
 {id:'montreal',reference:'separate-seaway-region-not-lake-wide',wide:[[45.35,-73.75,45.56,-73.40]],focused:[[45.48,-73.60,45.56,-73.45]]},
];
function readPayload(raw,footprints,completedAt){
 if(raw?.type!=='FeatureCollection'||!Array.isArray(raw.features)||
    raw.features.some(f=>f?.type!=='Feature'||!f.properties||typeof f.properties!=='object'||Array.isArray(f.properties))||
    (Object.hasOwn(raw,'truncated')&&typeof raw.truncated!=='boolean')||
    (Object.hasOwn(raw,'total')&&(!Number.isSafeInteger(raw.total)||raw.total<raw.features.length)))return {state:'INVALID_RESPONSE'};
 if(raw.truncated===true||raw.features.length>=500||raw.total>raw.features.length)return {state:'RESPONSE_PARTIAL'};
 const bySource=new Map(SOURCES.map(s=>[s,[]]));
 for(const f of raw.features){
  const {kind,source}=f.properties;
  if(kind&&kind!=='vessel')continue;
  if(typeof source!=='string'||!source.trim())return {state:'SOURCE_NOT_VERIFIED'};
  if(!bySource.has(source))continue;
  const [lon,lat]=Array.isArray(f.geometry?.coordinates)?f.geometry.coordinates:[];
  const actual=footprints.find(b=>lat>=b[0]&&lat<=b[2]&&lon>=b[1]&&lon<=b[3]);
  if(!actual)continue;
  // Keep per-fix peers in memory; normalizing the whole response would deduplicate
  // early and conceal disagreements on the same vessel and timestamp.
  const [v]=normalize({type:'FeatureCollection',features:[f]},completedAt,actual).vessels;
  if(v)bySource.get(source).push(v);
 }
 const vessels=[...bySource.values()].flat(),attribution=[];
 for(const source of SOURCES){
  if(!bySource.get(source).length)continue;
  const credit=raw.attribution&&Object.hasOwn(raw.attribution,source)?raw.attribution[source]:null;
  if(typeof credit!=='string'||!credit.trim())return {state:'ATTRIBUTION_NOT_VERIFIED'};
  attribution.push({source,credit});
 }
 return {state:'RESPONSE_ACCEPTED',payload:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:new Date(completedAt).toISOString(),vessels,attribution}};
}
async function query(scope,footprints,token,fetcher,now){
 const requestId=randomUUID();
 const started=now();
 let received,startMeta;
 try{
  const url=new URL(URL_ROOT);
  for(const b of footprints)url.searchParams.append('bbox',b.join(','));
  url.searchParams.set('kind','vessel');
  url.searchParams.set('max_age','30m');
  received=await fetcher(url,{headers:{Accept:'application/geo+json,application/json','User-Agent':'GreatLakesCoverageStudy/1.0 (+https://chrisizworski.com/great-lakes-freighter-tracking/)',Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!received.ok)return {state:received.status===401||received.status===403?'CREDENTIAL_REJECTED':received.status===429?'RATE_LIMITED':'HTTP_ERROR',http:received.status};
  let raw; try{raw=await received.json();}catch{return {state:'INVALID_RESPONSE',http:received.status};}
  const completedAt=now();
  startMeta={scope,requestId,footprints,requestedAt:new Date(started).toISOString(),completedAt:new Date(completedAt).toISOString()};
  // Documented Open Waters behavior: an invalid supplied token is refused,
  // never silently downgraded to anonymous. A 200 does not prove plan rights.
  const parsed=readPayload(raw,footprints,completedAt);
  return {...parsed,http:received.status,...(parsed.payload?{receipt:startMeta}:{})};
 }catch{return {state:'REQUEST_FAILED',http:received?.status??null};}
}
function summary(record){
 return {state:record.state,http:record.http,requestId:record.receipt?.requestId??null,
   requestedAt:record.receipt?.requestedAt??null,completedAt:record.receipt?.completedAt??null};
}
// Open Waters authenticates the aggregate request, not every upstream's
// inclusion. Count only credited positive reports observed in shared geography;
// no absence or source-specific request attestation is inferred from an empty.
const inside=(v,b)=>v.lat>=b[0]&&v.lat<=b[2]&&v.lon>=b[1]&&v.lon<=b[3];
function positiveEvidence(w,f,region,source,now){
 const available=[w,f].every(r=>r.payload&&r.receipt);
 if(!available)return {state:'NOT_VERIFIED'};
 if(['requestedAt','completedAt'].some(k=>Math.abs(Date.parse(w.receipt[k])-Date.parse(f.receipt[k]))>60000))return {state:'NOT_PAIRED'};
 const inScope=v=>region.wide.some(b=>inside(v,b))&&region.focused.some(b=>inside(v,b));
 const fresh=x=>x.payload.vessels.filter(v=>v.source===source&&A.positionFresh(v,now));
 const ww=fresh(w),ff=fresh(f);
 const key=v=>v.mmsi+'@'+v.seen;
 const sharedKeys=new Set([...ww,...ff].filter(inScope).map(key));
 const peerMap=new Map(), counters={wide:new Set(),focused:new Set()}, both=new Set(),conflicting=new Set();
 for(const [scope,rs] of [['wide',ww],['focused',ff]])for(const v of rs){
  const id=key(v);if(!sharedKeys.has(id))continue;
  const value=peerMap.get(id)||{first:v,scopes:new Set()};
  if(['lat','lon','speedKnots','course','heading'].some(k=>v[k]!==value.first[k]))conflicting.add(v.mmsi);
  if(inScope(v)){value.scopes.add(scope);counters[scope].add(v.mmsi);}
  peerMap.set(id,value);
  if(value.scopes.size===2)both.add(v.mmsi);
 }
 if(conflicting.size)return {state:'CONTRADICTORY_PAIR',conflictCount:conflicting.size};
 return {state:both.size?'SHARED_ATTRIBUTED_FIXES_OBSERVED':'UPSTREAM_INCLUSION_NOT_VERIFIED',
     wideObserved:counters.wide.size,focusedObserved:counters.focused.size,sharedExactFixVessels:both.size};
}
async function probe({token,fetcher=fetch,now=Date.now}={}){
 if(typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))return {provider:'Open Waters',state:'CREDENTIAL_NOT_AVAILABLE',requestBudget:4,regions:[]};
 const results=[];
 for(const region of REGIONS){
  const [w,f]=await Promise.all([query('wide',region.wide,token.trim(),fetcher,now),query('focused',region.focused,token.trim(),fetcher,now)]);
  const run={id:region.id,reference:region.reference,wide:summary(w),focused:summary(f),sources:{}};
  for(const source of SOURCES)run.sources[source]=positiveEvidence(w,f,region,source,now());
  results.push(run);
  // A rejected credential or rate limit must not trigger additional queries.
  if([w.state,f.state].some(s=>s==='CREDENTIAL_REJECTED'||s==='RATE_LIMITED'))break;
 }
 return {provider:'Open Waters',state:'BOUNDED_PROBE_COMPLETE',requestBudget:4,regions:results};
}
const PORTFOLIO=[
 {id:'bay-city',focused:[[43.50,-84.15,44.35,-83.25]]},
 {id:'marquette',focused:[[46.49,-87.58,46.74,-87.19]]},
 {id:'mackinac',focused:[[45.77,-84.93,45.88,-84.50]]}
];
async function probePortfolio({token,fetcher=fetch,now=Date.now}={}){
 const meta={provider:'Open Waters',benchmark:'great-lakes-portfolio',requestBudget:4};
 if(typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))return {...meta,state:'CREDENTIAL_NOT_AVAILABLE',regions:[]};
 const wide=REGIONS[0].wide;
 const broad=await query('wide',wide,token.trim(),fetcher,now);
 if(!broad.payload)return {...meta,state:'WIDE_NOT_VERIFIED',wide:summary(broad),regions:[]};
 const paired=await Promise.all(PORTFOLIO.map(async region=>{
   const focus=await query('focused',region.focused,token.trim(),fetcher,now);
   const evidence={...region,wide};
   return {id:region.id,focused:summary(focus),sources:Object.fromEntries(SOURCES.map(source=>[source,positiveEvidence(broad,focus,evidence,source,now())]))};
 }));
 return {...meta,state:'BOUNDED_PROBE_COMPLETE',wide:summary(broad),regions:paired};
}
module.exports={probe,probePortfolio,readPayload};
if(require.main===module)(process.argv[2]==='--portfolio'?probePortfolio:probe)({token:process.env.OPEN_WATERS_API_TOKEN})
 .then(result=>console.log(JSON.stringify(result)))
 .catch(()=>{console.error('AIS paired probe failed without sending raw data');process.exitCode=1;});
