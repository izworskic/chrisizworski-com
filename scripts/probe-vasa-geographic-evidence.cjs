"use strict";
// Research only. Unreconciled official line features are never promoted to visitor navigation.
// ArcGIS native CRS EPSG:3078; explicitly request WGS84 lon/lat and inspect spatialReference.
const fs=require("node:fs/promises");
const base="https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer";
const out="artifacts/michigan-winter-trails-experience-20261122";
const layers=[[5,"SkiingName"],[6,"SnowshoeName"],[3,"BikingName"],[6,"SnowshoeName","bartlett-spatial"]];
const rad=x=>x*Math.PI/180;
function gapMeters([a,b],[c,d]){const h=Math.sin(rad(d-b)/2)**2+Math.cos(rad(b))*Math.cos(rad(d))*Math.sin(rad(c-a)/2)**2;return 2*6371008.8*Math.asin(Math.sqrt(Math.min(1,h)));}
function lineMiles(path){let meters=0;for(let i=1;i<path.length;i++)meters+=gapMeters(path[i-1],path[i]);return meters/1609.344;}
async function get(url){const res=await fetch(url,{signal:AbortSignal.timeout(18000)});if(!res.ok)throw Error("HTTP "+res.status);const d=await res.json();if(d.error)throw Error([d.error.message,...(d.error.details||[])].join(" | "));return d;}
const bbox={xmin:-85.56,ymin:44.65,xmax:-85.40,ymax:44.80,spatialReference:{wkid:4326}};
function validPoint(p){return Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=-85.65&&p[0]<=-85.30&&p[1]>=44.55&&p[1]<=44.90}
async function probe([layer,name,scope="name-and-envelope"]){
 const box=scope==="bartlett-spatial"?{xmin:-85.515,ymin:44.73,xmax:-85.47,ymax:44.77,spatialReference:{wkid:4326}}:bbox;
 const where=scope==="bartlett-spatial"?"1=1":"(TrailNamePrimary LIKE '%Vasa%' OR "+name+" LIKE '%Vasa%')";
 const q=new URLSearchParams({where,geometry:JSON.stringify(box),geometryType:"esriGeometryEnvelope",inSR:"4326",spatialRel:"esriSpatialRelIntersects",outFields:"OBJECTID,TrailNamePrimary,"+name+",SegmentLengthMiles,TrailNetwork,OpenClosedStatusNonmotor,TrailGrooming",returnGeometry:"true",returnZ:"false",outSR:"4326",resultRecordCount:"250",f:"json"});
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
  const evidence={layer,scope,source:url,checkedAt:new Date().toISOString(),state:d.features.length?"unreconciled-segments":"no-matching-records",count:d.features.length,names:[...new Set(d.features.map(f=>f.attributes.TrailNamePrimary))],objectIds:[...ids],records,navigationReady:false};
  await fs.writeFile(out+"/vasa-gis-layer-"+layer+(scope==="bartlett-spatial"?"-bartlett-spatial":"")+".json",JSON.stringify({evidence,features:d.features},null,2));
  return evidence;
 }catch(e){return {layer,scope,source:url,checkedAt:new Date().toISOString(),state:"source-unavailable-or-invalid",reason:String(e.message).slice(0,200),navigationReady:false};}
}
const candidates=[
 ["Meadows approach",[7943,7942,7887,-7942,-7943]],
 ["Meadows junction",[7942,7887,-7942]],
 ["Headwaters 5K",[7888,7891,7890,7889,-7888]],
 ["10K",[7888,7891,18900,7894,-4575,-3482,-18897,-7893,7892,-7890,-7891,-7888]],
 ["25K A",[7888,7891,18900,7894,4576,-18891,-18892,-19536,-7944,7895,7931,7930,5459,4580,7937,-7938,-4578,-14521,-4581,-14528,-18898,-18906,-3483,-18909,-18907,-18895,-7893,7892,-7890,-7891,-7888]],
 ["25K B",[7888,7891,18900,7894,4576,-18891,18893,-19536,-7944,7895,7931,7930,5459,4580,7937,-7938,-4578,-14521,-4581,-14528,-18898,-18906,-3483,-18909,-18907,-18895,-7893,7892,-7890,-7891,-7888]]
];
function reconcile(ski,bike){
 const index=new Map(ski.features.map(f=>[f.attributes.OBJECTID,f]));
 const other=new Map(bike.features.map(f=>[f.attributes.OBJECTID,f]));
 const shared=[...index.keys()].filter(id=>other.has(id));
 const identical=shared.filter(id=>JSON.stringify(index.get(id).geometry)===JSON.stringify(other.get(id).geometry));
 const traces=candidates.map(([name,ids])=>{
  const paths=ids.map(id=>{const p=index.get(Math.abs(id))?.geometry?.paths;return p?.length===1?(id<0?[...p[0]].reverse():p[0]):null;});
  if(paths.some(p=>!p))return {name,ids,state:"missing-or-multipart-source-segment",navigationReady:false};
  const gaps=paths.map((p,i)=>gapMeters(p.at(-1),paths[(i+1)%paths.length][0]));
  return {name,ids,startCoordinateLonLat:paths[0][0],endCoordinateLonLat:paths.at(-1).at(-1),miles:+paths.reduce((sum,p)=>sum+lineMiles(p),0).toFixed(6),maxGapMeters:+Math.max(...gaps).toFixed(3),startDistanceToMappedBartlettMeters:+gapMeters(paths[0][0],[-85.4941096,44.7508115]).toFixed(1),gaps:gaps.map((m,i)=>({from:ids[i],to:ids[(i+1)%ids.length],meters:+m.toFixed(3)})).filter(g=>g.meters>0),state:Math.max(...gaps)>10?"fails-proposed-continuity":"candidate-only-map-identity-unverified",navigationReady:false};
 });
 const mappedLot=[-85.4941096,44.7508115];
 const meadows=[7943,7942,7887].map(id=>{const path=index.get(id)?.geometry?.paths?.[0];return path?{id,startLonLat:path[0],endLonLat:path.at(-1),miles:+lineMiles(path).toFixed(6),gapToMappedLotMeters:+gapMeters(mappedLot,path[0]).toFixed(1)}:{id,state:'missing'};});
 return {sharedIds:shared,identicalGeometryIds:identical,traces,meadows:{mappedLot,segments:meadows,publishedMiles:1.8,drivewayVerified:false,markedStartVerified:false,parkingConnectorVerified:false,managerCurrentAccessVerified:false,navigationReady:false},navigationReady:false};
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const report=await Promise.all(layers.map(probe));
 let reconciliation={state:"required-source-unavailable",navigationReady:false};
 if([5,3].every(layer=>report.some(x=>x.layer===layer&&x.state==="unreconciled-segments"))){
  const [ski,bike]=await Promise.all([5,3].map(async layer=>JSON.parse(await fs.readFile(out+"/vasa-gis-layer-"+layer+".json","utf8"))));
  reconciliation=reconcile(ski,bike);
 }
 await fs.writeFile(out+"/vasa-gis-research.json",JSON.stringify(report,null,2));
 await fs.writeFile(out+"/vasa-gis-reconciliation.json",JSON.stringify(reconciliation,null,2));
 console.log(JSON.stringify(report));console.log("VASA_RECONCILIATION "+JSON.stringify(reconciliation));
})().catch(e=>{console.error(e.message);process.exitCode=1});
