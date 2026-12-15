'use strict';
// Offline challenger: split calendar years, hold out every test MMSI.
// Crossing probability is partially identified under censoring, not a live forecast.
const P=require('./saginaw-arrival-research.cjs');
const MIN=60000, TRAIN=30, TEST=30;
const year=s=>new Date(s.issue).getUTCFullYear();
const q=P.quantile;
function bounds(rows){
 const n=rows.length,yes=rows.filter(s=>s.outcome==='crossed').length,unknown=rows.filter(s=>s.outcome==='right-censored').length;
 return {n,observedCrossings:yes,censored:unknown,lower:n?yes/n:null,upper:n?(yes+unknown)/n:null};
}
function metric(){return {n:0,covered:0,width:0,absoluteError:0,baselineError:0};}
function score(m,s,lo,hi,point){
 const actual=(s.lower+s.upper)/2;m.n++;m.covered+=Number(lo<=s.lower&&hi>=s.upper);m.width+=hi-lo;m.absoluteError+=Math.abs(point-actual);m.baselineError+=Math.abs(s.baselineMinutes-actual);
}
function finish(m){return {n:m.n,fullBracketCoverage:m.n?m.covered/m.n:null,meanWidthMinutes:m.n?m.width/m.n:null,mae:m.n?m.absoluteError/m.n:null,constantSpeedMAE:m.n?m.baselineError/m.n:null};}
function evaluateSamples(all,holdoutYear=2025){
 const tests=all.filter(s=>year(s)===holdoutYear),by=new Map();
 for(const s of tests){if(!by.has(s.key))by.set(s.key,[]);by.get(s.key).push(s);}
 const report=[];
 for(const [key,ss] of by){
  const fixed=metric(),ratio=metric(),prob={n:0,lowerError:0,upperError:0,meanWidth:0};
  let eligible=0,abstained=0,probCensored=0;
  for(const s of ss){
   // Same target, direction and exact origin for primary descriptive comparison;
   // pooled residual model learns travel-time multiplier across origins.
   // Only earlier seasons and outcome observations completed before issue.
   const train=all.filter(t=>year(t)<holdoutYear&&t.mmsi!==s.mmsi&&t.day!==s.day&&t.issue+Math.max(t.followMinutes??0,t.upper??0)*MIN<s.issue&&t.target===s.target&&t.direction===s.direction);
   const exact=train.filter(t=>t.key===key),b=bounds(exact);
   if(b.n>=TRAIN&&new Set(exact.map(t=>t.mmsi)).size>=5&&new Set(exact.map(t=>t.day)).size>=10){
    if(s.outcome==='right-censored')probCensored++;
    else{const y=Number(s.outcome==='crossed');prob.n++;prob.lowerError+=Math.min((b.lower-y)**2,(b.upper-y)**2);prob.upperError+=Math.max((b.lower-y)**2,(b.upper-y)**2);prob.meanWidth+=b.upper-b.lower;}
   }
   if(s.outcome!=='crossed'||!Number.isFinite(s.baselineMinutes)||s.baselineMinutes<=0)continue;
   const x=exact.filter(t=>t.outcome==='crossed'&&Number.isFinite(t.baselineMinutes)&&t.baselineMinutes>0);
   const pool=train.filter(t=>t.outcome==='crossed'&&Number.isFinite(t.baselineMinutes)&&t.baselineMinutes>0&&t.baselineMinutes/s.baselineMinutes>=.5&&t.baselineMinutes/s.baselineMinutes<=2);
   const ok=a=>a.length>=TRAIN&&new Set(a.map(t=>t.mmsi)).size>=5&&new Set(a.map(t=>t.day)).size>=10;
   if(!ok(x)||!ok(pool)){abstained++;continue;}
   eligible++;
   score(fixed,s,q(x.map(t=>t.lower),.05),q(x.map(t=>t.upper),.95),q(x.map(t=>(t.lower+t.upper)/2),.5));
   const scale=s.baselineMinutes;
   score(ratio,s,q(pool.map(t=>t.lower/t.baselineMinutes),.05)*scale,q(pool.map(t=>t.upper/t.baselineMinutes),.95)*scale,q(pool.map(t=>(t.lower+t.upper)/2/t.baselineMinutes),.5)*scale);
  }
  const a=finish(fixed),b=finish(ratio);
  report.push({key,holdoutYear,holdoutOpportunities:ss.length,holdoutBounds:bounds(ss),eligible,abstained,exactEmpirical:a,pooledResidual:b,probabilityBoundsValidation:{n:prob.n,censoredHoldoutsExcluded:probCensored,meanBrierLower:prob.n?prob.lowerError/prob.n:null,meanBrierUpper:prob.n?prob.upperError/prob.n:null,meanBoundWidth:prob.n?prob.meanWidth/prob.n:null},minimumTest:TEST,forecastEnabled:false,reason:eligible<TEST?'insufficient independent held-out crossings':'offline evidence only; prospective calibration and rights review required'});
 }
 return {kind:'MULTI_SEASON_OFFLINE_CHALLENGER',holdoutYear,trainingYears:[...new Set(all.map(year).filter(y=>y<holdoutYear))].sort(),opportunities:all.length,cohorts:report,forecastEnabled:false};
}
function evaluate(rows,holdoutYear){return evaluateSamples(P.samples(rows),holdoutYear);}
module.exports={bounds,evaluateSamples,evaluate};
