'use strict';
// Reviewed snapshot only; no positive route encounter or clearance is inferred.
const SNAPSHOT='2026-11-30';
const normalize=s=>typeof s==='string'?s.toLowerCase().replace(/[^a-z0-9]/g,''):'';
const dir=s=>({eastbound:'east',westbound:'west',northbound:'north',southbound:'south',both:'both',east:'east',west:'west',north:'north',south:'south'})[normalize(s)]??'unknown';
function meters(a,b){
 const y=(b[1]-a[1])*111195,x=(b[0]-a[0])*111195*Math.cos((a[1]+b[1])/2*Math.PI/180);
 return Math.hypot(x,y);
}
function candidatePairs(records){
 const result=[];
 for(let i=0;i<records.length;i++)for(let j=i+1;j<records.length;j++){
  const a=records[i],b=records[j],m=meters(a.point,b.point),same=!!normalize(a.name)&&normalize(a.name)===normalize(b.name);
  if(m>100&&!(same&&m<=2500))continue;
  if(a.source===b.source&&m>100)continue;
  const roleConflict=!!a.name&&!!b.name&&!same;
  result.push({a:a.recordId,b:b.recordId,aName:a.name,bName:b.name,distanceM:Math.round(m),crossLayer:a.source!==b.source,
    disposition:roleConflict?'distinct-or-unresolved-roles':same?'possible-duplicate':'co-located-identity-unresolved',merged:false});
 }
 return result;
}
function validDate(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;}
function schedule(s,date){
 if(!validDate(date))throw Error('Invalid date');
 const f=s.facts||{};
 if(s.source==='ID-stations'){
  const yr=date.slice(0,4),flag=f['Open'+yr];
  if(flag==='No')return 'not-listed-operating-this-year';
  const a=f.Opening_Date,b=f.Closing_Date;
  if(flag!=='Yes'||!validDate(a)||!validDate(b)||a>b||!a.startsWith(yr)||!b.startsWith(yr))return 'schedule-unverified';
  return date<a||date>b?'outside-published-season':'in-published-season-hours-unverified';
 }
 if(date!==SNAPSHOT)return 'schedule-unverified';
 if(s.source==='MT-layer-17')return 'closed-layer-identity-unverified';
 if(s.source==='MT-layer-18'&&/closed for the season/i.test(f.HOURSDAYS||''))return 'closed-for-season';
 if(s.source==='MT-layer-19'&&String(f.YEAR||'')!=='2026')return 'stale-or-undated-partner-record';
 return 'schedule-unverified';
}
function reconcile(s,route,date){
 const f=s.facts||{},n=normalize(s.name);
 const routeDirection=route==='I90-east'?'east':route==='I90-west'?'west':'unknown';
 const stationDirection=dir(f.DIRECTION);
 const directionEvidence=routeDirection==='unknown'||stationDirection==='unknown'?'unknown':stationDirection==='both'||stationDirection===routeDirection?'direction-consistent-corridor-only':'opposite-direction-candidate';
 let access='entrance-unverified';
 if(date===SNAPSHOT&&s.source==='ID-stations'&&n==='huetter'&&routeDirection==='west')access='westbound-rest-area-closure; inspection entrance unresolved';
 const season=schedule(s,date);
 return {routeDirection,stationDirection,directionEvidence,access,season,disposition:'withheld',routeAccepted:false};
}
// Closed-layer association is a snapshot presentation grouping, not a persistent
// cross-layer identity proof. Match only the exact source-local ID AND coordinates,
// require exactly one named base record, retain both records and their facts.
function inventory(records){
 const base=records.filter(r=>r.source!=='MT-layer-17');
 const groups=base.map(r=>({id:r.recordId,name:r.name,sourceRecords:[r],closureOverlay:'not-established'}));
 const unresolved=[];
 for(const overlay of records.filter(r=>r.source==='MT-layer-17')){
  const id=overlay.recordId.split(':').at(-1);
  const matches=groups.filter(g=>{
   const b=g.sourceRecords[0];
   return ['MT-layer-18','MT-layer-19'].includes(b.source)&&b.name&&
    b.recordId.split(':').at(-1)===id&&b.point[0]===overlay.point[0]&&b.point[1]===overlay.point[1];
  });
  if(matches.length!==1){unresolved.push(overlay.recordId);continue;}
  matches[0].sourceRecords.push(overlay);
  matches[0].closureOverlay='exact-id-and-point-association; not durable identity';
 }
 const associations=groups.reduce((n,g)=>n+g.sourceRecords.length-1,0);
 return {rawCount:records.length,workingServiceRecords:groups.length+unresolved.length,
  overlayAssociations:associations,unresolvedOverlays:unresolved,
  physicalEntranceCount:null,identityAcceptance:false,
  groups:groups.filter(g=>g.sourceRecords.length>1).map(g=>({id:g.id,name:g.name,
   records:g.sourceRecords.map(r=>r.recordId),closureOverlay:g.closureOverlay}))};
}
module.exports={candidatePairs,schedule,reconcile,meters,inventory};
