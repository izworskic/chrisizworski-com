#!/usr/bin/env node
'use strict';
// Offline only. This accepts issue-time evidence and independently reviewed outcomes.
// Do not collect data here or derive outcome labels from the model.
const fs=require('node:fs'),crypto=require('node:crypto');
const W=require('../public/assets/mackinac-ship-window'),A=require('../lib/ais-movement');
const {bounds}=require('./benchmark-great-lakes-passage.cjs');
const MIN=60000,MAX_HORIZON=60*MIN;
const expect=(x,m)=>{if(!x)throw Error(m);},time=s=>{const t=A.utcMs(s);expect(Number.isFinite(t),'Invalid explicit timestamp');return t;};
function summarize(rows){
 const matched=rows.filter(r=>r.error),mean=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
 const negatives=rows.filter(r=>r.outcome==='independent-nonpassage');
 return {opportunities:rows.length,issued:rows.filter(r=>r.estimate).length,abstained:rows.filter(r=>!r.estimate).length,
  unresolved:rows.filter(r=>r.outcome==='unresolved').length,confirmedCrossings:rows.filter(r=>r.outcome==='confirmed-crossing-bracket').length,
  confirmedButAbstained:rows.filter(r=>!r.estimate&&r.outcome==='confirmed-crossing-bracket').length,
  pairedScored:matched.length,fullBracketCoverage:matched.length?matched.filter(r=>r.coverage==='contained').length/matched.length:null,
  possibleBracketCoverage:matched.length?matched.filter(r=>r.coverage!=='disjoint').length/matched.length:null,
  meanWidthMinutes:mean(matched.map(r=>r.widthMinutes)),modelMaeLowerMinutes:mean(matched.map(r=>r.error.model[0])),
  modelMaeUpperMinutes:mean(matched.map(r=>r.error.model[1])),baselineMaeLowerMinutes:mean(matched.map(r=>r.error.baseline[0])),
  baselineMaeUpperMinutes:mean(matched.map(r=>r.error.baseline[1])),independentlyLabeledNonpassages:negatives.length,
  falsePositiveRateOnLabeledNegatives:negatives.length?negatives.filter(r=>r.estimate).length/negatives.length:null};
}
function replay(doc){
 expect(doc?.schemaVersion===1&&['synthetic','historical-review','prospective-review'].includes(doc.kind),'Unsupported dataset');
 expect(typeof doc.modelCommit==='string'&&/^[0-9a-f]{40}$/.test(doc.modelCommit),'Frozen model commit required');
 expect(doc.source&&typeof doc.source.url==='string'&&doc.source.url.startsWith('https://')&&typeof doc.source.review==='string'&&doc.source.review.trim(),'Dataset provenance required');
 expect(Array.isArray(doc.issues)&&doc.issues.length>0&&doc.issues.length<=10000,'Invalid opportunities');
 const frozen=time(doc.modelFrozenAt),ids=new Set(),events=new Set(),rows=[];
 for(const x of doc.issues){
  expect(typeof x.id==='string'&&x.id&&!ids.has(x.id),'Duplicate/missing opportunity ID');ids.add(x.id);
  expect(typeof x.eventId==='string'&&x.eventId&&!events.has(x.eventId),'Duplicate/missing passage opportunity');events.add(x.eventId);
  const issue=time(x.issuedAt),available=time(x.availableAt),current=time(x.current?.seen);
  expect(doc.kind!=='prospective-review'||issue>=frozen,'Prospective issue predates frozen model');
  expect(current<=available&&available<=issue,'Observation availability not established at issue');
  expect(!x.prior||time(x.prior.seen)<=current,'Future prior observation leaked');
  const o=x.outcome;expect(o&&['confirmed-crossing-bracket','independent-nonpassage','unresolved'].includes(o.kind),'Missing outcome status');
  const result={id:x.id,outcome:o.kind,estimate:false};let lo,hi;
  if(o.kind!=='unresolved'){
   expect(typeof o.evidenceRef==='string'&&o.evidenceRef.trim()&&o.method==='independently-reviewed-crossing','Independent evidence required');
   if(o.kind==='confirmed-crossing-bracket'){lo=time(o.start);hi=time(o.end);expect(issue<lo&&lo<=hi&&hi-lo<=5*MIN&&hi<=issue+MAX_HORIZON,'Invalid future bracket');}
   else expect(time(o.observedThrough)>=issue+MAX_HORIZON,'Nonpassage must be independently observed through 60-minute horizon');
  }
  const c=W.estimate(x.prior,x.current,issue);
  if(c){
   expect(c.start<=c.midpoint&&c.midpoint<=c.end&&issue<=c.start&&c.end<=issue+MAX_HORIZON,'Unsupported window horizon');
   const projection=W.project(x.current),alongSpeed=Math.abs(x.current.speedKnots*Math.sin((x.current.course-7)*Math.PI/180));
   expect(alongSpeed>0,'Invalid constant-speed comparator');
   const baseline=current+Math.abs(projection.along)/alongSpeed*3600000;
   result.estimate=true;result.direction=c.direction.startsWith('Eastbound')?'east':'west';result.lead=c.midpoint-issue<=15*MIN?'0-15m':'15m+';
   result.widthMinutes=(c.end-c.start)/MIN;
   if(lo!==undefined){result.error={model:bounds(c.midpoint,lo,hi),baseline:bounds(baseline,lo,hi)};result.coverage=c.start<=lo&&c.end>=hi?'contained':c.end<lo||c.start>hi?'disjoint':'partial';}
  }
  rows.push(result);
 }
 return {schemaVersion:1,kind:'OFFLINE_REVIEW_NOT_LIVE_FORECAST',datasetKind:doc.kind,modelCommit:doc.modelCommit,
  overall:summarize(rows),byDirection:Object.fromEntries(['east','west'].map(d=>[d,summarize(rows.filter(r=>r.direction===d))])),
  byLead:Object.fromEntries(['0-15m','15m+'].map(d=>[d,summarize(rows.filter(r=>r.lead===d))])),
  rows,productionCalibrationAuthorized:false,fieldAccuracyVerified:false};
}
module.exports={replay};
if(require.main===module){const [input,output]=process.argv.slice(2);expect(input&&output&&process.argv.length===4,'Usage: node scripts/benchmark-mackinac-passage.cjs input.json output.json');expect(fs.statSync(input).size<=20*1024*1024,'Input too large');const raw=fs.readFileSync(input,'utf8');const report=replay(JSON.parse(raw));report.inputSha256=crypto.createHash('sha256').update(raw).digest('hex');fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});}
