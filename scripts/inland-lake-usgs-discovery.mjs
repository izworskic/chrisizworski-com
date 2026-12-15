// Research-only public USGS temperature discovery. No production activation.
const BASE="https://api.waterdata.usgs.gov/ogcapi/v1/collections/";
const HOUR=3600000;
function contains(ring,x,y){let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [a,b]=ring[i],[c,d]=ring[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;}return hit;}
export function discoveryUrls(ring){
 if(!Array.isArray(ring)||ring.length<4||ring.length>50000||!ring.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90))throw Error("Invalid lake geometry");
 const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),bbox=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
 if(bbox[2]-bbox[0]>2||bbox[3]-bbox[1]>2)throw Error("Discovery extent exceeds inland-lake budget");
 const q={bbox:bbox.join(","),limit:"1000",f:"json"};
 return {locations:BASE+"monitoring-locations/items?"+new URLSearchParams({...q,site_type_code:"LK"}),observations:BASE+"latest-continuous/items?"+new URLSearchParams({...q,parameter_code:"00010"})};
}
function complete(x){return x?.type==="FeatureCollection"&&Array.isArray(x.features)&&Array.isArray(x.links)&&!x.links.some(l=>l.rel==="next")&&x.features.length<1000&&(!Number.isFinite(x.numberMatched)||x.numberMatched===x.features.length);}
export function selectCandidates(locations,observations,ring,now=Date.now()){
 if(!complete(locations)||!complete(observations))return {status:"incomplete-source",candidates:[]};
 const sites=new Map();
 for(const f of locations.features){
  const p=f?.properties??{},c=f?.geometry?.coordinates,id=f?.id??p.id;
  if(f?.geometry?.type!=="Point"||!Array.isArray(c)||!Number.isFinite(c[0])||!Number.isFinite(c[1])||!contains(ring,c[0],c[1])||p.site_type_code!=="LK"||p.agency_code!=="USGS"||typeof id!=="string"||!/^USGS-\d{8,15}$/.test(id))continue;
  sites.set(id,{id,name:p.monitoring_location_name??id,coordinates:c.slice(0,2)});
 }
 const candidates=[];
 for(const f of observations.features){
  const p=f?.properties??{},site=sites.get(p.monitoring_location_id),t=Date.parse(p.time),value=p.value;
  if(!site||p.parameter_code!=="00010"||typeof value!=="string"||!value.trim()||!Number.isFinite(Number(value))||!Number.isFinite(t)||t>now||now-t>24*HOUR||!["Approved","Provisional"].includes(p.approval_status)||p.qualifier)continue;
  const c=Number(value);
  if(!/^(deg c|°c|degrees? celsius)$/i.test(p.unit_of_measure??"")||c<0||c>40)continue;
  candidates.push({...site,time:new Date(t).toISOString(),f:c*1.8+32,approval:p.approval_status,series:p.time_series_id??null,depth:"not verified"});
 }
 return {status:candidates.length?"candidate-observations":"no-qualifying-observation",lakeSites:sites.size,candidates:candidates.sort((a,b)=>b.time.localeCompare(a.time))};
}
