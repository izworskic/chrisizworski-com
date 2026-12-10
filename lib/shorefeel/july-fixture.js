'use strict';
// Source-controlled July scenario for browser acceptance only.
// Synthetic values are never returned in production and are not observations.
const {parseRequest,registryIndex,descriptor,timezoneFor}=require('./unified-conditions.js');
const JULY_FIXTURE_DATE='2026-07-15T12:30:00Z';
const JULY_NOW=new Date(JULY_FIXTURE_DATE);
const hourly=(air,feel,wind,direction,first='2026-07-15T12:00:00Z',thirdAir=air+1)=>[
 {validAt:first,airF:air,feelsLikeF:feel,method:'NWS/ECCC apparent-temperature fixture',windMph:wind,windFrom:direction},
 {validAt:new Date(Date.parse(first)+3600000).toISOString(),airF:air-2,feelsLikeF:feel-4,method:'NWS/ECCC hourly forecast fixture',windMph:Math.max(0,wind-5),windFrom:'NW'},
 {validAt:new Date(Date.parse(first)+7200000).toISOString(),airF:air-1,feelsLikeF:feel-1,method:'NWS/ECCC hourly forecast fixture',windMph:Math.max(0,wind-4),windFrom:direction}
];
const water={
 kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:67.5,distanceKm:1.1,
 analysisAt:'2026-07-15T11:00:00Z',observationAt:null,observationTimeAvailable:false,
 sampleLat:43.055,sampleLon:-86.238,waterbodyVerified:true,waterbody:'Lake Michigan',fixture:true
};
const rows={
 'epa:MI000340':{
  provider:'NWS',status:'forecast-based',validAt:'2026-07-15T12:00:00Z',validUntil:'2026-07-15T13:00:00Z',
  issuedAt:'2026-07-15T11:30:00Z',airF:84,feelsLikeF:86,windMph:8,windFrom:'W',
  method:'NWS apparent-temperature fixture',forecastReference:{kind:'land-grid',name:'Grand Haven land-area forecast fixture',distanceKm:1.1},
  sourceUrl:'https://www.weather.gov/grr/',water,hours:hourly(84,86,8,'W',undefined,83),swimStatus:'unknown'
 },
 'epa:MI000290':{
  provider:'NWS',status:'forecast-based',validAt:'2026-07-15T12:00:00Z',validUntil:'2026-07-15T13:00:00Z',
  issuedAt:'2026-07-15T11:30:00Z',airF:82,feelsLikeF:83,windMph:10,windFrom:'NE',
  method:'NWS apparent-temperature fixture',forecastReference:{kind:'land-grid',name:'Bay City land-area forecast fixture',distanceKm:1.8},
  sourceUrl:'https://www.weather.gov/dtx/',water:null,hours:hourly(82,83,10,'NE'),swimStatus:'unknown'
 },
 'ca:agawa-bay':{
  provider:'ECCC',status:'forecast-based',validAt:'2026-07-15T12:00:00Z',validUntil:'2026-07-15T13:00:00Z',
  issuedAt:'2026-07-15T12:00:00Z',airF:77,feelsLikeF:79,windMph:9,windFrom:'N',
  method:'ECCC apparent-temperature fixture',forecastReference:{kind:'city-area',name:'Wawa forecast-area fixture',distanceKm:28},
  sourceUrl:'https://weather.gc.ca/',water:null,hours:hourly(77,79,9,'N'),swimStatus:'unknown'
 },
 'ca:inverhuron-provincial-park':{
  provider:'ECCC',status:'upcoming',validAt:'2026-07-15T13:00:00Z',validUntil:'2026-07-15T14:00:00Z',
  issuedAt:'2026-07-15T12:00:00Z',airF:75,feelsLikeF:78,windMph:6,windFrom:'NE',
  method:'ECCC apparent-temperature fixture',forecastReference:{kind:'city-area',name:'Kincardine forecast-area fixture',distanceKm:19},
  sourceUrl:'https://weather.gc.ca/',water:null,
  hours:hourly(75,78,6,'NE','2026-07-15T13:00:00Z'),swimStatus:'unknown'
 }
};
function unavailable(entry){
 const d=descriptor(entry);
 return {id:entry.id,name:entry.name,country:entry.country,lake:entry.lake,provider:d?.provider||'unknown',
  status:'unavailable',validAt:null,validUntil:null,issuedAt:null,airF:null,feelsLikeF:null,windMph:null,
  windFrom:null,method:null,forecastReference:null,sourceUrl:null,water:null,hours:[],swimStatus:'unknown',
  access:'not-verified-current',calibratedOnSand:false,scope:'No deterministic July fixture row is defined for this beach.',
  reason:'No deterministic July fixture row is defined for this beach.',fixture:true};
}
function handle(req,res){
 const {byKey}=registryIndex(),request=parseRequest(req.query,byKey);
 if(!request){res.setHeader('Cache-Control','no-store');return res.status(400).json({error:'Choose one registered beach ID or up to four comma-separated beach IDs.'});}
 const results=request.entries.map(entry=>{
  const source=rows[entry.id],base=source?{...source}:unavailable(entry);
  return {...base,id:entry.id,name:entry.name,country:entry.country,lake:entry.lake,timezone:timezoneFor(entry),
   hours:request.detail&&source?source.hours.map(h=>({...h})):[],water:source?.water?{...source.water}:null,
   guide:request.detail?entry.refs.find(ref=>!ref.key.startsWith('epa:'))?.guide||null:undefined,
   fixture:true,access:'not-verified-current',calibratedOnSand:false,
   scope:'Synthetic July browser fixture only. Ambient area forecast, not a beach measurement or safety assessment.'};
 });
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-ShoreFeel-Fixture-Date',JULY_FIXTURE_DATE);
 return res.status(200).json({version:'shorefeel-2.0',mode:request.detail?'detail':'map',
  generatedAt:JULY_NOW.toISOString(),season:require('../beach-report.js').getSeasonStatus(JULY_NOW),fixture:{dateTime:JULY_FIXTURE_DATE,synthetic:true,
   label:'Deterministic July 15, 2026 browser fixture; synthetic source values, not live weather or observed beach conditions.'},results});
}
module.exports={JULY_FIXTURE_DATE,handle};
