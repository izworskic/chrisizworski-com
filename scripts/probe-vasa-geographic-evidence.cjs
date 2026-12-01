"use strict";
// Research only. Unreconciled official line features are never promoted to visitor navigation.
// ArcGIS native CRS EPSG:3078; explicitly request WGS84 lon/lat and inspect spatialReference.
const fs=require("node:fs/promises");
const base="https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer";
const out="artifacts/michigan-winter-trails-experience-20261122";
const layers=[[5,"SkiingName"],[6,"SnowshoeName"],[3,"BikingName"]];
const bbox={xmin:-85.56,ymin:44.65,xmax:-85.40,ymax:44.80,spatialReference:{wkid:4326}};
function validPoint(p){return Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=-85.65&&p[0]<=-85.30&&p[1]>=44.55&&p[1]<=44.90}
async function probe([layer,name]){
 const q=new URLSearchParams({where:"(TrailNamePrimary LIKE '%Vasa%' OR "+name+" LIKE '%Vasa%')",geometry:JSON.stringify(bbox),geometryType:"esriGeometryEnvelope",inSR:"4326",spatialRel:"esriSpatialRelIntersects",outFields:"OBJECTID,TrailNamePrimary,"+name+",SegmentLengthMiles",returnGeometry:"true",returnZ:"false",outSR:"4326",resultRecordCount:"250",f:"json"});
 const url=base+"/"+layer+"/query?"+q;
 try{
  const res=await fetch(url,{signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error("HTTP "+res.status);
  const d=await res.json();
  if(d.error)throw Error(d.error.message||"ArcGIS error");
  if(!Array.isArray(d.features)||d.exceededTransferLimit)throw Error("missing or incomplete feature collection");
  if(![4326].includes(d.spatialReference?.latestWkid||d.spatialReference?.wkid))throw Error("unexpected output CRS");
  const ids=new Set();
  for(const feature of d.features){
   const id=feature.attributes?.OBJECTID,paths=feature.geometry?.paths;
   if(!Number.isInteger(id)||ids.has(id)||!Array.isArray(paths)||!paths.length||!paths.every(p=>p.length>=2&&p.every(validPoint)))throw Error("duplicate, malformed or out-of-area feature");
   ids.add(id);
  }
  const evidence={layer,source:url,checkedAt:new Date().toISOString(),state:d.features.length?"unreconciled-segments":"no-matching-records",count:d.features.length,names:[...new Set(d.features.map(f=>f.attributes.TrailNamePrimary))],objectIds:[...ids],navigationReady:false};
  await fs.writeFile(out+"/vasa-gis-layer-"+layer+".json",JSON.stringify({evidence,features:d.features},null,2));
  return evidence;
 }catch(e){return {layer,source:url,checkedAt:new Date().toISOString(),state:"source-unavailable-or-invalid",reason:String(e.message).slice(0,200),navigationReady:false};}
}
(async()=>{await fs.mkdir(out,{recursive:true});const report=await Promise.all(layers.map(probe));await fs.writeFile(out+"/vasa-gis-research.json",JSON.stringify(report,null,2));console.log(JSON.stringify(report));})().catch(e=>{console.error(e.message);process.exitCode=1});
