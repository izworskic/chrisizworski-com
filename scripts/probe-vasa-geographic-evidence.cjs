"use strict";
// Research only. Unreconciled official line features are never promoted to visitor navigation.
// ArcGIS native CRS EPSG:3078; explicitly request WGS84 lon/lat and inspect spatialReference.
const fs=require("node:fs/promises");
const base="https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer";
const out="artifacts/michigan-winter-trails-experience-20261122";
const layers=[[5,"SkiingName"],[6,"SnowshoeName"],[3,"BikingName"]];
const rad=x=>x*Math.PI/180;
function lineMiles(path){let meters=0;for(let i=1;i<path.length;i++){const [a,b]=path[i-1],[c,d]=path[i];const h=Math.sin(rad(d-b)/2)**2+Math.cos(rad(b))*Math.cos(rad(d))*Math.sin(rad(c-a)/2)**2;meters+=2*6371008.8*Math.asin(Math.sqrt(Math.min(1,h)));}return meters/1609.344;}
async function get(url){const res=await fetch(url,{signal:AbortSignal.timeout(18000)});if(!res.ok)throw Error("HTTP "+res.status);const d=await res.json();if(d.error)throw Error([d.error.message,...(d.error.details||[])].join(" | "));return d;}
const bbox={xmin:-85.56,ymin:44.65,xmax:-85.40,ymax:44.80,spatialReference:{wkid:4326}};
function validPoint(p){return Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=-85.65&&p[0]<=-85.30&&p[1]>=44.55&&p[1]<=44.90}
async function probe([layer,name]){
 const q=new URLSearchParams({where:"(TrailNamePrimary LIKE '%Vasa%' OR "+name+" LIKE '%Vasa%')",geometry:JSON.stringify(bbox),geometryType:"esriGeometryEnvelope",inSR:"4326",spatialRel:"esriSpatialRelIntersects",outFields:"OBJECTID,TrailNamePrimary,"+name+",SegmentLengthMiles,TrailNetwork,OpenClosedStatusNonmotor,TrailGrooming",returnGeometry:"true",returnZ:"false",outSR:"4326",resultRecordCount:"250",f:"json"});
 const url=base+"/"+layer+"/query?"+q;
 try{
  const countQuery=new URLSearchParams(q);for(const k of ["outFields","returnGeometry","returnZ","outSR","resultRecordCount"])countQuery.delete(k);countQuery.set("returnCountOnly","true");
  const count=await get(base+"/"+layer+"/query?"+countQuery);
  if(!Number.isInteger(count.count)||count.count<0||count.count>250)throw Error("unbounded or invalid count");
  const d=await get(url);
  if(d.features?.length!==count.count)throw Error("count mismatch: "+count.count+" expected");
  if(!Array.isArray(d.features)||d.exceededTransferLimit)throw Error("missing or incomplete feature collection");
  if(d.features.length&&![4326].includes(d.spatialReference?.latestWkid||d.spatialReference?.wkid))throw Error("unexpected output CRS");
  const ids=new Set();
  for(const feature of d.features){
   const id=feature.attributes?.OBJECTID,paths=feature.geometry?.paths;
   if(!Number.isInteger(id)||ids.has(id)||!Array.isArray(paths)||!paths.length||!paths.every(p=>p.length>=2&&p.every(validPoint)))throw Error("duplicate, malformed or out-of-area feature");
   ids.add(id);
  }
  const records=d.features.map(f=>({id:f.attributes.OBJECTID,primary:f.attributes.TrailNamePrimary,activityName:f.attributes[name],network:f.attributes.TrailNetwork,sourceMiles:f.attributes.SegmentLengthMiles,geometryMiles:+f.geometry.paths.reduce((sum,p)=>sum+lineMiles(p),0).toFixed(3),paths:f.geometry.paths.length,closure:f.attributes.OpenClosedStatusNonmotor,groomingPolicy:f.attributes.TrailGrooming}));
  const evidence={layer,source:url,checkedAt:new Date().toISOString(),state:d.features.length?"unreconciled-segments":"no-matching-records",count:d.features.length,names:[...new Set(d.features.map(f=>f.attributes.TrailNamePrimary))],objectIds:[...ids],records,navigationReady:false};
  await fs.writeFile(out+"/vasa-gis-layer-"+layer+".json",JSON.stringify({evidence,features:d.features},null,2));
  return evidence;
 }catch(e){return {layer,source:url,checkedAt:new Date().toISOString(),state:"source-unavailable-or-invalid",reason:String(e.message).slice(0,200),navigationReady:false};}
}
(async()=>{await fs.mkdir(out,{recursive:true});const report=await Promise.all(layers.map(probe));await fs.writeFile(out+"/vasa-gis-research.json",JSON.stringify(report,null,2));console.log(JSON.stringify(report));})().catch(e=>{console.error(e.message);process.exitCode=1});
