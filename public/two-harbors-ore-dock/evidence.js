(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('../assets/ais-movement.js'));else root.TwoHarborsEvidence=factory(root.GreatLakesAisEvidence);})(typeof window==='object'?window:this,function(E){
'use strict';
// Approximate midpoint of USCG east/west breakwater lights; not a surveyed channel route.
const ENTRY=[47.011175,-91.672168], DOCKS=[{id:'dock1',point:[47.0166,-91.67439]},{id:'dock2',point:[47.01613,-91.67534]}];
const R=3440.065,rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
function nm(a,b){const d=rad(b[0]-a[0]),l=rad(b[1]-a[1]),h=Math.sin(d/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(l/2)**2;return 2*R*Math.asin(Math.sqrt(Math.min(1,h)));}
function bearing(a,b){const l=rad(b[1]-a[1]),y=Math.sin(l)*Math.cos(rad(b[0])),x=Math.cos(rad(a[0]))*Math.sin(rad(b[0]))-Math.sin(rad(a[0]))*Math.cos(rad(b[0]))*Math.cos(l);return (deg(Math.atan2(y,x))+360)%360;}
const destination=s=>/\bTWO\s*HARBORS\b|\bUSTHB\b/i.test(String(s||''));
function classify(rows,now){
 return E.latestReports(Array.isArray(rows)?rows.filter(v=>v&&/^\d{9}$/.test(String(v.mmsi))):[]).filter(v=>E.positionFresh(v,now)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180).map(v=>{
 const p=[v.lat,v.lon],distance=nm(p,ENTRY),motion=E.motion(v,now),cargo=Number.isInteger(v.shipType)&&v.shipType>=70&&v.shipType<80;
 if(distance>100)return null;
 const ds=DOCKS.map(d=>({...d,distanceM:nm(p,d.point)*1852})).sort((a,b)=>a.distanceM-b.distanceM);
 // Center proximity is deliberately NOT berth geometry or an occupancy classifier.
 const dock=cargo&&ds[0].distanceM<=65&&ds[1].distanceM-ds[0].distanceM>=45&&motion.state==='low-reported-speed'?ds[0].id:null;
 const aligned=E.passageRelation(v,now,bearing(p,ENTRY),25).state==='aligned';
 // No forecast for a close harbor maneuver, stale motion, noncargo, ambiguous destination, or a coast-crossing trajectory.
 const approach=cargo&&distance>=2&&distance<=50&&destination(v.destination)&&aligned&&v.speedKnots>=3&&v.speedKnots<=25;
 // These are arithmetic speed scenarios, NOT empirically validated arrival windows.
 const scenario=approach?{earliest:now+Math.max(0,distance/(v.speedKnots*1.2)*3600000-(now-E.utcMs(v.seen))),latest:now+Math.max(0,distance/(v.speedKnots*.8)*3600000-(now-E.utcMs(v.seen)))}:null;
 return {...v,distanceNm:distance,dock,approach,scenario,local:distance<=1.5};
 }).filter(Boolean).sort((a,b)=>Number(b.local)-Number(a.local)||Number(b.approach)-Number(a.approach)||a.distanceNm-b.distanceNm);
}
return {ENTRY,DOCKS,nm,bearing,classify,destination};
});
