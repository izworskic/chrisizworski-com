import { LAKES, polygonFromResponse, shoreSegments, hourlyWind, distanceMiles, HOUR } from "../public/michigan-swimmers-itch/shore-engine.mjs";
import { SITES, temperatureUrl, csvRows, sampleTemperature, lakeNotices } from "../public/michigan-swimmers-itch/source-adapters.mjs";
import beaches from "../api/beaches.js";
import { discoveryUrls, selectCandidates } from "./inland-lake-usgs-discovery.mjs";
import { mkdir, writeFile } from "node:fs/promises";
const now=Date.now(),ua="ChrisIzworskiSourceEvidence/1.0 (+https://chrisizworski.com/michigan-swimmers-itch/)";
async function request(url,accept="application/json"){
 const r=await fetch(url,{headers:{"User-Agent":ua,Accept:accept},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("HTTP "+r.status+" from "+new URL(url).hostname);
 return r;
}
async function record(fn){try{return {ok:true,...await fn()};}catch(e){return {ok:false,error:String(e.message??e)};}}
async function geo(lake){
 const q=new URLSearchParams({where:"1=1",geometry:lake.lon+","+lake.lat,geometryType:"esriGeometryPoint",inSR:"4326",outSR:"4326",spatialRel:"esriSpatialRelIntersects",outFields:"OBJECTID,NAME,ACRES",returnGeometry:"true",f:"geojson"});
 const result=polygonFromResponse(await (await request("https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/17/query?"+q)).json(),lake);
 return {result,segments:shoreSegments(result.ring,lake.lat,lake.lon).length};
}
async function wind(lake){
 const p=await (await request("https://api.weather.gov/points/"+lake.lat+","+lake.lon)).json();
 const u=new URL(p.properties.observationStations);if(u.protocol!=="https:"||u.hostname!=="api.weather.gov")throw Error("Unexpected NWS source");
 const s=await (await request(u)).json();
 const choices=(s.features??[]).filter(f=>Array.isArray(f.geometry?.coordinates)&&/^\w{3,12}$/.test(f.properties?.stationIdentifier??"")).map(f=>({id:f.properties.stationIdentifier,miles:distanceMiles(lake.lat,lake.lon,f.geometry.coordinates[1],f.geometry.coordinates[0])})).filter(x=>x.miles<=25).sort((a,b)=>a.miles-b.miles).slice(0,3);
 if(!choices.length)throw Error("No station within 25 miles");
 const q=new URLSearchParams({start:new Date(now-24*HOUR).toISOString(),end:new Date(now).toISOString(),limit:"500"});const attempts=[];
 for(const st of choices){
  try{const r=await (await request("https://api.weather.gov/stations/"+st.id+"/observations?"+q)).json();const w=hourlyWind(r.features,now);attempts.push({...st,status:w.status,valid:w.valid,latest:w.latest,maxGap:w.maxGap});if(w.status==="available")break;}catch(e){attempts.push({...st,status:"unavailable",error:e.message});}
 }
 return {attempts,qualified:attempts.some(x=>x.status==="available")};
}
async function temp(key){
 const s=SITES[key],r=await request(temperatureUrl(s,now),"text/csv");const body=await r.text(),rows=csvRows(body),sample=sampleTemperature(rows,s,now);return {site:s.id,rowCount:rows.length,sample};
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
const alert=await record(advisory),results={};
for(const [key,lake] of Object.entries(LAKES)){
 const [g,w,t]=await Promise.all([record(()=>geo(lake)),record(()=>wind(lake)),record(()=>temp(key))]);
 const continuous=g.ok?await record(()=>usgs(g.result.ring)):{ok:false,error:"Geometry unavailable"};
 const n=g.ok&&alert.ok?lakeNotices(alert.body,g.result.ring,Date.now()):{status:"unavailable",notices:[]};
 results[key]={geometry:g.ok?{ok:true,sourceId:g.result.sourceId,acres:g.result.acres,vertices:g.result.ring.length,segments:g.segments}:g,wind:w,temperature:t,usgsDiscovery:continuous,advisory:{status:n.status,count:n.notices.length}};
}
const report={checked_at:new Date().toISOString(),advisory:alert.ok?{ok:true,noticeCount:alert.body.active_alerts.length}:alert,lakes:results};
await mkdir("build/swimmers-itch-evidence",{recursive:true});await writeFile("build/swimmers-itch-evidence/sources.json",JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));
if(!alert.ok||Object.values(results).some(x=>!x.geometry.ok||!x.wind.ok||!x.temperature.ok||!x.wind.qualified))process.exitCode=1;
