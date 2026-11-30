'use strict';
const {createHash}=require('node:crypto');
const WY='https://rules.wyo.gov/AjaxHandler.ashx?handler=GetRuleVersionHTML&RULE_VERSION_ID=25559';
const sources=[
 ['ID-stations','https://services1.arcgis.com/CNPdEkvnGl65jCX8/ArcGIS/rest/services/Watercraft_Inspection_Station_Locations_FS/FeatureServer/0'],
 ...[17,18,19].map(n=>['MT-layer-'+n,'https://fwp-gis.mt.gov/arcgis/rest/services/fish/fishViewer/MapServer/'+n])
];
const hash=s=>createHash('sha256').update(s).digest('hex');
async function get(url){
 const started=new Date().toISOString();
 try{
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000),headers:{accept:'application/json,text/html'}});
  if(!res.ok) throw Error('HTTP '+res.status);
  const body=await res.text();
  if(body.length>5000000)throw Error('Body exceeds research cap');
  return {started,status:res.status,body,sha256:hash(body)};
 }catch(e){throw Error(e.message+(e.cause?.code?' '+e.cause.code:''));}
}
function json(r){const j=JSON.parse(r.body);if(j.error)throw Error('ArcGIS error '+j.error.code);return j;}
function url(base,p){return base+'/query?'+new URLSearchParams(p);}
function points(data,count){
 if(!Number.isSafeInteger(count)||count<0||count>1000)throw Error('Unexpected count or exceeds bounded query');
 if(!Array.isArray(data.features)||data.features.length!==count||data.exceededTransferLimit===true)throw Error('Incomplete station inventory');
 if(count===0)return {count,validatedPoints:0,coverage:'empty-unverified'};
 const sr=data.spatialReference;
 if(!sr||![4326].includes(sr.latestWkid??sr.wkid))throw Error('Unexpected coordinate reference system');
 const id=data.objectIdFieldName||data.objectIdField||'OBJECTID',ids=new Set();
 for(const f of data.features){
  const g=f.geometry,a=f.attributes;
  if(!a||!Number.isSafeInteger(a[id])||ids.has(a[id]))throw Error('Invalid or duplicate station ID');
  ids.add(a[id]);
  if(!g||!Number.isFinite(g.x)||!Number.isFinite(g.y)||g.x< -180||g.x>180||g.y< -90||g.y>90)throw Error('Invalid station geometry');
 }
 return {count,validatedPoints:count,coverage:'feature-delivery-only'};
}
async function station([id,base],selected){
 const c=await get(url(base,{where:'1=1',returnCountOnly:'true',f:'json'}));
 const count=json(c).count;
 if(!Number.isSafeInteger(count)||count<0||count>1000)throw Error('Unexpected count or exceeds bounded query');
 const r=await get(url(base,{where:'1=1',outFields:'*',returnGeometry:'true',outSR:'4326',f:'json'}));
 const data=json(r),validated=points(data,count);
 selected.push(...require('./route-replay.cjs').stationFacts(data.features,id));
 return {id,status:'delivered',checkedAt:r.started,source:base,sha256:r.sha256,...validated};
}
async function rule(){
 const r=await get(WY);
 const text=r.body.replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;/gi,'').replace(/\s/g,'').toLowerCase();
 for(const token of ['040.0001.62.08212026','chapter62','section10','november1,2026'])
  if(!text.includes(token))throw Error('Missing expected rule marker: '+token);
 return {id:'WY-filed-rule',status:'delivered',checkedAt:r.started,source:WY,sha256:r.sha256,coverage:'filed-text-delivery-only'};
}
async function alpine(){
 const source='https://wgfd.wyo.gov/Fishing-and-Boating/Aquatic-Invasive-Species-Prevention/AIS-Inspection-Locations/Alpine';
 try{
  const r=await get(source);
  const plain=r.body.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').toLowerCase();
  if(!plain.includes('alpine')||!plain.includes('port of entry'))throw Error('Expected Alpine station identity missing');
  return {source,status:'delivered-text-only',sha256:r.sha256,checkedAt:r.started,stationGeography:'unverified',schedule:'unverified',routeAcceptance:false};
 }catch(e){return {source,status:'unavailable',error:e.message,stationGeography:'unverified',schedule:'unverified',routeAcceptance:false};}
}
async function main(){
 const selected=[];
 const work=[['WY-filed-rule',rule],...sources.map(s=>[s[0],()=>station(s,selected)])];
 const rows=await Promise.all(work.map(async ([id,fn])=>{try{return await fn();}catch(e){return {id,status:'unavailable',error:e.message};}}));
 const routes=await require('./route-replay.cjs').replay(get,selected);
 const pairs=require('./reconcile.cjs').candidatePairs(selected);
 const inventory=require('./reconcile.cjs').inventory(selected);
 const entranceEvidence=await require('./entrance-evidence.cjs').probeEntrances(get);
 const wyStation=await alpine();
 const stRegis=await require('./st-regis-pilot.cjs').run(get,selected,routes);
 console.log(JSON.stringify({mode:'bounded-research',checkedAt:new Date().toISOString(),rows,stationRecordCount:selected.length,inventory,identityPairs:pairs,routes,wyStation,entranceEvidence,stRegis,routeAcceptance:false,visitorClearance:false},null,2));
 if(routes.some(r=>r.status!=='routed'))process.exitCode=1;
 if(rows.some(r=>r.status!=='delivered'))process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={points};
