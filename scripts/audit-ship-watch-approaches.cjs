#!/usr/bin/env node
'use strict';
// Read-only retrospective inventory and paired comparison using existing exact
// archive excerpts. No new live observations, no synthetic field outcomes.
const fs=require('node:fs'),path=require('node:path');
const {saginawRoute,recordedPair}=require('../lib/ship-watch-approach-research.cjs');
const bridge=require('../public/assets/mackinac-ship-window');
const {distanceNm}=require('../lib/duluth-canal');
const {trackSegments}=require('../lib/vessel-passage-intelligence.cjs');
const read=(root,p)=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const MIN=60000;
const round=x=>Math.round(x*10)/10;
function audit(root=path.resolve(__dirname,'..')){
  const sag=read(root,'public/saginaw-river-ship-watch/replays.json');
  const geometry=read(root,'public/saginaw-river-ship-watch/corridor.json');
  const route=saginawRoute(geometry);
  const saginaw=sag.samples.map(s=>{
    const points=s.fixes.map(f=>({seen:f.seen,lat:f.point[0],lon:f.point[1]}));
    const integrity=trackSegments(points);
    const observed=s.crossing&&{start:Date.parse(s.crossing.firstFix.seen),end:Date.parse(s.crossing.secondFix.seen)};
    let candidate=null;
    // Earliest qualifying pair before the observed crossing, not the most
    // accurate pair chosen after looking at the outcome.
    if(observed)for(let i=1;i<points.length;i++){
      if(Date.parse(points[i].seen)>=observed.start)break;
      const c=recordedPair(route,points[i-1],points[i],'wenonah');
      if(c&&c.dir===(s.crossing.direction==='upstream'?1:-1)){candidate=c;break;}
    }
    return {name:s.vessel.name,observations:integrity.uniqueFixes,continuousSegments:integrity.segments.length,
      crossingBracket:observed?{start:new Date(observed.start).toISOString(),end:new Date(observed.end).toISOString()}:null,
      candidate:candidate?{issue:new Date(candidate.seen).toISOString(),distanceNm:round(candidate.channelNm),
        leadToObservedBracketMinutes:[round((observed.start-candidate.seen)/MIN),round((observed.end-candidate.seen)/MIN)],
        extrapolatedMidpoint:new Date(candidate.window.midpoint).toISOString(),
        fullBracketContained:candidate.window.start<=observed.start&&candidate.window.end>=observed.end}:null,
      reportedCourseAvailable:false,unknownOutcome:!observed,
      caveat:'Retrospective known crossing selection; not a classifier denominator or verified ETA.'};
  });
  const mqt=read(root,'public/marquette-ore-dock/replay-2025.json');
  const ref={lat:46.579116,lon:-87.387560};
  const marquette=mqt.days.flatMap(d=>d.vessels.map(v=>{
    const valid=v.points.filter(p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite));
    const positions=valid.map(p=>({seen:new Date(p[0]*1000).toISOString(),lat:p[1],lon:p[2]}));
    const intact=trackSegments(positions),dist=positions.map(p=>distanceNm(p,ref));
    return {name:v.name,date:d.utcDay,observations:intact.uniqueFixes,continuousSegments:intact.segments.length,
      maxObservedRadialDistanceNm:round(Math.max(...dist)),minObservedRadialDistanceNm:round(Math.min(...dist)),
      reportedCourseAvailable:false,destinationAvailable:false,reviewedApproachRoute:false,window:null,
      caveat:'Observed local area only; radial distance is not a route and low speed is not loading.'};
  }));
  const mack=read(root,'tests/fixtures/mackinac-noaa-passages.json');
  const mackinac=mack.cases.map(c=>{
    const now=Date.parse(c.current.seen)+MIN;
    const w=bridge.estimate(c.prior,c.current,now);
    const start=Date.parse(c.before.seen),end=Date.parse(c.after.seen);
    return {name:c.name,reportedCourseAvailable:true,source:mack.source,
      localEstimatorWindow:w?{issue:new Date(now).toISOString(),leadToObservedBracketMinutes:[round((start-now)/MIN),round((end-now)/MIN)],
        fullBracketContained:w.start<=start&&w.end>=end}:null,reviewedLongRangeRoute:false,
      caveat:'Existing local gate fixture, not evidence for longer approach horizons.'};
  });
  return {kind:'OFFLINE_OBSERVATION_TIME_REPLAY',saginaw,marquette,mackinac,
    independentFieldAccuracyVerified:false,productionCalibrationAuthorized:false,liveForecastAuthorized:false,
    limits:'Two Saginaw crossings, one unresolved lower-river case, two Marquette local tracks and two existing Mackinac fixture crossings are not a seasonal holdout or verified live receipt-time sample.'};
}
module.exports={audit};
if(require.main===module)console.log(JSON.stringify(audit(),null,2));
