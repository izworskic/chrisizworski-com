// Position-only interpretation. Neither public NOAA history nor a feed point establishes loading.
export const WATCH_LIMITS = Object.freeze({intervalSec:900, slowKnots:0.5, minimumReports:3, minimumSpanSec:120, minimumOffFaceM:3, maximumOffFaceM:85});
export const ORE_FACE = Object.freeze({start:Object.freeze([46.5806475,-87.3894793]), end:Object.freeze([46.5775844,-87.3856410])});
export const OTHER_FACE = Object.freeze({start:Object.freeze([46.5805625,-87.3895686]), end:Object.freeze([46.5774832,-87.3858330])});
export const PLOT = Object.freeze({minLat:46.5745,maxLat:46.5830,minLon:-87.3930,maxLon:-87.3750});
export const SHORE_VIEW = Object.freeze([46.580989,-87.383867]); // Wikicommons camera point; not a parking coordinate.
export const LABEL = Object.freeze({ore:'Near the northeast dock side', other:'Near the southwest dock side', harbor:'Reported in Upper Harbor', near:'Reported near the harbor approaches', conflict:'Conflicting latest reports — position withheld'});

function local([lat,lon], [baseLat,baseLon]) {
 return [(lon-baseLon)*111195*Math.cos(baseLat*Math.PI/180),(lat-baseLat)*111195];
}
function positionRelative([,lat,lon], face) {
 const [x,y] = local([lat,lon],face.start);
 const [dx,dy] = local(face.end,face.start);
 const len = Math.hypot(dx,dy);
 return {t:(dx*x+dy*y)/(len*len), offset:(dx*y-dy*x)/len};
}
function faceFor(point){
 if(point[3] > WATCH_LIMITS.slowKnots) return null;
 for(const [id,face,sign] of [['ore',ORE_FACE,1],['other',OTHER_FACE,-1]]){
  const {t,offset}=positionRelative(point,face);
  if(t>=0.02 && t<=0.99 && sign*offset>=WATCH_LIMITS.minimumOffFaceM && sign*offset<=WATCH_LIMITS.maximumOffFaceM) return id;
 }
 return null;
}
export function inPlot(lat,lon){
 return lat>=PLOT.minLat && lat<=PLOT.maxLat && lon>=PLOT.minLon && lon<=PLOT.maxLon;
}
export function validPoint(p){
 return Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)&&Number.isInteger(p[0])&&p[0]>0&&p[1]>=46.531&&p[1]<=46.607&&p[2]>=-87.410&&p[2]<=-87.320&&p[3]>=0&&p[3]<=40;
}
export function intervalForTrack(track, start, end){
 if(!Number.isInteger(start)||!Number.isInteger(end)||end-start>=WATCH_LIMITS.intervalSec||end<start||!Array.isArray(track?.points)) return null;
 const timeMap=new Map();
 for(const point of track.points){
  if(!validPoint(point)||point[0]<start||point[0]>end)continue;
  const t=point[0], old=timeMap.get(t);
  if(!timeMap.has(t))timeMap.set(t,point);
  else if(old===null||point.some((x,i)=>x!==old[i]))timeMap.set(t,null);
 }
 // Offline replay retains conflicts that would otherwise be lost to the
 // one-position-per-minute reduction. An ambiguity breaks continuity.
 for(const t of Array.isArray(track.conflicts)?track.conflicts:[]){
  if(Number.isInteger(t)&&t>=start&&t<=end)timeMap.set(t,null);
 }
 const ordered=[...timeMap.entries()].sort((a,b)=>a[0]-b[0]);
 const last=ordered.at(-1);
 if(!last)return null;
 const name=String(track.name||'Unnamed vessel').slice(0,100);
 const identity={
  name,
  shipType:Number.isInteger(track.shipType)&&track.shipType>=1&&track.shipType<=99?track.shipType:null,
  lengthMeters:Number.isInteger(track.lengthMeters)&&track.lengthMeters>0&&track.lengthMeters<=500?track.lengthMeters:null,
 };
 if(last[1]===null)return {...identity,state:'conflict',label:LABEL.conflict,latest:null,conflictAt:last[0],reports:0};
 const reports=ordered.slice(ordered.findLastIndex(([,p])=>p===null)+1).map(([,p])=>p);
 const latest=last[1];
 let state=inPlot(latest[1],latest[2])?'harbor':'near';
 const side=state==='harbor'&&faceFor(latest);
 if(side){
  // Require the most recent consecutive reports to agree. An older berth position
  // cannot reclassify a vessel since reported away or underway in this interval.
  const confirmed=[];
  for(let i=reports.length-1;i>=0 && faceFor(reports[i])===side;i--)confirmed.push(reports[i]);
  if(confirmed.length>=WATCH_LIMITS.minimumReports && latest[0]-confirmed.at(-1)[0]>=WATCH_LIMITS.minimumSpanSec)state=side;
 }
 return {...identity, state, label:LABEL[state], latest, reports:reports.length};
}
export function frame(day,index){
 if(!day||!Array.isArray(day.vessels)||!Number.isInteger(index)||index<0||index>95||!/^2025-\d{2}-\d{2}$/.test(day.utcDay))return null;
 const midnight=Date.parse(day.utcDay+'T00:00:00Z')/1000;
 if(!Number.isFinite(midnight)||new Date(midnight*1000).toISOString().slice(0,10)!==day.utcDay)return null;
 const start=midnight+index*WATCH_LIMITS.intervalSec, end=start+WATCH_LIMITS.intervalSec-1;
 return {start,end,ships:day.vessels.map(track=>intervalForTrack(track,start,end)).filter(Boolean)};
}
export function openingFrame(day){
 let first=null;
 // Prefer daytime Eastern examples when available; samples are archived by UTC day.
 for(const i of [...Array.from({length:48},(_,k)=>k+48),...Array.from({length:48},(_,k)=>k)]){
  const s=frame(day,i)?.ships||[];
  if(s.some(v=>v.state==='ore'))return i;
  if(first===null&&s.some(v=>v.state!=='near'))first=i;
 }
 return first??0;
}
