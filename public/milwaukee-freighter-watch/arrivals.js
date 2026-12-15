(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('../assets/ais-movement.js'):root.GreatLakesAisEvidence);if(typeof module==='object'&&module.exports)module.exports=api;else root.MilwaukeeArrivals=api;})(typeof globalThis==='object'?globalThis:this,function(A){
'use strict';
// NOAA Coast Pilot Milwaukee Breakwater Light marks the north side of the main
// entrance. This is a geographic reference, not a crossing target or route.
const reference=Object.freeze({lat:43+1/60+37/3600,lon:-(87+52/60+55/3600),name:'Milwaukee Breakwater Light'});
const exact=s=>['MILWAUKEE','USMKE','US MKE','MILWAUKEE WI','MILWAUKEE WISCONSIN'].includes(typeof s==='string'?s.trim().toUpperCase().replace(/\s+/g,' '):'');
const rad=n=>n*Math.PI/180;
function distance(v){const x=Math.sin(rad(v.lat-reference.lat)/2)**2+Math.cos(rad(v.lat))*Math.cos(rad(reference.lat))*Math.sin(rad(v.lon-reference.lon)/2)**2;return 3440.065*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,x))));}
function bearing(v){const a=rad(v.lat),b=rad(reference.lat),d=rad(reference.lon-v.lon);return (Math.atan2(Math.sin(d)*Math.cos(b),Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(d))*180/Math.PI+360)%360;}
function rows(result,now){
 if(!result||!['reports','no-qualifying-reports'].includes(result.state))return {state:'unknown',scheduled:[],unscheduled:[]};
 const scheduled=[],unscheduled=[];
 for(const v of Object.values(result.groups).flat()){
  if(v.zone==='harbor'||!exact(v.destination)||!A.positionFresh(v,now)||!Number.isInteger(v.shipType)||v.shipType<70||v.shipType>89)continue;
  const nm=distance(v),motion=A.motion(v,now),alignment=nm>=0.5&&motion.approachEligible?A.angularDifference(motion.courseOverGround,bearing(v)):null;
  const reported=A.utcMs(v.reportedEta?.utc),time=Number.isFinite(reported)&&reported>=now&&reported-now<=7*86400000&&v.reportedEta?.yearInferred===true&&v.reportedEta?.reportedAt===null?reported:null;
  const row={v,nm,time,courseRelation:alignment===null?'unknown':alignment<=35?'toward reference':alignment>=145?'away from reference':'across reference',reportedSpeed:motion.state==='moving'?v.speedKnots:null};
  (time===null?unscheduled:scheduled).push(row);
 }
 scheduled.sort((a,b)=>a.time-b.time||a.nm-b.nm||a.v.mmsi.localeCompare(b.v.mmsi));unscheduled.sort((a,b)=>a.nm-b.nm||a.v.mmsi.localeCompare(b.v.mmsi));
 return {state:scheduled.length||unscheduled.length?'candidates':'none',scheduled,unscheduled};
}
// Explicit hypothetical arithmetic, not an ETA, route, or assertion of inbound travel.
function scenario(nm,speed){return Number.isFinite(nm)&&nm>=0&&Number.isFinite(speed)&&speed>=1&&speed<=25?Math.round(nm/speed*60):null;}
return Object.freeze({reference,rows,distance,bearing,scenario});
});
