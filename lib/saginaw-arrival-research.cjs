'use strict';
// Offline research only. No live prediction authorization.
// Issue time is the first report confirming an origin crossing; no later feature
// (destination, dwell, terminal, reversal or target crossing) is available then.
const H=require('./saginaw-historical-passage.cjs');
const MIN=60000, HORIZON=360, MIN_TRAIN=30, MIN_TEST=30;
const targets=new Set(['park:smith','park:wenonah','park:veterans']);
const gateById=new Map(H.gates.map(g=>[g.id,g]));
const day=t=>new Date(t).toISOString().slice(0,10);
function samples(rows){
 const {tracks}=H.prepare(rows),out=[];
 for(const {mmsi,segments} of tracks)for(const p of segments){
  const ev=H.events(p), used=new Set();
  for(const a of ev){
   const issue=a.end, origin=gateById.get(a.id), q=p[a.toFix], prev=p[a.fromFix];
   if(!origin||!q||!prev)continue;
   const speed=Math.abs(q.km-prev.km)*60/(1.852*((q.t-prev.t)/MIN));
   for(const target of targets){
    const dest=gateById.get(target),delta=dest.km-q.km;
    if(a.id===target||Math.abs(delta)<.05||Math.sign(delta)!==(a.direction==='inbound'?1:-1))continue;
    const key=[a.id,target,a.direction].join('|');
    if(used.has(key))continue;used.add(key);
    // Only strict, subsequent observed brackets; no interpolation across gaps.
    const e=ev.find(b=>b.id===target&&b.direction===a.direction&&b.start>=issue&&b.end<=issue+HORIZON*MIN);
    const reversal=H.reversals(p.slice(a.toFix)).find(t=>t.confirmedBy<=issue+HORIZON*MIN);
    const reaches=e&&(!reversal||e.end<=reversal.firstExtreme);
    const follow=Math.min(HORIZON,(p.at(-1).t-issue)/MIN);
    const outcome=reaches?'crossed':reversal?'observed-reversal':follow>=HORIZON?'observed-horizon-no-crossing':'right-censored';
    out.push({mmsi,day:day(issue),issue,key,origin:a.id,target,direction:a.direction,distanceKm:Math.abs(delta),speedKnots:speed,baselineMinutes:speed>0?Math.abs(delta)/1.852/speed*60:null,outcome,followMinutes:follow,lower:reaches?(e.start-issue)/MIN:null,upper:reaches?(e.end-issue)/MIN:null});
   }
  }
 }
 return out.sort((a,b)=>a.issue-b.issue);
}
function quantile(xs,q){const a=[...xs].sort((a,b)=>a-b);return a[Math.max(0,Math.min(a.length-1,Math.ceil(q*a.length)-1))];}
function evaluate(rows){
 const all=samples(rows),by=new Map();
 for(const s of all){if(!by.has(s.key))by.set(s.key,[]);by.get(s.key).push(s);}
 const cohorts=[];
 for(const [key,ss] of by){
  let evaluated=0,covered=0,width=0,modelError=0,baselineError=0,baselineN=0;
  const crossed=ss.filter(x=>x.outcome==='crossed'), outcomes={};
  for(const s of ss)outcomes[s.outcome]=(outcomes[s.outcome]||0)+1;
  for(const test of crossed){
   // Forward-only, disjoint MMSI and UTC issue date. A vessel/day never leaks
   // into the training set for its own test. Only outcomes completed before issue.
   const train=crossed.filter(x=>x.mmsi!==test.mmsi&&x.day!==test.day&&x.issue+x.upper*MIN<test.issue);
   if(train.length<MIN_TRAIN||new Set(train.map(x=>x.mmsi)).size<5||new Set(train.map(x=>x.day)).size<5)continue;
   const lo=quantile(train.map(x=>x.lower),.05),hi=quantile(train.map(x=>x.upper),.95),mid=quantile(train.map(x=>(x.lower+x.upper)/2),.5),actual=(test.lower+test.upper)/2;
   evaluated++;covered+=Number(lo<=test.lower&&hi>=test.upper);width+=hi-lo;modelError+=Math.abs(mid-actual);
   if(Number.isFinite(test.baselineMinutes)){baselineN++;baselineError+=Math.abs(test.baselineMinutes-actual);}
  }
  cohorts.push({key,opportunities:ss.length,outcomes,conditionalCrossings:crossed.length,distinctVessels:new Set(crossed.map(x=>x.mmsi)).size,distinctDays:new Set(crossed.map(x=>x.day)).size,evaluated,fullBracketCoverage:evaluated?covered/evaluated:null,meanWidthMinutes:evaluated?width/evaluated:null,medianModelMAE:evaluated?modelError/evaluated:null,distanceSpeedMAE:baselineN?baselineError/baselineN:null,baselineN,minimumTest:MIN_TEST,forecastEnabled:false,reason:evaluated<MIN_TEST?'insufficient forward disjoint holdouts':'research only; no prospective activation or probability validation'});
 }
 return {schema:1,kind:'OFFLINE_CONDITIONAL_CROSSING_RESEARCH',horizonMinutes:HORIZON,minimumTraining:MIN_TRAIN,minimumTest:MIN_TEST,opportunities:all.length,cohorts,forecastEnabled:false};
}
module.exports={samples,evaluate,quantile};
