(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('../assets/ais-movement.js'));else root.TwoHarborsEvidence=factory(root.GreatLakesAisEvidence);})(typeof window==='object'?window:this,function(E){
'use strict';
// Approximate midpoint of USCG east/west breakwater lights; not a surveyed channel route.
const ENTRY=[47.011175,-91.672168];
// OSM ways 1382019814 v1 and 1382019815 v2 retrieved 2026-12-05. ODbL.
// Structural outline lengths exceed Coast Pilot working berth lengths; no surveyed berth endpoints inferred.
const OUTLINES=[[[47.0178905,-91.6778113],[47.017345,-91.6762289],[47.0172906,-91.6760121],[47.0154712,-91.6708953],[47.0153134,-91.6710183],[47.0171146,-91.6761379],[47.0172538,-91.676414],[47.0172669,-91.6764376],[47.017784,-91.6778914],[47.0178092,-91.6778719],[47.017846,-91.6778432],[47.0178905,-91.6778113]],[[47.0175876,-91.6792422],[47.0175545,-91.6792678],[47.0175291,-91.6792874],[47.0175065,-91.679305],[47.0169806,-91.677843],[47.0167069,-91.6770819],[47.016632,-91.6769163],[47.0165485,-91.6767318],[47.0146774,-91.6714956],[47.0148431,-91.6713753],[47.0167325,-91.676694],[47.0168083,-91.6770277],[47.0175876,-91.6792422]]];
const FACES=[{id:'dock1',side:'northeast',a:OUTLINES[0][0],b:OUTLINES[0][3],sign:1},{id:'dock1',side:'southwest',a:OUTLINES[0][8],b:OUTLINES[0][4],sign:-1},{id:'dock2',side:'northeast',a:OUTLINES[1][0],b:OUTLINES[1][9],sign:1},{id:'dock2',side:'southwest',a:OUTLINES[1][3],b:OUTLINES[1][8],sign:-1}];
const xy=p=>[(p[1]-ENTRY[1])*111195*Math.cos(ENTRY[0]*Math.PI/180),(p[0]-ENTRY[0])*111195];
function faceAt(p){const q=xy(p);const hits=FACES.filter(f=>{const a=xy(f.a),b=xy(f.b),x=b[0]-a[0],y=b[1]-a[1],u=q[0]-a[0],v=q[1]-a[1],l=Math.hypot(x,y),t=(x*u+y*v)/(l*l),off=f.sign*(x*v-y*u)/l;return t>=.02&&t<=.98&&off>=3&&off<=85;});return hits.length===1?hits[0]:null;}
const R=3440.065,rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
function nm(a,b){const d=rad(b[0]-a[0]),l=rad(b[1]-a[1]),h=Math.sin(d/2)**2+Math.cos(rad(a[0]))*Math.cos(rad(b[0]))*Math.sin(l/2)**2;return 2*R*Math.asin(Math.sqrt(Math.min(1,h)));}
function bearing(a,b){const l=rad(b[1]-a[1]),y=Math.sin(l)*Math.cos(rad(b[0])),x=Math.cos(rad(a[0]))*Math.sin(rad(b[0]))-Math.sin(rad(a[0]))*Math.cos(rad(b[0]))*Math.cos(l);return (deg(Math.atan2(y,x))+360)%360;}
const destination=s=>/\bTWO\s*HARBORS\b|\bUSTHB\b/i.test(String(s||''));
function classify(rows,now){
 return E.latestReports(Array.isArray(rows)?rows.filter(v=>v&&/^\d{9}$/.test(String(v.mmsi))):[]).filter(v=>E.positionFresh(v,now)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180).map(v=>{
 const p=[v.lat,v.lon],distance=nm(p,ENTRY),motion=E.motion(v,now),cargo=Number.isInteger(v.shipType)&&v.shipType>=70&&v.shipType<80;
 if(distance>100)return null;
 const face=cargo&&motion.state==='low-reported-speed'?faceAt(p):null;
 const dock=face?.id||null;
 const aligned=E.passageRelation(v,now,bearing(p,ENTRY),25).state==='aligned';
 // No forecast for a close harbor maneuver, stale motion, noncargo, ambiguous destination, or a coast-crossing trajectory.
 const approach=cargo&&distance>=2&&distance<=50&&destination(v.destination)&&aligned&&v.speedKnots>=3&&v.speedKnots<=25;
 // Historical test missed all three approach-distance scenarios; never show a time until calibrated.
 return {...v,distanceNm:distance,dock,side:face?.side||null,approach,scenario:null,local:distance<=1.5};
 }).filter(Boolean).sort((a,b)=>Number(b.local)-Number(a.local)||Number(b.approach)-Number(a.approach)||a.distanceNm-b.distanceNm);
}
return {ENTRY,OUTLINES,FACES,faceAt,nm,bearing,classify,destination};
});
