(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('../assets/ais-movement.js'));else root.TwoHarborsEvidence=factory(root.GreatLakesAisEvidence);})(typeof window==='object'?window:this,function(E){
'use strict';
// Approximate midpoint of USCG east/west breakwater lights; not a surveyed channel route.
const ENTRY=[47.011175,-91.672168];
// OSM ways 1382019814 v1 and 1382019815 v2 retrieved 2026-12-05. ODbL.
// Structural outline lengths exceed Coast Pilot working berth lengths; no surveyed berth endpoints inferred.
const OUTLINES=[[[47.0178905,-91.6778113],[47.017345,-91.6762289],[47.0172906,-91.6760121],[47.0154712,-91.6708953],[47.0153134,-91.6710183],[47.0171146,-91.6761379],[47.0172538,-91.676414],[47.0172669,-91.6764376],[47.017784,-91.6778914],[47.0178092,-91.6778719],[47.017846,-91.6778432],[47.0178905,-91.6778113]],[[47.0175876,-91.6792422],[47.0175545,-91.6792678],[47.0175291,-91.6792874],[47.0175065,-91.679305],[47.0169806,-91.677843],[47.0167069,-91.6770819],[47.016632,-91.6769163],[47.0165485,-91.6767318],[47.0146774,-91.6714956],[47.0148431,-91.6713753],[47.0167325,-91.676694],[47.0168083,-91.6770277],[47.0175876,-91.6792422]]];
const FACES=[{id:'dock1',side:'northeast',a:OUTLINES[0][0],b:OUTLINES[0][3],sign:1},{id:'dock1',side:'southwest',a:OUTLINES[0][8],b:OUTLINES[0][4],sign:-1},{id:'dock2',side:'northeast',a:OUTLINES[1][0],b:OUTLINES[1][9],sign:1},{id:'dock2',side:'southwest',a:OUTLINES[1][3],b:OUTLINES[1][8],sign:-1}];
const xy=p=>[(p[1]-ENTRY[1])*111195*Math.cos(ENTRY[0]*Math.PI/180),(p[0]-ENTRY[0])*111195];
function segment(q,a,b){const x=b[0]-a[0],y=b[1]-a[1],u=q[0]-a[0],v=q[1]-a[1],l=Math.hypot(x,y),t=(x*u+y*v)/(l*l),k=Math.max(0,Math.min(1,t));return {t,off:(x*v-y*u)/l,distance:Math.hypot(u-k*x,v-k*y)};}
const POLYS=OUTLINES.map(r=>r.map(xy));
function insideOrNear(q,poly){let inside=false;for(let i=1;i<poly.length;i++){const a=poly[i-1],b=poly[i];if(segment(q,a,b).distance<=3)return true;if((a[1]>q[1])!==(b[1]>q[1])&&q[0]<(b[0]-a[0])*(q[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
function faceAt(p){const q=xy(p);if(POLYS.some(poly=>insideOrNear(q,poly)))return null;
 const distances=FACES.map(f=>({f,...segment(q,xy(f.a),xy(f.b))}));
 const hits=distances.filter(d=>d.t>=.02&&d.t<=.98&&d.f.sign*d.off>=3&&d.f.sign*d.off<=85);
 if(hits.length!==1)return null;const hit=hits[0];
 // Another mapped face or physical outline closer than (or within 10m of) the candidate means ambiguous.
 if(distances.some(d=>d!==hit&&d.distance<=hit.distance+10))return null;
 const other=POLYS[hit.f.id==='dock1'?1:0];if(other.slice(1).some((b,i)=>segment(q,other[i],b).distance<=hit.distance+10))return null;
 return hit.f;
}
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
// Two fresh, same-source observations only; no dwell duration or loading state inferred.
function dockComparison(earlier,later,now){
 if(!earlier||!later||!earlier.dock||!earlier.side||!earlier.source||earlier.source!==later.source||earlier.mmsi!==later.mmsi||!earlier.credit||earlier.credit!==later.credit)return null;
 const a=E.utcMs(earlier.seen),b=E.utcMs(later.seen),elapsed=b-a;
 if(!Number.isFinite(elapsed)||elapsed<60000||elapsed>E.MOTION_MAX_AGE_MS||!E.positionFresh(earlier,now)||!E.positionFresh(later,now)||now-a>E.MOTION_MAX_AGE_MS||now-b>E.MOTION_MAX_AGE_MS)return null;
 const [x,y]=[earlier,later].map(v=>[v.lat,v.lon]),miles=nm(x,y),minutes=elapsed/60000;
 if(!Number.isFinite(miles)||miles/(minutes/60)>15||!later.local||!earlier.local)return null;
 if(later.dock===earlier.dock&&later.side===earlier.side&&E.motion(later,now).state==='low-reported-speed')return {state:'same-face',dock:earlier.dock,side:earlier.side,minutes,miles,from:earlier.seen,to:later.seen};
 if(!later.dock&&E.motion(later,now).state==='moving'&&miles>=0.05)return {state:'moving-after-dock-report',dock:earlier.dock,side:earlier.side,minutes,miles,from:earlier.seen,to:later.seen};
 return null;
}
function loadingMethod(dock,side){
 if(dock==='dock1'&&['northeast','southwest'].includes(side))return 'Rail-fed gravity chutes';
 if(dock==='dock2'&&side==='northeast')return 'Rail-fed gravity chutes';
 if(dock==='dock2'&&side==='southwest')return 'Stockpile-fed conveyor';
 return null;
}
return {ENTRY,OUTLINES,FACES,faceAt,nm,bearing,classify,destination,dockComparison,loadingMethod};
});
