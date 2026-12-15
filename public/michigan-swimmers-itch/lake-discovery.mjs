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
export function lakeSearchUrl(value,offset=0){
 if(!Number.isSafeInteger(offset)||offset<0||offset>25000||offset%25!==0)throw Error("Invalid search page");
 const q=String(value??"").trim();
 const coords=q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
 const p={outFields:fields,returnGeometry:"false",resultRecordCount:"25",resultOffset:String(offset),orderByFields:"LAKE_NAME ASC,OBJECTID ASC",f:"json"};
 if(coords){
  const lat=Number(coords[1]),lon=Number(coords[2]);
  if(!inMI(lat,lon))throw Error("Enter coordinates in Michigan (latitude, longitude).");
  Object.assign(p,{where:"1=1",geometry:lon+","+lat,geometryType:"esriGeometryPoint",inSR:"4326",spatialRel:"esriSpatialRelIntersects"});
 }else{
  const parts=q.split(",").map(s=>s.trim()),name=parts[0],county=parts[1]?.replace(/\s+county$/i,"");
  if(parts.length>2||! /^[\p{L}\p{N} .'’\-]{2,70}$/u.test(name)||parts.length===2&&! /^[\p{L} .'’\-]{2,15}$/u.test(county??""))throw Error("Enter a lake name, optional county after a comma, or latitude, longitude.");
  const sql=s=>s.toUpperCase().replace(/'/g,"''"),s=sql(name);
  p.where="(UPPER(LAKE_NAME) LIKE '%"+s+"%' OR UPPER(NAME) LIKE '%"+s+"%')"+(county?" AND UPPER(COUNTY) = '"+sql(county)+"'":"");
 }
 return LAKE_LAYER+"/query?"+new URLSearchParams(p);
}
export async function searchLakes(value,getJson,offset=0){
 const p=await getJson(lakeSearchUrl(value,offset));
 if(p?.error||!Array.isArray(p?.features)||p.features.length>25)throw Error("Lake search source unavailable");
 const matches=p.features.map(f=>row(f.attributes)),ids=new Set(matches.map(m=>m.id));
 if(ids.size!==matches.length)throw Error("Ambiguous source records");
 return {matches,more:offset<25000&&(p.exceededTransferLimit===true||matches.length===25),offset};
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
  const y=minY+(maxY-minY)*fraction;let holes=0;
  // Pair crossings per ring and sweep the sorted intervals once.
  const events=[];
  for(const [i,r] of rings.entries()){const xs=intersections(r,y);if(xs.length%2)throw Error("Invalid shoreline intersections");for(let j=0;j<xs.length;j++)events.push({x:xs[j],outer:i===0,delta:j%2?-1:1});}
  events.sort((a,b)=>a.x-b.x);let outer=0;
  for(let i=0;i<events.length-1;i++){const e=events[i];if(e.outer)outer+=e.delta;else holes+=e.delta;const width=events[i+1].x-e.x;
   if(outer===1&&holes===0&&width>0&&(!best||width>best.width))best={lat:y,lon:e.x+width/2,width};
  }
 }
 if(!best||!inRing(ring,best.lon,best.lat)||rings.slice(1).some(r=>inRing(r,best.lon,best.lat)))throw Error("No verified interior water reference");
 return {lat:best.lat,lon:best.lon};
}
// Conservative topology check: reject crossing, overlapping or touching nonadjacent
// edges, holes outside the water outline, and excessive sweep complexity.
// No new geometry dependency; fail closed rather than repair an authoritative shape.
export function validateTopology(rings){
 const edges=[];
 for(const [ring,r] of rings.entries()){
  const n=r.length-1;
  for(let i=0;i<n;i++){
   const a=r[i],b=r[i+1];
   if(a[0]===b[0]&&a[1]===b[1])throw Error("Duplicate shoreline vertex");
   edges.push({ring,i,n,a,b,minX:Math.min(a[0],b[0]),maxX:Math.max(a[0],b[0]),minY:Math.min(a[1],b[1]),maxY:Math.max(a[1],b[1])});
  }
 }
 const orient=(a,b,c)=>{const p=(b[0]-a[0])*(c[1]-a[1]),q=(b[1]-a[1])*(c[0]-a[0]),v=p-q;return Math.abs(v)<=1e-12*(Math.abs(p)+Math.abs(q))?0:Math.sign(v);};
 const on=(a,b,c)=>c[0]>=Math.min(a[0],b[0])&&c[0]<=Math.max(a[0],b[0])&&c[1]>=Math.min(a[1],b[1])&&c[1]<=Math.max(a[1],b[1]);
 const intersects=(a,b,c,d)=>{const u=orient(a,b,c),v=orient(a,b,d),w=orient(c,d,a),z=orient(c,d,b);return u*v<0&&w*z<0||u===0&&on(a,b,c)||v===0&&on(a,b,d)||w===0&&on(c,d,a)||z===0&&on(c,d,b);};
 let active=[],work=0;
 for(const e of edges.sort((a,b)=>a.minX-b.minX)){
  const next=[];
  for(const f of active){
   if(++work>2000000)throw Error("Shoreline topology exceeds comparison budget");
   if(f.maxX<e.minX)continue;
   next.push(f);
   if(e.minY>f.maxY||f.minY>e.maxY)continue;
   const adjacent=e.ring===f.ring&&(Math.abs(e.i-f.i)===1||Math.abs(e.i-f.i)===e.n-1);
   if(adjacent){
    const first=(e.i+1)%e.n===f.i?e:f,second=first===e?f:e;
    if(orient(first.a,first.b,second.b)===0&&((first.a[0]-first.b[0])*(second.b[0]-first.b[0])+(first.a[1]-first.b[1])*(second.b[1]-first.b[1]))>0)throw Error("Overlapping adjacent shoreline edges");
   }else if(intersects(e.a,e.b,f.a,f.b))throw Error("Crossing or touching shoreline boundaries");
  }
  next.push(e);active=next;
 }
 for(let i=1;i<rings.length;i++){
  const [x,y]=rings[i][0];
  if(!inRing(rings[0],x,y))throw Error("Island boundary outside lake");
  for(let j=1;j<rings.length;j++)if(i!==j&&inRing(rings[j],x,y))throw Error("Nested island boundary");
 }
}
export function resolveLake(item,payload){
 if(payload?.type!=="FeatureCollection"||payload.features?.length!==1||payload.exceededTransferLimit===true)throw Error("Lake geometry not uniquely resolved");
 const f=payload.features[0],actual=row(f.properties);
 if(actual.id!==item.id||norm(actual.primary)!==norm(item.primary)||norm(actual.alternate)!==norm(item.alternate)||norm(actual.county)!==norm(item.county)||Math.abs(actual.acres-item.acres)>Math.max(.01,item.acres*.001))throw Error("Lake record changed; search again");
 const rings=f.geometry?.coordinates;
 if(f.geometry?.type!=="Polygon"||!Array.isArray(rings)||!rings.length||rings.length>100||rings.reduce((n,r)=>n+(Array.isArray(r)?r.length:50001),0)>50000)throw Error("Unsupported lake geometry");
 for(const r of rings){if(!Array.isArray(r)||r.length<4||!r.every(p=>Array.isArray(p)&&inMI(p[1],p[0]))||r[0][0]!==r.at(-1)[0]||r[0][1]!==r.at(-1)[1])throw Error("Invalid lake boundary");}
 validateTopology(rings);
 const {lat,lon}=interiorPoint(rings),ring=rings[0];
 const lake={state:"MI",name:actual.name,county:actual.county?actual.county+" County":"Michigan",lat,lon,sourceId:actual.id,scope:"Michigan Lake Polygons layer 23 · outer shoreline only; islands are not compared.",access:"Public swimming access has not been verified for this lake.",accessUrl:"https://mienviro.michigan.gov/nsite/beach/map/results",local:"https://www.cdc.gov/swimmers-itch/about/"};
 const segmentCount=shoreSegments(ring,lat,lon).length;
 return {lake,ring,polygon:f.geometry,sourceId:actual.id,acres:actual.acres,segmentCount,sourceLayer:23};
}
export async function acquireDiscoveredLake(item,getJson){return resolveLake(item,await getJson(lakeGeometryUrl(item)));}

// Source-qualified references include identity metadata to detect reassigned IDs.
export function lakeReference(item){return new URLSearchParams({lake:"mi23:"+item.id,name:item.name,county:item.county}).toString();}
export function parseLakeReference(value){const p=new URLSearchParams(value),m=/^mi23:([1-9]\d{0,14})$/.exec(p.get("lake")??"");if(!m||!p.get("name")||p.get("name").length>70||!p.has("county")||p.get("county").length>70)return null;return {id:Number(m[1]),name:p.get("name"),county:p.get("county")};}
export async function lookupLakeReference(ref,getJson){if(!ref||!oid(ref.id))throw Error("Invalid lake reference");const u=LAKE_LAYER+"/query?"+new URLSearchParams({objectIds:String(ref.id),outFields:fields,returnGeometry:"false",f:"json"});const p=await getJson(u);if(p?.error||p?.exceededTransferLimit===true||p?.features?.length!==1)throw Error("Saved lake no longer available");const item=row(p.features[0].attributes);if(item.id!==ref.id||norm(item.name)!==norm(ref.name)||norm(item.county)!==norm(ref.county))throw Error("Lake identity changed; search again");return item;}
