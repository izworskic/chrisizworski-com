'use strict';
// Research geometry only: point proximity never proves a legal entrance or mandatory stop.
const ROUTES=[
 {id:'I90-east',from:'Spokane, WA',to:'Missoula, MT',coords:[[-117.426,47.659],[-116.78,47.71],[-115.80,47.43],[-114.89,47.30],[-114.00,46.87]]},
 {id:'I90-west',from:'Missoula, MT',to:'Spokane, WA',coords:[[-114.00,46.87],[-114.89,47.30],[-115.80,47.43],[-116.78,47.71],[-117.426,47.659]]},
 {id:'US26-US89',from:'Idaho Falls, ID',to:'Jackson, WY via Alpine',coords:[[-112.04,43.49],[-111.34,43.45],[-111.02,43.16],[-110.76,43.48]]}
];
// Points above are approximate town anchors, not station or launch entrances.
const HOST='https://router.project-osrm.org/route/v1/driving/';
function closest(point,line){
 if(!Array.isArray(line)||line.length<2||!line.every(p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Math.abs(p[0])<=180&&Number.isFinite(p[1])&&Math.abs(p[1])<=90))throw Error('Invalid route geometry');
 if(!Array.isArray(point)||!Number.isFinite(point[0])||!Number.isFinite(point[1])||Math.abs(point[0])>180||Math.abs(point[1])>90)throw Error('Invalid station point');
 const scale=Math.cos(point[1]*Math.PI/180)*111195, sy=111195;
 const proj=p=>[(p[0]-point[0])*scale,(p[1]-point[1])*sy];
 let best=null;
 for(let i=1;i<line.length;i++){
  const a=proj(line[i-1]),b=proj(line[i]),dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy;
  if(!d)continue;
  const t=Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/d));
  const m=Math.hypot(a[0]+dx*t,a[1]+dy*t);
  if(!best||m<best.distanceM)best={distanceM:m,bearing:(Math.atan2(dx,dy)*180/Math.PI+360)%360,segment:i-1};
 }
 if(!best)throw Error('Degenerate route');
 return best;
}
function stationName(a){
 return Object.entries(a).find(([k,v])=>/^(name|stationnm|station_?name|station|inspection_?station|site_?name)$/i.test(k)&&typeof v==='string')?.[1]??null;
}
function stationFacts(features,source){
 return features.map(f=>{
  const a=f.attributes;
  const facts=Object.fromEntries(Object.entries(a).filter(([k,v])=>/^(name|stationnm|stationtyp|state|agency|address|direction|highway|road|hoursdays|hours_of_operation|opening_date|closing_date|dateopen|dateclose|operatnal|status|year|open_?20[0-9]{2}|editdate)$/i.test(k)&&['string','number','boolean'].includes(typeof v)).map(([k,v])=>[k,typeof v==='string'?v.replace(/<[^>]*>/g,'').slice(0,240):v]));
  return {source,recordId:source+':'+a.OBJECTID,name:stationName(a),point:[f.geometry.x,f.geometry.y],facts};
 });
}
function disposition({near,routeDirection,stationDirection,access,schedule}){
 if(near!==true)return 'not-established';
 if(access==='closed')return 'access-closed';
 if(!['east','west','north','south'].includes(routeDirection)||!['east','west','north','south','both'].includes(stationDirection))return 'direction-unverified';
 if(stationDirection!=='both'&&stationDirection!==routeDirection)return 'opposite-direction';
 if(access!=='verified')return 'entrance-unverified';
 if(schedule==='closed')return 'seasonally-closed';
 if(schedule!=='verified-open')return 'schedule-unverified';
 return 'candidate-encounter'; // not legal clearance
}
async function replay(get,stations){
 const receipts=[];
 for(const trip of ROUTES){
  try{
   const u=HOST+trip.coords.map(p=>p.join(',')).join(';')+'?overview=full&geometries=geojson&steps=false&alternatives=false';
   const r=await get(u),j=JSON.parse(r.body),route=j.routes?.[0];
   if(j.code!=='Ok'||!route||route.geometry?.type!=='LineString'||!Number.isFinite(route.distance)||route.distance<=0)throw Error('No valid routed journey');
   const line=route.geometry.coordinates;
   const candidates=stations.map(s=>({...s,...closest(s.point,line)})).filter(s=>s.distanceM<=3000).map(s=>({source:s.source,recordId:s.recordId,name:s.name,point:s.point,facts:s.facts,distanceM:Math.round(s.distanceM),bearing:Math.round(s.bearing),...require('./reconcile.cjs').reconcile(s,trip.id,'2026-11-30')}));
   receipts.push({id:trip.id,from:trip.from,to:trip.to,status:'routed',provider:'OSRM / OpenStreetMap',sha256:r.sha256,distanceKm:Math.round(route.distance/1000),candidates});
  }catch(e){receipts.push({id:trip.id,status:'unavailable',error:e.message});}
  await new Promise(resolve=>setTimeout(resolve,1100));
 }
 return receipts;
}
module.exports={closest,stationFacts,disposition,replay};
