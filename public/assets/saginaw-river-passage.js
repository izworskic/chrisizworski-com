(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./saginaw-river-line'),require('./saginaw-ship-evidence'),require('./ais-movement'),require('./ship-passage-window'));else root.SaginawRiverPassage=factory(root.SaginawRiverLine,root.SaginawShipEvidence,root.GreatLakesAisEvidence,root.ShipPassageWindow);})(typeof window==='object'?window:globalThis,function(L,E,A,W){
'use strict';
const MIN=60000,cargo=v=>Number.isInteger(v?.shipType)&&v.shipType>=70&&v.shipType<=89,valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite),stamp=v=>A.utcMs(v?.seen);
const unavailable=()=>({state:'unavailable',counts:null,ships:[],inbound:[]});
function create(geometry){
 const m=L.model(geometry),geo=E.corridor(geometry),gates=[...m.bridges,...m.parks].map(s=>({...s,id:s.kind+':'+s.id,km:s.kind==='park'?geo.locate(s.point).km:s.mile*L.KM_PER_MILE-L.CHANNEL_START_KM})).sort((a,b)=>a.km-b.km);
 const parks=m.parks,smith=parks.find(p=>p.id==='smith'),wen=parks.find(p=>p.id==='wenonah');
 let track=new Map(),lastChecked=-Infinity;
 function reset(){track.clear();lastChecked=-Infinity;return unavailable();}
 function compare(s,previous,now){
  if(!previous||previous.source!==s.source||stamp(s)-stamp(previous)<30000||stamp(s)-stamp(previous)>4*MIN||now-stamp(previous)>10*MIN)return null;
  const a=geo.locate(previous.point),b=geo.locate(s.point),minutes=(stamp(s)-stamp(previous))/MIN;
  if(!a||!b||a.offset>.24||b.offset>.24||Math.abs(b.km-a.km)*60/(1.852*minutes)>16)return null;
  return {from:previous.mile,to:s.mile,minutes,priorSeen:previous.seen,seen:s.seen,deltaKm:b.km-a.km};
 }
 function read(state,now){
  const d=state?.data,t=A.utcMs(d?.checkedAt);
  if(state?.failed||state?.blocked||d?.ok!==true||d.displayPolicy!=='authorized-ship-watch-v1'||!Array.isArray(d.vessels)||!Array.isArray(d.attribution)||!Number.isFinite(t)||t>now||now-t>A.MAX_AGE_MS)return reset();
  if(t<lastChecked)return reset();lastChecked=t;
  const credits=new Set(d.attribution.filter(a=>['aishub','aisstream'].includes(a?.source)&&typeof a.credit==='string'&&a.credit.trim()).map(a=>a.source));
  const raw=A.latestReports(d.vessels.filter(v=>cargo(v)&&credits.has(v.source)&&stamp(v)<=t));
  const q=m.classify(raw,now),source=new Map(raw.map(v=>[String(v.mmsi),v.source]));
  const ships=q.river.map(s=>({...s,source:source.get(s.mmsi),direction:s.ageMinutes>=10?'unknown':s.direction}));
  const next=new Map();
  for(const s of ships){const old=track.get(s.mmsi),at=stamp(s);let prior=null;
   if(old&&old.latest.source===s.source){const oldAt=stamp(old.latest);if(at>oldAt)prior=old.latest;else if(at===oldAt&&old.latest.point.every((p,i)=>p===s.point[i]))prior=old.prior;}
   s.comparison=compare(s,prior,now);
   // Repainting the same fix must not clear a turn, jump or conflicting fix.
   const gap=at-stamp(prior);
   s.motionConflict=Boolean(old && (at<stamp(old.latest) || (at===stamp(old.latest) &&
     (old.latest.motionConflict || !old.latest.point.every((p,i)=>p===s.point[i]) ||
       old.latest.speed!==s.speed || old.latest.course!==s.course))));
   if(prior && gap<=4*MIN){
    const reversed=['upriver','downriver'].includes(prior.direction) &&
      ['upriver','downriver'].includes(s.direction) && s.direction!==prior.direction;
    if(reversed || (gap>=30000 && !s.comparison))s.motionConflict=true;
   }
   next.set(s.mmsi,{latest:s,prior:s.comparison?prior:null});
  }track=next;
  const counts={bay:q.inbound.length,lower:0,middle:0,upper:0};
  for(const s of ships)counts[s.mile<smith.mile?'lower':s.mile<wen.mile?'middle':'upper']++;
  return {state:'observed',counts,ships,inbound:q.inbound.map(s=>({...s,source:source.get(s.mmsi)}))};
 }
 function target(s,id){
  const park=parks.find(p=>p.id===id);if(!park||!s)return null;
  const delta=park.mile-s.mile,dist=Math.abs(delta),direction=s.direction,known=direction==='upriver'||direction==='downriver';
  let status=dist<=.15?'near':!known?'unclear':(delta>0)===(direction==='upriver')?'ahead':'behind';
  const checkpoints=status==='ahead'?gates.filter(g=>g.kind==='bridge'&&(direction==='upriver'?g.mile>s.mile&&g.mile<park.mile:g.mile<s.mile&&g.mile>park.mile)).sort((a,b)=>direction==='upriver'?a.mile-b.mile:b.mile-a.mile):[];
  const intervening=status==='ahead'?m.docks.filter(d=>direction==='upriver'?d.mile>s.mile&&d.mile<park.mile:d.mile<s.mile&&d.mile>park.mile):[];
  return {status,dist,park,checkpoints,intervening};
 }
 // A Bay destination says nothing about which park a vessel will pass.
 // Project only on this channel, relative to the park in the chosen direction.
 function passage(ship,spot,now){
  if(!W || !ship || !spot || !Array.isArray(ship.point))return {kind:'unknown'};
  const fix=geo.locate(ship.point);
  if(!fix || fix.offset>.24)return {kind:'unknown'};
  const report={seen:ship.seen,speedKnots:ship.speed,course:ship.course};
  const pair=ship.comparison;
  const direction=ship.direction==='upriver'?1:-1;
  return W.project(report,{
   status:spot.status, distanceKm:spot.dist*L.KM_PER_MILE, maxKnots:16,
   conflict:ship.motionConflict,
   progressKnots:pair ? direction*pair.deltaKm*60/(1.852*pair.minutes) : null
  },now);
 }
 function archive(sample){
  if(!sample||!Array.isArray(sample.fixes)||sample.fixes.length>5000||!/^\d{9}$/.test(sample.mmsi))throw Error('Invalid archived track');
  const events=[],counts=new Map(),points=[];let last=null,accepted=0,lastTime=-Infinity;
  for(const f of sample.fixes){const t=stamp(f);if(Number.isFinite(t))counts.set(t,(counts.get(t)||0)+1);}
  for(const f of sample.fixes){
   const t=stamp(f),loc=valid(f.point)?geo.locate(f.point):null;
   if(!Number.isFinite(t)||!loc||loc.offset>.24){last=null;continue;}
   if(t<=lastTime||counts.get(t)!==1){last=null;continue;}lastTime=t;accepted++;points.push({t,mile:m.mileFromKm(loc.km),point:f.point});
   const b={t,km:loc.km},gap=last?(t-last.t)/MIN:0,delta=last?b.km-last.km:0,knots=gap?Math.abs(delta)*60/(1.852*gap):Infinity;
   if(last&&gap>=.5&&gap<=4&&knots>=.7&&knots<=16){
    for(const gate of (delta>0?gates:[...gates].reverse())){if((last.km-gate.km)*(b.km-gate.km)<0){events.push({id:gate.id,name:gate.name,kind:gate.kind,direction:delta>0?'upriver':'downriver',start:last.t,end:t});}}
   }last=b;
  }
  const elapsed=[];for(let i=1;i<events.length;i++){const from=events[i-1],to=events[i];if(from.direction===to.direction&&from.id!==to.id&&from.end<=to.start)elapsed.push({from:from.name,to:to.name,min:(to.start-from.end)/MIN,max:(to.end-from.start)/MIN});}
  return {events,elapsed,accepted,points};
 }
 return Object.freeze({read,target,passage,archive,parks,endMile:m.endMile});
}
return Object.freeze({create});
});