'use strict';
// Optional NOAA Great Lakes satellite-water context for curated ShoreFeel beaches.
// The nearest valid GLSEA pixel is NOT water temperature in the swimming area.
// Never make the official air forecast depend on this slower optional source.
const {parseGLSEAGridCsv}=require('./engine.js');
const DATASET='GLSEA_ACSPO_GCS';
const SOURCE_URL='https://apps.glerl.noaa.gov/erddap/griddap/GLSEA_ACSPO_GCS.graph';
const ROOT='https://apps.glerl.noaa.gov/erddap/griddap/GLSEA_ACSPO_GCS.csv?';
// This 36-hour cutoff measures the age of the daily GLSEA analysis reference date.
// It does not bound the underlying pixel's acquisition age: NOAA's documented
// ACSPO input window is +/-10 days, with a +/-2-day fallback and spatial/temporal filling.
const MAX_ANALYSIS_AGE_HOURS=36;
// Deprecated import alias; this is analysis freshness, not satellite-observation age.
const MAX_AGE_HOURS=MAX_ANALYSIS_AGE_HOURS;
const MAX_DISTANCE_KM=4;
const min=-2,max=36;
const finite=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
function position(beach){
 const point=beach?.reference||beach;
 if(!finite(point?.lat,40,50)||!finite(point?.lon,-93,-75))return null;
 return {lat:point.lat,lon:point.lon};
}
function gridUrl(beach){
 const p=position(beach);
 if(!p)return null;
 const lo=(p.lat-.05).toFixed(3),hi=(p.lat+.05).toFixed(3);
 const west=(p.lon-.075).toFixed(3),east=(p.lon+.075).toFixed(3);
 // Four daily GLSEA analysis slices; these are not four satellite acquisition times.
 return ROOT+'sst[last-3:1:last][('+lo+'):('+hi+')][('+west+'):('+east+')]';
}
// Apply the regional evidence contract BEFORE nearest-pixel selection. The
// shared engine allows 72 hours for other products; selecting there first can
// let an ineligible closer pixel hide an eligible slightly farther one.
function eligibleCsv(raw,now){
 if(typeof raw!=='string'||raw.length>262144)return null;
 const lines=raw.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 const columns=line=>line.replaceAll('"','').split(',').map(v=>v.trim());
 if(lines.length<3||columns(lines[0]).join(',').toLowerCase()!=='time,latitude,longitude,sst'||
    columns(lines[1]).join(',')!=='UTC,degrees_north,degrees_east,degree_C')return null;
 const samples=new Map(),conflicts=new Set();
 for(const line of lines.slice(2)){
  const v=columns(line);
  if(v.length!==4||v.some(s=>!s))continue;
  // ERDDAP timestamps are UTC; reject local or normalized impossible dates.
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(v[0]))continue;
  const time=Date.parse(v[0]),lat=Number(v[1]),lon=Number(v[2]),temp=Number(v[3]);
  if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,19)!==v[0].slice(0,19)||
     !finite(lat,-90,90)||!finite(lon,-180,180)||!finite(temp,min,max))continue;
  const analysisAge=(now.getTime()-time)/3600000;
  if(analysisAge<0||analysisAge>MAX_ANALYSIS_AGE_HOURS)continue;
  const key=lat.toFixed(4)+','+lon.toFixed(4)+','+time;
  const previous=samples.get(key);
  if(previous&&(previous.temp!==temp||previous.lat!==lat||previous.lon!==lon))conflicts.add(key);
  else samples.set(key,{time,lat,lon,temp});
 }
 const rows=[...samples.entries()].filter(([key])=>!conflicts.has(key)).map(([,v])=>v)
   .sort((a,b)=>a.lat-b.lat||a.lon-b.lon||a.time-b.time);
 if(!rows.length)return null;
 return ['time,latitude,longitude,sst','UTC,degrees_north,degrees_east,degree_C',
   ...rows.map(v=>[new Date(v.time).toISOString(),v.lat,v.lon,v.temp].join(','))].join('\n');
}

const IDENTITY_URL='https://services.arcgis.com/uHAHKfH1Z5ye1Oe0/ArcGIS/rest/services/Great_Lakes_High_Resolution_Shorelines_1/FeatureServer/0/query';
const IDENTITY_SOURCE='Great Lakes High Resolution Shorelines, derived from NHD 1:24,000';
const IDENTITY_TTL=24*3600000,identityCache=new Map();
function normalizeLake(value){
 // Jurisdiction text is metadata, not a waterbody name.
 const s=String(value||'').toLowerCase()
  .replace(/\b(?:u\.?s\.?|united states|michigan|ontario)\s+jurisdiction\b/g,' ')
  .replace(/\bjurisdiction\b/g,' ')
  .replace(/[^a-z0-9]+/g,' ').trim();
 if(/\bsuperior\b/.test(s))return 'Lake Superior';
 if(/\bmichigan\b|green bay|grand traverse bay|little traverse bay|sturgeon bay/.test(s))return 'Lake Michigan';
 if(/\bhuron\b|saginaw bay|georgian bay|thunder bay|north channel/.test(s))return 'Lake Huron';
 if(/\berie\b|maumee bay|sandusky bay|presque isle bay/.test(s))return 'Lake Erie';
 if(/\bontario\b|bay of quinte|hamilton harbour|toronto harbour|presqu ile bay/.test(s))return 'Lake Ontario';
 return null;
}
async function verifyWaterPixel(water,expectedLake,now=new Date(),fetcher=fetch){
 const expected=normalizeLake(expectedLake),lat=water?.sampleLat,lon=water?.sampleLon;
 const analysis=Date.parse(water?.analysisAt||''),age=(now.getTime()-analysis)/3600000;
 if(!expected||water?.kind!=='satellite'||water.dataset!==DATASET||
  !finite(water.tempF,min*9/5+32,max*9/5+32)||!finite(water.distanceKm,0,MAX_DISTANCE_KM)||
  !finite(lat,40,50)||!finite(lon,-93,-75)||!Number.isFinite(analysis)||age<0||age>MAX_ANALYSIS_AGE_HOURS)return null;
 const key=expected+'|'+lat.toFixed(4)+'|'+lon.toFixed(4),cached=identityCache.get(key);
 if(cached&&cached.until>now.getTime())return {...water,waterbodyVerified:true,waterbody:expected,waterbodySource:IDENTITY_SOURCE,waterbodyCheckedAt:cached.checkedAt};
 const params=new URLSearchParams({where:'1=1',geometry:lon+','+lat,geometryType:'esriGeometryPoint',inSR:'4326',
  distance:'250',units:'esriSRUnit_Meter',spatialRel:'esriSpatialRelIntersects',outFields:'GNIS_Name',returnGeometry:'false',f:'json'});
 try{
  const response=await fetcher(IDENTITY_URL+'?'+params.toString(),{
   headers:{Accept:'application/json','User-Agent':'ChrisIzworski-ShoreFeel/2.1 (https://chrisizworski.com/great-lakes-beaches/)'},
   signal:AbortSignal.timeout(2000)
  });
  if(!response?.ok)return null;
  const body=await response.json();
  if(body?.error||!Array.isArray(body?.features)||body.features.length>30)return null;
  const rawNames=body.features.map(f=>f?.attributes?.GNIS_Name).filter(v=>typeof v==='string'&&v.trim());
  const names=rawNames.map(normalizeLake);
  if(!names.length||names.some(v=>v!==expected))return null;
  const checkedAt=now.toISOString();
  identityCache.set(key,{until:now.getTime()+IDENTITY_TTL,checkedAt});
  while(identityCache.size>512)identityCache.delete(identityCache.keys().next().value);
  return {...water,waterbodyVerified:true,waterbody:expected,waterbodySource:IDENTITY_SOURCE,waterbodyCheckedAt:checkedAt};
 }catch{return null;}
}
function clearIdentityCache(){identityCache.clear();}

function decode(raw,beach,now=new Date()){
 const p=position(beach);
 if(!p||!Number.isFinite(now?.getTime?.()))return null;
 // NOAA masks land. Do not use whole-lake means or an offshore buoy here.
 const eligible=eligibleCsv(raw,now);
 if(!eligible)return null;
 const measure=parseGLSEAGridCsv(eligible,[{key:'closest',...p,maxKm:MAX_DISTANCE_KM}],now).closest;
 if(!measure||!finite(measure.tempF,min*9/5+32,max*9/5+32)||
    !finite(measure.distanceKm,0,MAX_DISTANCE_KM))return null;
 const analysisAt=measure.analysisAt||measure.observedAt,t=Date.parse(analysisAt||''),analysisAge=(now.getTime()-t)/3600000;
 if(!Number.isFinite(t)||analysisAge<0||analysisAge>MAX_ANALYSIS_AGE_HOURS)return null;
 return {
   kind:'satellite',tempF:measure.tempF,analysisAt,observationAt:null,observationTimeAvailable:false,
   timeSemantics:'GLSEA daily analysis; underlying per-pixel acquisition time is not exposed',
   sampleLat:measure.sampleLat,sampleLon:measure.sampleLon,
   distanceKm:measure.distanceKm,analysisAgeHours:Math.round(analysisAge*10)/10,ageHours:Math.round(analysisAge*10)/10,
   dataset:DATASET,sourceUrl:SOURCE_URL,
   scope:'NOAA GLSEA daily analyzed offshore water pixel, not a direct per-pixel acquisition timestamp, swimming-area reading or on-sand thermometer'
 };
}
async function nearbyWater(beach,now=new Date(),fetcher=fetch){
 const url=gridUrl(beach);
 if(!url)return null;
 try{
  const response=await fetcher(url,{
   headers:{Accept:'text/csv', 'User-Agent':'ChrisIzworski-ShoreFeel/2.1 (https://chrisizworski.com/great-lakes-beaches/)'},
   signal:AbortSignal.timeout(3000)
  });
  if(!response?.ok)return null;
  const txt=await response.text();
  return decode(txt,beach,now);
 }catch{return null;}
}
module.exports={DATASET,SOURCE_URL,MAX_AGE_HOURS,MAX_ANALYSIS_AGE_HOURS,MAX_DISTANCE_KM,IDENTITY_SOURCE,normalizeLake,verifyWaterPixel,clearIdentityCache,position,gridUrl,decode,nearbyWater};
