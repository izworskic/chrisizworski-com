import {HOUR,distanceMiles,hourlyWind,polygonFromResponse,shoreSegments} from "./shore-engine.mjs";
const GIS="https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/17/query";
const NWS="https://api.weather.gov";
export function geometryUrl(lake){
 return GIS+"?"+new URLSearchParams({where:"1=1",geometry:lake.lon+","+lake.lat,geometryType:"esriGeometryPoint",inSR:"4326",outSR:"4326",spatialRel:"esriSpatialRelIntersects",outFields:"OBJECTID,NAME,ACRES",returnGeometry:"true",f:"geojson"});
}
export function geometrySummary(data){
 return Array.isArray(data?.features)?data.features.slice(0,10).map(f=>({id:f?.properties?.OBJECTID??null,name:f?.properties?.NAME??null,acres:f?.properties?.ACRES??null,geometryType:f?.geometry?.type??null,parts:f?.geometry?.coordinates?.length??null})):[];
}
export async function acquireGeometry(lake,getJson){
 const data=await getJson(geometryUrl(lake));
 try{
  const result=polygonFromResponse(data,lake);
  return {...result,segmentCount:shoreSegments(result.ring,lake.lat,lake.lon).length};
 }catch(e){const error=new Error(e.message);error.diagnostic=geometrySummary(data);throw error;}
}
function nwsUrl(raw){
 const u=new URL(raw);if(u.protocol!=="https:"||u.hostname!=="api.weather.gov"||u.port||u.username||u.password)throw Error("Unexpected weather source");return u.toString();
}
export function stationChoices(features,lake){
 const sites=new Map();
 for(const f of features??[]){
  const p=f?.properties??{},c=f?.geometry?.coordinates,id=p.stationIdentifier;
  if(!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1])||typeof id!=="string"||! /^[A-Z0-9]{3,12}$/.test(id))continue;
  const miles=distanceMiles(lake.lat,lake.lon,c[1],c[0]);
  if(miles<=25)sites.set(id,{id,name:String(p.name??id),miles});
 }
 return [...sites.values()].sort((a,b)=>a.miles-b.miles).slice(0,3);
}
export async function acquireWind(lake,getJson,now=Date.now()){
 const features=[],diagnostics=[];
 try{
  const p=await getJson(NWS+"/points/"+lake.lat+","+lake.lon);
  const s=await getJson(nwsUrl(p.properties.observationStations));features.push(...(s.features??[]));
 }catch(e){diagnostics.push({source:"point station list",error:e.message});}
 // An optional catalog station is only a discovery hint, never a distance override.
 const hints=(lake.windStationHints??[]).filter(id=>typeof id==="string"&&/^[A-Z0-9]{3,12}$/.test(id)).slice(0,3);
 const hintResults=await Promise.allSettled(hints.map(id=>getJson(NWS+"/stations/"+id)));
 for(const [i,r] of hintResults.entries()){if(r.status==="fulfilled"&&r.value?.properties?.stationIdentifier===hints[i])features.push(r.value);else diagnostics.push({source:hints[i],error:r.status==="rejected"?r.reason.message:"Station identity mismatch"});}
 let choices=stationChoices(features,lake);
 // Search the official state station catalog if point discovery has no nearby candidate.
 if(!choices.length&&/^[A-Z]{2}$/.test(lake.state??"")){
  try{const state=await getJson(NWS+"/stations?"+new URLSearchParams({state:lake.state,limit:"500"}));features.push(...(state.features??[]));choices=stationChoices(features,lake);}
  catch(e){diagnostics.push({source:"state station list",error:e.message});}
 }
 const params=new URLSearchParams({start:new Date(now-24*HOUR).toISOString(),end:new Date(now).toISOString(),limit:"500"});
 let partial=null;
 for(const station of choices){
  try{
   const response=await getJson(NWS+"/stations/"+station.id+"/observations?"+params);
   const wind={...hourlyWind(response.features,now),station,now};
   diagnostics.push({id:station.id,miles:station.miles,status:wind.status,valid:wind.valid,latest:wind.latest,maxGap:wind.maxGap});
   if(wind.status==="available")return {...wind,diagnostics};
   if(!partial||wind.valid>partial.valid)partial=wind;
  }catch(e){diagnostics.push({id:station.id,error:e.message});}
 }
 if(partial)return {...partial,diagnostics};
 return {...hourlyWind([],now),station:null,now,diagnostics,reason:choices.length?"Station observations unavailable":"No station within 25 miles"};
}
