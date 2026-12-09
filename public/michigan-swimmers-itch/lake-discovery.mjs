/* Michigan GIS Lake Polygons (layer 23). Discovery and geometry are separate, bounded reads. */
import {shoreSegments} from "./shore-engine.mjs";
export const LAKE_LAYER="https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/23";
const fields="OBJECTID,NAME,LAKE_NAME,COUNTY,ACRES_GIS";
const clean=v=>typeof v==="string"?v.trim().slice(0,70):"";
const norm=v=>clean(v).toLowerCase();
const inMI=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=41.6&&lat<=48.4&&lon>=-90.6&&lon<=-82.1;
const oid=v=>Number.isSafeInteger(v)&&v>0;
const row=p=>{
 const id=p?.OBJECTID,primary=clean(p?.LAKE_NAME),alternate=clean(p?.NAME),county=clean(p?.COUNTY),acres=p?.ACRES_GIS;
 if(!oid(id)||!Number.isFinite(acres)||acres<=0)throw Error("Unrecognized lake record");
 return {id,name:primary||alternate||"Unnamed lake",alternate,primary,county,acres};
};
export function lakeSearchUrl(value){
 const q=String(value??"").trim();
 const coords=q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
 const p={outFields:fields,returnGeometry:"false",resultRecordCount:"25",orderByFields:"LAKE_NAME ASC,OBJECTID ASC",f:"json"};
 if(coords){
  const lat=Number(coords[1]),lon=Number(coords[2]);
  if(!inMI(lat,lon))throw Error("Enter coordinates in Michigan (latitude, longitude).");
  Object.assign(p,{where:"1=1",geometry:lon+","+lat,geometryType:"esriGeometryPoint",inSR:"4326",spatialRel:"esriSpatialRelIntersects"});
 }else{
  if(!/^[\p{L}\p{N} .'’\-]{2,70}$/u.test(q))throw Error("Enter a lake name (2–70 characters) or latitude, longitude.");
  const s=q.toUpperCase().replace(/'/g,"''");
  p.where="(UPPER(LAKE_NAME) LIKE '%"+s+"%' OR UPPER(NAME) LIKE '%"+s+"%')";
 }
 return LAKE_LAYER+"/query?"+new URLSearchParams(p);
}
export async function searchLakes(value,getJson){
 const p=await getJson(lakeSearchUrl(value));
 if(p?.error||!Array.isArray(p?.features)||p.features.length>25)throw Error("Lake search source unavailable");
 const matches=p.features.map(f=>row(f.attributes)),ids=new Set(matches.map(m=>m.id));
 if(ids.size!==matches.length)throw Error("Ambiguous source records");
 return {matches,more:p.exceededTransferLimit===true||matches.length===25};
}
export function lakeGeometryUrl(item){
 if(!oid(item?.id))throw Error("Invalid lake identity");
 return LAKE_LAYER+"/query?"+new URLSearchParams({objectIds:String(item.id),outFields:fields,returnGeometry:"true",outSR:"4326",f:"geojson"});
}
function intersections(r,y){
 const xs=[];
 for(let i=1;i<r.length;i++){const [a,b]=r[i-1],[c,d]=r[i];if((b>y)!==(d>y))xs.push(a+(y-b)*(c-a)/(d-b));}
 return xs.sort((a,b)=>a-b);
}
function inRing(r,x,y){const xs=intersections(r,y);return xs.filter(v=>v>x).length%2===1;}
function interiorPoint(rings){
 const ring=rings[0];let minY=Infinity,maxY=-Infinity,minX=Infinity,maxX=-Infinity;
 for(const [x,y] of ring){minY=Math.min(minY,y);maxY=Math.max(maxY,y);minX=Math.min(minX,x);maxX=Math.max(maxX,x);}
 if(maxY-minY>.9||maxX-minX>.9)throw Error("Lake extent exceeds the inland comparison model");
 let best=null;
 for(const fraction of [.5,.25,.75,.125,.375,.625,.875]){
  const y=minY+(maxY-minY)*fraction,xs=rings.flatMap(r=>intersections(r,y)).sort((a,b)=>a-b);
  for(let i=1;i<xs.length;i++){const x=(xs[i-1]+xs[i])/2,width=xs[i]-xs[i-1];
   if(width>0&&(!best||width>best.width)&&inRing(ring,x,y)&&!rings.slice(1).some(r=>inRing(r,x,y)))best={lat:y,lon:x,width};
  }
 }
 if(!best)throw Error("No verified interior water reference");
 return {lat:best.lat,lon:best.lon};
}
export function resolveLake(item,payload){
 if(payload?.type!=="FeatureCollection"||payload.features?.length!==1||payload.exceededTransferLimit===true)throw Error("Lake geometry not uniquely resolved");
 const f=payload.features[0],actual=row(f.properties);
 if(actual.id!==item.id||norm(actual.primary)!==norm(item.primary)||norm(actual.alternate)!==norm(item.alternate)||norm(actual.county)!==norm(item.county)||Math.abs(actual.acres-item.acres)>Math.max(.01,item.acres*.001))throw Error("Lake record changed; search again");
 const rings=f.geometry?.coordinates;
 if(f.geometry?.type!=="Polygon"||!Array.isArray(rings)||!rings.length||rings.length>100||rings.reduce((n,r)=>n+(Array.isArray(r)?r.length:50001),0)>50000)throw Error("Unsupported lake geometry");
 for(const r of rings){if(!Array.isArray(r)||r.length<4||!r.every(p=>Array.isArray(p)&&inMI(p[1],p[0]))||r[0][0]!==r.at(-1)[0]||r[0][1]!==r.at(-1)[1])throw Error("Invalid lake boundary");}
 const {lat,lon}=interiorPoint(rings),ring=rings[0];
 const lake={state:"MI",name:actual.name,county:actual.county?actual.county+" County":"Michigan",lat,lon,sourceId:actual.id,scope:"Michigan Lake Polygons layer 23 · outer shoreline only; islands are not compared.",access:"Public swimming access has not been verified for this lake.",accessUrl:"https://mienviro.michigan.gov/nsite/beach/map/results",local:"https://www.cdc.gov/swimmers-itch/about/"};
 const segmentCount=shoreSegments(ring,lat,lon).length;
 return {lake,ring,polygon:f.geometry,sourceId:actual.id,acres:actual.acres,segmentCount,sourceLayer:23};
}
export async function acquireDiscoveredLake(item,getJson){return resolveLake(item,await getJson(lakeGeometryUrl(item)));}
