import { LAKES, polygonFromResponse, shoreSegments, hourlyWind, distanceMiles, HOUR } from "../public/michigan-swimmers-itch/shore-engine.mjs";
import { SITES, temperatureUrl, csvRows, sampleTemperature, lakeNotices } from "../public/michigan-swimmers-itch/source-adapters.mjs";
import beaches from "../api/beaches.js";
import {acquireGeometry,acquireWind} from "../public/michigan-swimmers-itch/lake-io.mjs";
import { discoveryUrls, selectCandidates } from "./inland-lake-usgs-discovery.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import {searchLakes,acquireDiscoveredLake} from "../public/michigan-swimmers-itch/lake-discovery.mjs";
const now=Date.now(),ua="ChrisIzworskiSourceEvidence/1.0 (+https://chrisizworski.com/michigan-swimmers-itch/)";
async function request(url,accept="application/json"){
 const r=await fetch(url,{headers:{"User-Agent":ua,Accept:accept},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("HTTP "+r.status+" from "+new URL(url).hostname);
 return r;
}
async function record(fn){try{return {ok:true,...await fn()};}catch(e){return {ok:false,error:String(e.message??e),...(e.diagnostic?{diagnostic:e.diagnostic}:{})};}}
const getJson=async url=>(await request(url)).json();
async function hydroMetadata(){
 const base="https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer";
 const [service,hydrography,lakes,hydrographyInfo,lakesInfo]=await Promise.all([
  getJson(base+"?f=pjson"),getJson(base+"/17?f=pjson"),getJson(base+"/23?f=pjson"),
  getJson(base+"/17/iteminfo?f=pjson"),getJson(base+"/23/iteminfo?f=pjson")
 ]);
 const catalogTerms=await Promise.all([
  [17,"e6f0b7dfb22d4ed49a05969970441f4f"],[23,"b76cee39fbef41f19f2a7a49bdbbc361"]
 ].map(async ([layer,id])=>{
  const url="https://www.arcgis.com/sharing/rest/content/items/"+id;
  const item=await getJson(url+"?f=json");
  if(item.owner!=="MichiganDNR"||item.url!==base+"/"+layer||!item.licenseInfo?.includes("no restrictions on the use, reproduction, or distribution of this dataset"))throw Error("Dataset identity or use terms require review for layer "+layer);
  return {layer,url,owner:item.owner,service:item.url,modified:item.modified};
 }));
 return {
  service:service.mapName??service.name??"Hydro",
  serviceCopyright:service.copyrightText??null,
  layers:[
   {id:17,name:hydrography.name,geometryType:hydrography.geometryType,copyrightText:hydrography.copyrightText??null,licenseInfo:hydrographyInfo.licenseInfo||null,accessInformation:hydrographyInfo.accessInformation||null},
   {id:23,name:lakes.name,geometryType:lakes.geometryType,copyrightText:lakes.copyrightText??null,licenseInfo:lakesInfo.licenseInfo||null,accessInformation:lakesInfo.accessInformation||null}
  ],
  catalogTerms,
  rightsStatus:"DOCUMENTED_IN_DNR_CATALOG",
  limitation:"Dataset terms apply to these polygons. See each catalog entry for the complete terms and exclusions."
 };
}
async function geo(lake){const result=await acquireGeometry(lake,getJson);return {result,segments:result.segmentCount};}
async function wind(lake){const w=await acquireWind(lake,getJson,now);return {status:w.status,attempts:w.diagnostics,qualified:w.status==="available",reason:w.reason??null};}
async function temp(key){
 const s=SITES[key];if(!s)return {sample:{status:"not-configured"}};const r=await request(temperatureUrl(s,now),"text/csv");const body=await r.text(),rows=csvRows(body),sample=sampleTemperature(rows,s,now);return {site:s.id,rowCount:rows.length,sample};
}
async function advisory(){
 let status=200,body;await beaches({method:"GET",query:{view:"advisories"}},{setHeader(){},status(s){status=s;return this;},json(b){body=b;return b;}});
 if(status!==200)throw Error("BeachGuard narrow view returned "+status);return {body};
}
async function usgs(ring){
 const urls=discoveryUrls(ring);
 const [locations,observations]=await Promise.all(Object.values(urls).map(async u=>(await request(u)).json()));
 return selectCandidates(locations,observations,ring,now);
}
const [alert,hydroSourceMetadata]=await Promise.all([record(advisory),record(hydroMetadata)]),results={},polygons={};
for(const [key,lake] of Object.entries(LAKES)){
 const [g,w,t]=await Promise.all([record(()=>geo(lake)),record(()=>wind(lake)),record(()=>temp(key))]);
 if(g.ok)polygons[key]={name:lake.name,sourceId:g.result.sourceId,geometry:g.result.polygon};
 const continuous=g.ok?await record(()=>usgs(g.result.ring)):{ok:false,error:"Geometry unavailable"};
 const n=g.ok&&alert.ok?lakeNotices(alert.body,g.result.ring,Date.now()):{status:"unavailable",notices:[]};
 results[key]={geometry:g.ok?{ok:true,sourceId:g.result.sourceId,acres:g.result.acres,vertices:g.result.ring.length,segments:g.segments}:g,wind:w,temperature:t,usgsDiscovery:continuous,advisory:{status:n.status,count:n.notices.length}};
}
const report={checked_at:new Date().toISOString(),advisory:alert.ok?{ok:true,noticeCount:alert.body.active_alerts.length}:alert,hydroSourceMetadata,lakes:results};
await mkdir("build/swimmers-itch-evidence",{recursive:true});await writeFile("build/swimmers-itch-evidence/sources.json",JSON.stringify(report,null,2)+"\n");await writeFile("build/swimmers-itch-evidence/source-metadata.json",JSON.stringify({checked_at:report.checked_at,hydroSourceMetadata},null,2)+"\n");await writeFile("build/swimmers-itch-evidence/polygons.json",JSON.stringify(polygons)+"\n");console.log(JSON.stringify(report,null,2));
const discovery={};
const discoveryTargets=[
 {name:"Higgins Lake",county:"Roscommon",bounds:[9000,12000]},
 {name:"Houghton Lake",county:"Roscommon",bounds:[18000,23000]},
 {name:"Long Lake",county:"Benzie",bounds:[300,350]}
];
for(const target of discoveryTargets){
 const {name,county,bounds}=target;
 discovery[name]=await record(async()=>{
  const found=await searchLakes(name+", "+county,getJson);
  const items=found.matches.filter(x=>(x.primary.toLowerCase()===name.toLowerCase()||x.alternate.toLowerCase()===name.toLowerCase())&&x.county.toLowerCase()===county.toLowerCase()&&x.acres>=bounds[0]&&x.acres<=bounds[1]);
  if(items.length!==1||found.more)throw Object.assign(Error("Expected unique "+county+" lake with authoritative acreage envelope"),{diagnostic:{matches:found.matches,more:found.more}});
  const item=items[0],geometry=await acquireDiscoveredLake(item,getJson),windResult=await wind(geometry.lake);
  const point=await searchLakes(geometry.lake.lat+","+geometry.lake.lon,getJson);
  if(!point.matches.some(x=>x.id===item.id))throw Error("Coordinate lookup did not recover "+name+" by exact source ID");
  return {item,geometry,wind:windResult,pointVerified:true,pointMatchCount:point.matches.length};
 });
}
const unsupportedGeometry=await record(async()=>{
 const found=await searchLakes("Long Lake, Alpena",getJson),items=found.matches.filter(x=>x.id===23453&&x.name==="Long Lake"&&x.county==="Alpena");
 if(items.length!==1||found.more)throw Error("Expected the known Alpena Long Lake source feature for the fail-closed geometry check");
 let reason="";try{await acquireDiscoveredLake(items[0],getJson);}catch(e){reason=String(e.message??e);}
 if(!/Crossing or touching shoreline boundaries/.test(reason))throw Error("Expected self-touching Alpena polygon to fail closed; observed: "+(reason||"geometry unexpectedly accepted"));
 return {item:items[0],rejected:true,reason};
});
const duplicate=await record(()=>searchLakes("Long Lake",getJson));
const duplicatePage=duplicate.ok&&duplicate.more?await record(()=>searchLakes("Long Lake",getJson,25)):{ok:false,error:"First page did not demonstrate pagination"};
await writeFile("build/swimmers-itch-evidence/discovery.json",JSON.stringify({discovery,unsupportedGeometry,duplicate,duplicatePage})+"\n");
console.log(JSON.stringify({discovery:Object.fromEntries(Object.entries(discovery).map(([name,d])=>[name,d.ok?{ok:true,item:d.item,segments:d.geometry.segmentCount,wind:d.wind,pointVerified:d.pointVerified}:d])),unsupportedGeometry,duplicate:duplicate.ok?{ok:true,count:duplicate.matches.length,more:duplicate.more}:duplicate,duplicatePage:duplicatePage.ok?{ok:true,count:duplicatePage.matches.length,more:duplicatePage.more,overlap:duplicatePage.matches.filter(x=>duplicate.matches.some(y=>y.id===x.id)).length}:duplicatePage},null,2));
if(!alert.ok||!hydroSourceMetadata.ok||Object.values(results).some(x=>!x.geometry.ok||!x.wind.ok)||!Object.values(results).some(x=>x.wind.qualified)||Object.values(discovery).some(x=>!x.ok)||!Object.values(discovery).some(x=>x.wind?.qualified)||!unsupportedGeometry.ok||!unsupportedGeometry.rejected||!duplicate.ok||duplicate.matches.length<2||!duplicatePage.ok||!duplicatePage.matches.length||duplicatePage.matches.some(x=>duplicate.matches.some(y=>y.id===x.id)))process.exitCode=1;
