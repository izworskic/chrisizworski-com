'use strict';
// Candidate visit association, separate from strict observed passage and forecast training.
// A speed-bound exclusion is conditional on the mapped route and assumed maximum
// along-channel movement; it is not proof that a vessel did not cross a reference.
const H=require('./saginaw-historical-passage.cjs'), MIN=60000;
const mouth=H.gates.find(g=>g.id==='mouth').km, downtown=H.gates.find(g=>g.id==='park:wenonah').km;
const MAX_KM_PER_MIN=16*1.852/60, MARGIN=.1, MAX_VISIT=72*60*MIN;
function couldTouch(a,b,gate,side){
 if(!a||!b||!Number.isFinite(a.km)||!Number.isFinite(b.km)||!Number.isFinite(a.t)||!Number.isFinite(b.t)||b.t<=a.t)return true;
 const da=side*(a.km-gate),db=side*(b.km-gate);
 if(da<=MARGIN||db<=MARGIN)return true;
 return Math.max(0,da+db-2*MARGIN)<=MAX_KM_PER_MIN*(b.t-a.t)/MIN;
}
function pairTrack(mmsi,segments){
 const fixes=[],events=[],stops=[];
 for(const [index,p] of segments.entries()){
  for(const q of p)fixes.push({...q,segment:index});
  const a=H.analyzeSegment(p);
  for(const e of a.crossings)events.push({...e,segment:index});
  for(const s of a.stops)stops.push(s);
 }
 const candidates=[],censored={left:0,right:0,supersededEntry:0,overHorizon:0};
 let entry=null;
 for(const e of events.filter(e=>e.id==='mouth')){
  if(e.direction==='inbound'){if(entry)censored.supersededEntry++;entry=e;continue;}
  if(!entry){censored.left++;continue;}
  const start=entry;entry=null;
  if(e.end-start.start>MAX_VISIT){censored.overHorizon++;continue;}
  const observed=fixes.filter(f=>f.t>=start.end&&f.t<=e.start);
  if(!observed.length){censored.overHorizon++;continue;}
  let possibleHiddenExit=false,possibleHiddenDowntown=false,gaps=0,maxGapMinutes=0;
  for(let i=1;i<observed.length;i++){
   const a=observed[i-1],b=observed[i];
   const gap=(b.t-a.t)/MIN;
   if(a.segment!==b.segment){gaps++;maxGapMinutes=Math.max(maxGapMinutes,gap);if(couldTouch(a,b,mouth,1))possibleHiddenExit=true;}
   if(couldTouch(a,b,downtown,-1))possibleHiddenDowntown=true;
  }
  const inside=events.filter(x=>x.start>=start.end&&x.end<=e.start),crossed=inside.some(x=>x.id==='park:wenonah'&&x.direction==='inbound');
  const above=observed.some(x=>x.km>=downtown-MARGIN);
  const targetEvidence=crossed?'observed-downtown-crossing':above?'reported-at-or-above-downtown-reference':possibleHiddenDowntown?'unresolved-target':'no-target-touch-under-speed-bound';
  candidates.push({mmsi,entry:[start.start,start.end],exit:[e.start,e.end],durationBracketMinutes:[(e.start-start.end)/MIN,(e.end-start.start)/MIN],observedFixes:observed.length,gaps,maxGapMinutes,possibleHiddenExit,targetEvidence,association:possibleHiddenExit?'ambiguous-entry-return-association':gaps?'candidate-associated-under-speed-bound':'strict-continuous-candidate',dockAreaEpisodes:stops.filter(s=>s.start>=start.end&&s.end<=e.start).length,forecastEligible:false});
 }
 if(entry)censored.right++;
 return {candidates,censored};
}
function analyze(rows){
 const {tracks}=H.prepare(rows),candidates=[],censored={left:0,right:0,supersededEntry:0,overHorizon:0};
 for(const t of tracks){const result=pairTrack(t.mmsi,t.segments);candidates.push(...result.candidates);for(const k of Object.keys(censored))censored[k]+=result.censored[k];}
 const associations={},targetEvidence={};for(const c of candidates){associations[c.association]=(associations[c.association]||0)+1;targetEvidence[c.targetEvidence]=(targetEvidence[c.targetEvidence]||0)+1;}
 return {kind:'HISTORICAL_CANDIDATE_ASSOCIATIONS_NOT_VERIFIED_VISITS',assumptions:{maxAlongChannelKnots:16,endpointMarginKm:MARGIN,maxPairHours:72},candidates,censored,associations,targetEvidence,forecastEnabled:false};
}
module.exports={analyze,pairTrack,couldTouch};
if(require.main===module){const rows=require('../scripts/read-saginaw-continuous-cohort.cjs').read();console.log(JSON.stringify(analyze(rows),null,2));}
