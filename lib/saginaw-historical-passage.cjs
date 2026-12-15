'use strict';
// Historical evidence only. No live feed, inferred berth, bridge opening, or ETA.
const G=require('../public/saginaw-river-ship-watch/corridor.json'),E=require('../public/assets/saginaw-ship-evidence'),L=require('../public/assets/saginaw-river-line');
const geo=E.corridor(G),line=L.model(G),MIN=60000,MOUTH=.6*L.KM_PER_MILE-L.CHANNEL_START_KM;
const gates=[{id:'mouth',name:'Lower river reference mile 0.6',km:MOUTH},...line.bridges.map(x=>({id:'bridge:'+x.id,name:x.name,km:x.mile*L.KM_PER_MILE-L.CHANNEL_START_KM})),...line.parks.map(x=>({id:'park:'+x.id,name:x.name,km:geo.locate(x.point).km}))].sort((a,b)=>a.km-b.km);
const wen=gates.find(x=>x.id==='park:wenonah').km;
const docks=G.docks.map(d=>({...d,km:geo.locate(d.point).km}));
const dist=(p,q)=>Math.hypot((p[0]-q[0])*111.19,(p[1]-q[1])*80.57);
const valid=p=>p&&/^\d{9}$/.test(String(p.mmsi))&&Number.isSafeInteger(p.t)&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
const cargo=p=>Number.isInteger(p.type)&&p.type>=70&&p.type<=89;
function prepare(rows){
 const by=new Map(),stats={input:rows.length,invalid:0,duplicate:0,conflict:0,offChannel:0,otherType:0};
 for(const p of rows){if(!valid(p)){stats.invalid++;continue;}const k=String(p.mmsi);if(!by.has(k))by.set(k,new Map());const b=by.get(k),old=b.get(p.t);
  if(old){stats.duplicate++;if(old.row.lat!==p.lat||old.row.lon!==p.lon||old.row.type!==p.type||old.row.sog!==p.sog)old.conflict=true;}else b.set(p.t,{row:p,conflict:false});
 }
 const tracks=[];
 for(const [mmsi,map] of by){let segment=[],segments=[];const flush=()=>{if(segment.length)segments.push(segment);segment=[];};
  for(const x of [...map.values()].sort((a,b)=>a.row.t-b.row.t)){const p=x.row,loc=geo.locate([p.lat,p.lon]);if(x.conflict||!cargo(p)||!loc||loc.offset>.24){if(x.conflict)stats.conflict++;else if(!cargo(p))stats.otherType++;else stats.offChannel++;flush();continue;}
   const q={...p,km:loc.km};const old=segment.at(-1);if(old){const gap=(q.t-old.t)/MIN,knots=Math.abs(q.km-old.km)*60/(1.852*gap);if(gap>4||gap<=0||knots>16)flush();}
   segment.push(q);
  }flush();tracks.push({mmsi,segments});
 }return {tracks,stats};
}
function stopEpisodes(points){
 const out=[];let i=0;
 while(i<points.length){const p=points[i],near=docks.map(d=>({d,km:dist([p.lat,p.lon],d.point)})).sort((a,b)=>a.km-b.km);const d=near[0];if(!d||d.km>.13||near[1]?.km-d.km<.035||!(Number.isFinite(p.sog)&&p.sog>=0&&p.sog<=.5)){i++;continue;}
  let j=i+1;while(j<points.length){const q=points[j];const n=docks.map(x=>({d:x,km:dist([q.lat,q.lon],x.point)})).sort((a,b)=>a.km-b.km);if(n[0]?.d.usaceDock!==d.d.usaceDock||n[0].km>.13||n[1]?.km-n[0].km<.035||dist([p.lat,p.lon],[q.lat,q.lon])>.075||!Number.isFinite(q.sog)||q.sog<0||q.sog>.5)break;j++;}
  const end=points[j-1];if(j-i>=4&&end.t-p.t>=10*MIN)out.push({dock:d.d.name,dockId:d.d.usaceDock,start:p.t,end:end.t,minutes:(end.t-p.t)/MIN,observations:j-i,label:'observed-low-speed-dock-area-not-confirmed-berth'});
  i=j;
 }return out;
}
function dwellEpisodes(points){
 const out=[];let i=0;
 while(i<points.length){
  const p=points[i];let j=i+1;
  while(j<points.length&&dist([p.lat,p.lon],[points[j].lat,points[j].lon])<=.075&&points[j].t-points[j-1].t<=4*MIN)j++;
  const end=points[j-1];
  if(j-i>=4&&end.t-p.t>=10*MIN){
   const validSpeed=points.slice(i,j).filter(q=>Number.isFinite(q.sog)&&q.sog>=0&&q.sog<102.2);
   out.push({start:p.t,end:end.t,minutes:(end.t-p.t)/MIN,observations:j-i,referenceMile:line.mileFromKm(p.km),lowSpeedReports:validSpeed.filter(q=>q.sog<=.5).length,speedReports:validSpeed.length,label:'observed-low-displacement-not-confirmed-berth'});
  }
  i=j;
 }return out;
}
function events(points){
 const out=[];for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dt=(b.t-a.t)/MIN,delta=b.km-a.km,kn=Math.abs(delta)*60/(1.852*dt);if(dt<.5||dt>4||kn<.7||kn>16)continue;
  for(const g of delta>0?gates:[...gates].reverse())if((a.km-g.km)*(b.km-g.km)<0)out.push({id:g.id,name:g.name,direction:delta>0?'inbound':'outbound',start:a.t,end:b.t,fromFix:i-1,toFix:i});
 }return out;
}
function reversals(points){
 if(!points.length)return [];let anchor=points[0],extreme=anchor,dir=0;const out=[];
 for(const p of points.slice(1)){if(!dir){if(Math.abs(p.km-anchor.km)>=.25){dir=Math.sign(p.km-anchor.km);extreme=p;}continue;}
  if(dir*(p.km-extreme.km)>0)extreme=p;
  else if(dir*(extreme.km-p.km)>=.25){out.push({firstExtreme:extreme.t,confirmedBy:p.t,from:dir>0?'inbound':'outbound',to:dir>0?'outbound':'inbound',label:'observed-chainage-reversal'});dir=-dir;anchor=extreme;extreme=p;}
 }return out;
}
function analyzeSegment(points){
 const crossings=events(points),stops=stopEpisodes(points),dwells=dwellEpisodes(points),turns=reversals(points),intervals=[],visits=[];
 for(let i=1;i<crossings.length;i++){const a=crossings[i-1],b=crossings[i];if(a.id===b.id||a.direction!==b.direction||a.end>b.start||turns.some(t=>t.firstExtreme>=a.start&&t.firstExtreme<=b.end))continue;
  intervals.push({from:a.id,to:b.id,direction:a.direction,start:a.start,end:b.end,minMinutes:(b.start-a.end)/MIN,maxMinutes:(b.end-a.start)/MIN,observedDockAreaStop:stops.some(s=>s.start>=a.start&&s.end<=b.end),observedDwell:dwells.some(s=>s.start>=a.end&&s.end<=b.start)});
 }
 let entry=null;for(const e of crossings){if(e.id!=='mouth')continue;if(e.direction==='inbound'){entry=e;continue;}if(!entry)continue;
  const inside=crossings.filter(c=>c.start>=entry.start&&c.end<=e.end);
  const p=points.slice(entry.fromFix,e.toFix+1),downtown=inside.some(c=>c.id==='park:wenonah'&&c.direction==='inbound');
  const below=p.every(x=>x.km<wen-.025),localStops=stops.filter(s=>s.start>=entry.start&&s.end<=e.end);
  visits.push({start:entry.start,end:e.end,outcome:downtown?'observed-downtown-inbound':below?'observed-return-below-downtown':'unresolved-downtown',dockAreaStops:localStops.length,reversals:turns.filter(t=>t.firstExtreme>=entry.start&&t.confirmedBy<=e.end).length});entry=null;
 }
 return {fixes:points.length,crossings,stops,dwells,turns,intervals,visits,first:points[0]?.t,last:points.at(-1)?.t,minMile:points.length?line.mileFromKm(Math.min(...points.map(p=>p.km))):null,maxMile:points.length?line.mileFromKm(Math.max(...points.map(p=>p.km))):null};
}
function summarize(rows,provenance){
 const {tracks,stats}=prepare(rows),segments=[],pairs=new Map(),outcomes={observedDowntownInbound:0,observedReturnBelowDowntown:0,unresolvedDowntown:0},crossingCounts={};
 for(const t of tracks)for(const p of t.segments){const a=analyzeSegment(p);segments.push({mmsi:t.mmsi,...a});for(const e of a.crossings){const k=e.id+'|'+e.direction;crossingCounts[k]=(crossingCounts[k]||0)+1;}for(const x of a.visits)outcomes[x.outcome==='observed-downtown-inbound'?'observedDowntownInbound':x.outcome==='observed-return-below-downtown'?'observedReturnBelowDowntown':'unresolvedDowntown']++;
  for(const x of a.intervals){const k=x.from+'|'+x.to+'|'+x.direction+'|'+x.observedDockAreaStop+'|'+x.observedDwell;if(!pairs.has(k))pairs.set(k,{from:x.from,to:x.to,direction:x.direction,observedDockAreaStop:x.observedDockAreaStop,observedDwell:x.observedDwell,rows:[]});pairs.get(k).rows.push({...x,mmsi:t.mmsi});}
 }
 const quant=(xs,q)=>{const n=(xs.length-1)*q,i=Math.floor(n);return xs[i]+(xs[Math.ceil(n)]-xs[i])*(n-i);};
 const summaries=[...pairs.values()].map(({rows,...p})=>{const lower=rows.map(x=>x.minMinutes).sort((a,b)=>a-b),upper=rows.map(x=>x.maxMinutes).sort((a,b)=>a-b);return {...p,samples:rows.length,distinctVessels:new Set(rows.map(x=>x.mmsi)).size,distinctDays:new Set(rows.map(x=>new Date(x.start).toISOString().slice(0,10))).size,medianBracket:[quant(lower,.5),quant(upper,.5)],p10ToP90Bracket:[quant(lower,.1),quant(upper,.9)]};});
 const withCrossing=segments.filter(s=>s.crossings.length);
 return {schema:1,kind:'HISTORICAL_DESCRIPTIVE_NOT_FORECAST',provenance,stats,summary:{distinctVessels:new Set(segments.map(s=>s.mmsi)).size,qualifiedFixes:segments.reduce((n,s)=>n+s.fixes,0),segments:segments.length,crossingSegments:withCrossing.length,crossings:segments.reduce((n,s)=>n+s.crossings.length,0),stopEpisodes:segments.reduce((n,s)=>n+s.stops.length,0),dwellEpisodes:segments.reduce((n,s)=>n+s.dwells.length,0),segmentsWithObservedDowntown:segments.filter(s=>s.crossings.some(x=>x.id==='park:wenonah')).length,segmentsObservedOnlyBelowDowntown:segments.filter(s=>s.maxMile<line.parks.find(x=>x.id==='wenonah').mile).length,reversals:segments.reduce((n,s)=>n+s.turns.length,0),segmentsWithoutClosedVisit:segments.filter(s=>!s.visits.length).length,closedObservedVisits:outcomes,crossingCounts,pairs:summaries},segments,forecastEnabled:false};
}
module.exports={prepare,events,stopEpisodes,dwellEpisodes,reversals,analyzeSegment,summarize,gates};
