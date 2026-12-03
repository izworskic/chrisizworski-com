'use strict';
// OFFLINE ONLY. Reuses the generalized RiverPassage geometry, shared AIS observation
// contract and Duluth's distance/bearing. No provider fetch, page import or live output.
const RiverPassage=require('./river-passage');
const ais=require('./ais-movement');
const duluth=require('./duluth-canal');
const HOUR=3600000, MIN=60000;
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const point=v=>Array.isArray(v)&&v.length===2&&finite(v[0],-90,90)&&finite(v[1],-180,180);
const cargo=v=>Number.isInteger(v?.shipType)&&v.shipType>=70&&v.shipType<=89;
const clean=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const ports=Object.freeze({
  marquette:{reference:{lat:46.579116,lon:-87.387560},destination:/\b(?:MARQUETTE|USMQT)\b/},
  saginaw:{reference:{lat:43.646008,lon:-83.848941},destination:/\b(?:BAY CITY|ESSEXVILLE|SAGINAW)\b/}
});
// Port intent is not a channel route, berth, or ETA. Use the same fresh reported
// COG and alignment contract as Duluth; an offshore distance is descriptive only.
function portIntent(site,v,now){
  const port=ports[site];
  if(!port||!cargo(v)||!ais.positionFresh(v,now)||!port.destination.test(clean(v.destination)))return null;
  const distanceNm=duluth.distanceNm(v,port.reference), bearing=duluth.bearingTo(v,port.reference);
  if(!finite(distanceNm,.3,150)||ais.passageRelation(v,now,bearing,45).state!=='aligned')return null;
  return {state:'DESTINATION_AND_MOTION_SUPPORT_PORT_INTENT',site,name:v.name||null,mmsi:v.mmsi,
    seen:v.seen,source:v.source||null,reportedDestination:v.destination,distanceNm,
    distanceBasis:'radial distance to reference, not a navigable route',window:null,liveForecastAuthorized:false};
}
function createRoute(config){
  if(!config||!Array.isArray(config.channel)||config.channel.length<2||
     !config.channel.every(point)||!config.viewpoints||!finite(config.refLat,-89,89)||
     !finite(config.maxOffsetKm,.01,8)||typeof config.provenance!=='string'||!config.provenance||
     config.channel.some((p,i)=>i>0&&p[0]===config.channel[i-1][0]&&p[1]===config.channel[i-1][1]))
    throw Error('Reviewed geographic reference required');
  for(const v of Object.values(config.viewpoints))if(!point([v.lat,v.lon]))throw Error('Invalid target');
  return RiverPassage.create(config);
}
function projectedPair(route,previous,current){
  if(!previous||!current||!point([previous.lat,previous.lon])||!point([current.lat,current.lon]))return null;
  const a=ais.utcMs(previous.seen),b=ais.utcMs(current.seen),elapsed=b-a;
  if(!finite(elapsed,30000,4*MIN))return null;
  const p=route.project(previous.lat,previous.lon),q=route.project(current.lat,current.lon);
  if(!p||!q||p.offsetKm>route.MAX_OFFSET_KM||q.offsetKm>route.MAX_OFFSET_KM)return null;
  // A route endpoint is a clamped projection, not proof of entry from offshore.
  if([p.km,q.km].some(k=>k<.025||k>route.CHANNEL_KM-.025))return null;
  const delta=q.km-p.km,dir=Math.sign(delta),knots=Math.abs(delta)/1.852*HOUR/elapsed;
  if(!dir||Math.abs(delta)<.02||!finite(knots,.7,24))return null;
  return {p,q,dir,knots,elapsed,seen:b};
}
function interval(seen,distanceNm,knots){
  const minutes=distanceNm/knots*60;
  if(!finite(minutes,1,480))return null;
  // Soo/Duluth heuristic widths, deliberately not calibrated probabilities.
  const u=minutes<60?Math.max(10,minutes*.25):minutes<180?Math.max(20,minutes*.30):Math.max(45,minutes*.40);
  return {start:seen+Math.max(0,minutes-u)*MIN,midpoint:seen+minutes*MIN,end:seen+(minutes+u)*MIN,
    uncertaintyBasis:'uncalibrated Soo/Duluth planning heuristic'};
}
function targetDistance(route,pair,target){
  const k=route.VIEW_KM[target];
  if(!Number.isFinite(k))return null;
  const delta=(k-pair.q.km)*pair.dir;
  return delta>.025?delta/1.852:null;
}
// Candidate for future authorized observations only; caller may not publish this
// output. A lower-river stop, unverified destination or route ambiguity must
// withhold the window for an upstream public viewpoint.
function buildCandidate(route,previous,current,target,now,{interveningStops=[]}={}){
  if(!cargo(previous)||!cargo(current)||!/^\d{9}$/.test(String(current?.mmsi))||
     previous.mmsi!==current.mmsi||typeof current.source!=='string'||!current.source||
     current.source.toLowerCase()==='unknown'||previous.source!==current.source||
     !ais.eligibleApproach(current,now)||!ais.eligibleApproach(previous,now))return null;
  const pair=projectedPair(route,previous,current);
  if(!pair||!finite(now-pair.seen,0,10*MIN)||
    route.directionFromCourse(pair.p.km,previous.course)!==pair.dir||
    route.directionFromCourse(pair.q.km,current.course)!==pair.dir||
    Math.abs(current.speedKnots-pair.knots)>4)return null;
  const distanceNm=targetDistance(route,pair,target);
  if(distanceNm===null)return null;
  const targetKm=route.VIEW_KM[target];
  const blocked=interveningStops.filter(s=>Number.isFinite(s.km)&&
    (s.km-pair.q.km)*pair.dir>0&&(targetKm-s.km)*pair.dir>0).map(s=>s.name);
  const base={state:blocked.length?'ROUTE_ALIGNED_TARGET_UNRESOLVED':'ROUTE_ALIGNED_CONDITIONAL',
    mmsi:current.mmsi,source:current.source,seen:current.seen,target,direction:pair.dir,
    channelNm:distanceNm,reportedSpeedKnots:current.speedKnots,measuredProgressKnots:pair.knots,
    reportedDestination:current.destination||null,interveningStops:blocked,liveForecastAuthorized:false};
  if(blocked.length)return {...base,window:null,baselineMidpoint:null};
  const window=interval(pair.seen,distanceNm,pair.knots);
  if(!window||window.midpoint<=now)return null;
  return {...base,window,baselineMidpoint:pair.seen+distanceNm/current.speedKnots*HOUR};
}
// Compact historical Bay City archive retains positions, not reported COG or SOG.
// This retrospective position-pair comparator never pretends they were supplied.
function recordedPair(route,previous,current,target){
  const pair=projectedPair(route,previous,current);
  if(!pair)return null;
  const distanceNm=targetDistance(route,pair,target);
  if(distanceNm===null)return null;
  const window=interval(pair.seen,distanceNm,pair.knots);
  return window?{kind:'HISTORICAL_POSITION_PAIR_EXTRAPOLATION',seen:pair.seen,dir:pair.dir,channelNm:distanceNm,
    derivedProgressKnots:pair.knots,window,reportedCourseAvailable:false,liveForecastAuthorized:false}:null;
}
function saginawRoute(geometry){
  return createRoute({id:'saginaw',channel:geometry.channel,viewpoints:{wenonah:{name:'Wenonah wharf reference',lat:geometry.park[0],lon:geometry.park[1]}},
    refLat:43.6,maxOffsetKm:.24,provenance:geometry.sourceURL});
}
module.exports={createRoute,portIntent,buildCandidate,recordedPair,saginawRoute,projectedPair,interval};
