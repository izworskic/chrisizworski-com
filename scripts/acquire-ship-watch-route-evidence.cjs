#!/usr/bin/env node
'use strict';
// One bounded, explicit OFFLINE research acquisition of USACE source linework.
// Raw source is preserved outside the production tree. No route is automatically
// selected, connected, validated for navigation or published.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const source='https://geospatial.sec.usace.army.mil/server/rest/services/Hosted/National_Waterway_Network_(NWN)/FeatureServer/0/query';
const scopes={saginaw:[-84.05,43.45,-83.1,44.1],marquette:[-87.55,46.45,-86.4,47.05],mackinac:[-85.4,45.55,-83.8,46.05]};
const cap=5*1024*1024;
async function collect(name,bbox,dir){
 const params=new URLSearchParams({where:'1=1',geometry:bbox.join(','),geometryType:'esriGeometryEnvelope',
  inSR:'4326',spatialRel:'esriSpatialRelIntersects',outFields:'orig_fid',returnGeometry:'true',outSR:'4326',
  resultRecordCount:'1000',f:'json'});
 const url=source+'?'+params;
 const started=new Date().toISOString();
 try{
  const res=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'error',headers:{Accept:'application/json','User-Agent':'GreatLakesShipWatchResearch/1.0'}});
  if(!res.ok)throw Error('HTTP '+res.status);
  const declared=Number(res.headers.get('content-length'));if(declared>cap)throw Error('response exceeds cap');
  const reader=res.body.getReader();const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>cap)throw Error('response exceeds cap');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  const raw=Buffer.concat(chunks),doc=JSON.parse(raw.toString('utf8'));
  if(doc.error||doc.exceededTransferLimit||!Array.isArray(doc.features)||!doc.features.length)throw Error('empty, partial or invalid feature response');
  const valid=doc.features.every(f=>Array.isArray(f.geometry?.paths)&&f.geometry.paths.length&&f.geometry.paths.every(p=>p.length>=2&&p.every(q=>Array.isArray(q)&&Number.isFinite(q[0])&&Number.isFinite(q[1])&&Math.abs(q[0])<=180&&Math.abs(q[1])<=90)));
  if(!valid)throw Error('invalid WGS84 polyline geometry');
  await fs.writeFile(path.join(dir,name+'.json'),raw,{flag:'wx'});
  return {site:name,source:url,bbox,started,completed:new Date().toISOString(),status:'RAW_GEOMETRY_ACQUIRED_NOT_ROUTE_REVIEWED',
    byteCount:raw.length,sha256:crypto.createHash('sha256').update(raw).digest('hex'),features:doc.features.length,
    etag:res.headers.get('etag'),spatialReference:doc.spatialReference??null};
 }catch(e){return {site:name,source:url,bbox,started,status:'NOT_VERIFIED',reason:String(e.message).slice(0,250)};}
}
async function main(){
 const dir=process.argv[2];
 if(!dir||process.argv.length!==3||path.resolve(dir).startsWith(path.resolve('public')+path.sep))throw Error('Use a research output directory outside public/');
 await fs.mkdir(dir,{recursive:true});
 const results=await Promise.all(Object.entries(scopes).map(([name,bbox])=>collect(name,bbox,dir)));
 const manifest={kind:'OFFLINE_USACE_SOURCE_INVENTORY',results,routeReviewed:false,forecastEnabled:false};
 await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(manifest,null,2));
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
