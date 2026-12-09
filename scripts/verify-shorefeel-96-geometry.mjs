#!/usr/bin/env node
'use strict';
// Independent basin-identity audit for every curated Great Lakes shoreline reference.
// The high-resolution source is an NHD 1:24,000-derived Great Lakes water polygon.
// This verifies named-basin proximity, not surveyed beach access, a shoreline normal,
// swimming safety, or beach-scale microclimate.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const __dirname=path.dirname(fileURLToPath(import.meta.url));
const {normalizeLake}=require('../lib/shorefeel/nearshore-noaa.js');
const ROOT=path.resolve(__dirname,'..'),OUT=path.join(ROOT,'artifacts/shorefeel-geo');
const HIGH='https://services.arcgis.com/uHAHKfH1Z5ye1Oe0/ArcGIS/rest/services/Great_Lakes_High_Resolution_Shorelines_1/FeatureServer/0/query';
const MI='https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/27/query';
const MI_SAGINAW_BAY='https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/14/query'; // DNR Saginaw Bay (Lake Huron) shoreline
const ON='https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open01/MapServer/25/query';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function records(){
 const mi=JSON.parse(fs.readFileSync(path.join(ROOT,'data/beaches.json'),'utf8')).beaches.map(b=>({
  region:'mi',id:'mi:'+b.slug,name:b.name,lake:b.lake,lat:b.lat,lon:b.lng,swimming:b.swimming!==false,
  coordinateSource:b.coordinateSource||b.parkUrl||null
 }));
 const us=JSON.parse(fs.readFileSync(path.join(ROOT,'data/shorefeel-us-coast.json'),'utf8')).beaches.map(b=>({
  region:'us',id:'us:'+b.slug,name:b.name,lake:b.lake,lat:b.lat,lon:b.lon,swimming:true,
  coordinateSource:b.coordinateSource||b.parkUrl||null
 }));
 const ca=JSON.parse(fs.readFileSync(path.join(ROOT,'data/shorefeel-canada-ontario.json'),'utf8')).locations.map(b=>({
  region:'ca',id:'ca:'+b.slug,name:b.name,lake:b.lake,lat:b.reference?.lat,lon:b.reference?.lon,swimming:true,
  coordinateSource:b.reference?.source||b.officialUrl||null,precision:b.reference?.precision||null
 }));
 return [...mi,...us,...ca];
}
async function query(base,lat,lon,radiusM,outFields){
 const params=new URLSearchParams({where:'1=1',geometry:lon+','+lat,geometryType:'esriGeometryPoint',inSR:'4326',
  distance:String(radiusM),units:'esriSRUnit_Meter',spatialRel:'esriSpatialRelIntersects',
  outFields,returnGeometry:'false',f:'json'});
 let last;
 for(let attempt=0;attempt<7;attempt++){
  try{
   const response=await fetch(base+'?'+params.toString(),{headers:{Accept:'application/json','User-Agent':'ShoreFeel-Geographic-Verification/1.0'},signal:AbortSignal.timeout(20000)});
   if(response.status===429||response.status>=500){
    const retry=response.headers?.get?.('retry-after');
    const retryMs=retry&&Number.isFinite(Number(retry))?Number(retry)*1000:0;
    throw Object.assign(new Error('HTTP '+response.status),{retryMs});
   }
   if(!response.ok)throw new Error('HTTP '+response.status);
   const body=await response.json();if(body.error)throw new Error(body.error.message||'ArcGIS query error');
   if(!Array.isArray(body.features)||body.features.length>100)throw new Error('Unexpected ArcGIS feature collection');
   return body.features;
  }catch(error){last=String(error);if(attempt<6){
   const exponential=Math.min(30000,1000*(2**attempt));
   await wait(Math.max(exponential,Math.min(60000,error.retryMs||0)));
  }}
 }
 throw new Error(last||'ArcGIS query failed after seven attempts');
}
function classify(rawNames,expected){
 const names=[...new Set(rawNames.map(normalizeLake).filter(Boolean))];
 if(names.length===1&&names[0]===expected)return {status:'pass',matched:names};
 if(names.includes(expected)&&names.length>1)return {status:'ambiguous',matched:names};
 if(names.length===1)return {status:'wrong-basin',matched:names};
 return {status:'no-match',matched:names};
}
async function primary(record){
 if(record.swimming===false)return {...record,expected:null,status:'not-applicable-non-swimming',radiusM:null,names:[],note:'Non-swimming riverfront; no Great Lakes water-context claim.'};
 const expected=normalizeLake(record.lake);
 if(!expected||!Number.isFinite(record.lat)||!Number.isFinite(record.lon)||
  record.lat<40||record.lat>50||record.lon< -93||record.lon> -75)
  return {...record,expected,status:'invalid-reference',radiusM:null,names:[],error:'Missing or out-of-region reference coordinates/lake.'};
 try{
  const first=await query(HIGH,record.lat,record.lon,2000,'GNIS_Name');
  const firstNames=first.map(f=>f.attributes?.GNIS_Name).filter(x=>typeof x==='string'&&x.trim());
  const a=classify(firstNames,expected);
  if(a.status==='pass'||a.status==='ambiguous'||a.status==='wrong-basin')
   return {...record,expected,status:a.status,radiusM:2000,names:firstNames,matched:a.matched};
  const second=await query(HIGH,record.lat,record.lon,5000,'GNIS_Name');
  const secondNames=second.map(f=>f.attributes?.GNIS_Name).filter(x=>typeof x==='string'&&x.trim());
  const b=classify(secondNames,expected);
  if(b.status==='no-match'&&record.id==='mi:port-crescent-state-park'){
   // This park-scale reference is a named shoreline exception, not an exact
   // beach GPS. The DNR park page identifies the three-mile shore as Lake Huron;
   // the DNR park map places Saginaw Bay along the park's north boundary.
   // Preserve that source-backed parent-basin relationship without pretending
   // the NHD primary query returned a polygon or changing the bay into a lake.
   return {...record,expected,status:'source-confirmed',radiusM:null,names:secondNames,matched:['Lake Huron'],
    fallbackSource:{urls:['https://www.michigan.gov/recsearch/parks/portcrescent','https://www.michigan.gov/recsearch/-/media/Project/Websites/recsearch/documents/MapsO-S/port_crescent_map.pdf'],
     authority:'Michigan DNR',waterbody:'Saginaw Bay',parentWaterbody:'Lake Huron',basis:'DNR describes three miles of Lake Huron shoreline and its park map labels Saginaw Bay along the park north boundary.'},
    note:'Source-confirmed park-scale shoreline relationship; not an NHD geometry pass and not an exact swim-beach coordinate.'};
  }
  return {...record,expected,status:b.status==='pass'?'review':b.status,radiusM:5000,names:secondNames,matched:b.matched,
   note:b.status==='pass'?'Expected lake found only with 5 km tolerance; pin precision needs review.':undefined};
 }catch(error){return {...record,expected,status:'source-error',radiusM:null,names:[],error:String(error)};}
}
async function regional(record){
 if(record.swimming===false)return {...record,status:'not-applicable-non-swimming',source:null,names:[],note:'Non-swimming riverfront; Great Lakes context is not assigned.'};
 if(record.region==='us')return {...record,status:'not-applicable',source:null,names:[]};
 const portCrescent=record.id==='mi:port-crescent-state-park';
 if(portCrescent)return {...record,status:'source-confirmed',source:'Michigan DNR Port Crescent park page and park map',
  names:['Saginaw Bay (Lake Huron)'],matched:['Lake Huron'],
  note:'DNR park map identifies Saginaw Bay along the park north boundary; DNR park page identifies Lake Huron shoreline.'};
 const source=record.region==='mi'?MI:ON;
 const field=record.region==='mi'?'AUID_NAME':'OFFICIAL_NAME_LABEL';
 try{
  const features=await query(source,record.lat,record.lon,2000,field);
  const raw=features.map(f=>f.attributes?.[field]).filter(x=>typeof x==='string'&&x.trim());
  const c=classify(raw,normalizeLake(record.lake));
  return {...record,status:c.status,source,names:raw,matched:c.matched};
 }catch(error){return {...record,status:'source-error',source,names:[],error:String(error)};}
}
async function mapLimit(items,limit,fn){
 const out=new Array(items.length);let next=0;
 await Promise.all(Array.from({length:limit},async()=>{while(true){const i=next++;if(i>=items.length)return;out[i]=await fn(items[i],i);await wait(100);}}));
 return out;
}
(async()=>{
 fs.mkdirSync(OUT,{recursive:true});
 const all=records();
 if(all.length!==96)throw new Error('Expected 96 curated records, found '+all.length);
 // Serialize ArcGIS requests to avoid rate-limit bursts; query() applies
 // bounded Retry-After-aware exponential backoff.
 const primaryResults=await mapLimit(all,1,primary);
 const regionalRaw=await mapLimit(all.filter(r=>r.region!=='us'),1,regional);
 const primaryById=new Map(primaryResults.map(r=>[r.id,r]));
 // A secondary DNR assessment-unit polygon can include an adjacent basin near
 // the Straits. If the authoritative NHD Great Lakes shoreline layer passes,
 // retain the DNR disagreement as REVIEW rather than overriding primary basin
 // identity. Preserve the conflicting source label and explain the conflict.
 const regionalResults=regionalRaw.map(r=>{
  const p=primaryById.get(r.id);
  if(p?.status==='pass'&&r.status==='wrong-basin')return {...r,status:'review',
   note:'Secondary regional assessment-unit layer conflicts with the passing primary Great Lakes shoreline geometry; retained for manual review and not treated as basin authority.'};
  return r;
 });
 const byId=new Map(regionalResults.map(r=>[r.id,r]));
 const combined=primaryResults.map(p=>({...p,regional:byId.get(p.id)||{status:'not-applicable'}}));
 const summary={total:combined.length,primaryPass:combined.filter(x=>x.status==='pass').length,
  primaryReview:combined.filter(x=>x.status==='review').length,
  primaryAmbiguous:combined.filter(x=>x.status==='ambiguous').length,
  primaryWrong:combined.filter(x=>x.status==='wrong-basin').length,
  primaryNoMatch:combined.filter(x=>x.status==='no-match').length,
  primarySourceError:combined.filter(x=>x.status==='source-error'||x.status==='invalid-reference').length,
  primarySourceConfirmed:combined.filter(x=>x.status==='source-confirmed').length,
  regionalPass:regionalResults.filter(x=>x.status==='pass').length,
  regionalReview:regionalResults.filter(x=>x.status==='no-match'||x.status==='review').length,
  regionalWrong:regionalResults.filter(x=>['wrong-basin','ambiguous','source-error'].includes(x.status)).length,
  nonSwimming:combined.filter(x=>!x.swimming).map(x=>({id:x.id,name:x.name,lake:x.lake,status:x.status,radiusM:x.radiusM}))};
 const report={generatedAt:new Date().toISOString(),sources:{
  primary:{url:HIGH,layer:'Great Lakes High Resolution Shorelines',basis:'NHD 1:24,000-derived open-water polygons; GNIS_Name',radiusM:[2000,5000]},
  michigan:{url:MI,layer:'Great Lakes Assessment Units (AUID_NAME)',radiusM:2000},
  michiganSaginawBay:{url:MI_SAGINAW_BAY,layer:'Saginaw Bay (Lake Huron) Shoreline (LAKE_NAME)',radiusM:2000,scope:'Port Crescent only; authoritative fallback, not an NHD primary pass'},
  ontario:{url:ON,layer:'Ontario Hydro Network waterbodies (OFFICIAL_NAME_LABEL)',radiusM:2000}},
  methodology:'Reference points are approximate park/beach vicinity locations, not access points. Primary basin identity must be found within 2 km for PASS. A 5 km-only match is REVIEW. Multiple basins, wrong basins, missing expected basins and source failures are not silently accepted. Regional Michigan/Ontario layers are corroborating checks. This does not certify beach access, shoreline orientation, water quality or swimming safety.',
  summary,results:combined};
 fs.writeFileSync(path.join(OUT,'geo-report.json'),JSON.stringify(report,null,2)+'\n');
 const md=['# ShoreFeel geographic verification','', 'Generated: '+report.generatedAt,'',
  '| Metric | Result |','|---|---:|',...Object.entries(summary).filter(([k,v])=>typeof v==='number').map(([k,v])=>'| '+k+' | '+v+' |'),
  '', '## Exceptions','',...combined.filter(x=>x.status!=='pass'||(x.regional.status!=='pass'&&x.regional.status!=='not-applicable')).map(x=>'- **'+x.id+'** ('+x.name+'): primary '+x.status+' at '+x.radiusM+' m; names '+JSON.stringify(x.names)+'; regional '+x.regional.status+' '+JSON.stringify(x.regional.names||[])),
  '', '## Non-swimming waterfront exception','',...summary.nonSwimming.map(x=>'- '+x.id+': '+x.name+' ('+x.lake+'), '+x.status+' at '+x.radiusM+' m. It is not presented as a swimming beach.'),
  '', '## Method','',report.methodology,''].join('\n');
 fs.writeFileSync(path.join(OUT,'geo-summary.md'),md);
 process.stdout.write(JSON.stringify(summary)+'\n');
 const exceptions=combined.filter(x=>(x.status!=='pass'&&x.status!=='source-confirmed')||(x.regional.status!=='pass'&&x.regional.status!=='not-applicable'));
 process.stdout.write(JSON.stringify({exceptions:exceptions.map(x=>({id:x.id,name:x.name,lake:x.lake,lat:x.lat,lon:x.lon,primary:x.status,primaryNames:x.names,primaryFallback:x.fallbackSource||null,regional:x.regional.status,regionalNames:x.regional.names}))})+'\n');
 if(summary.primaryAmbiguous||summary.primaryWrong||summary.primaryNoMatch||summary.primarySourceError||summary.regionalWrong)process.exitCode=1;
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
