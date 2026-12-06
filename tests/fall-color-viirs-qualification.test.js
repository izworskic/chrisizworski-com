"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {REGIONS} = require("../lib/fall-color/regions");
const {isoDay,planNrt,inspectIndex,validateObservation,reconcile} = require("../lib/fall-color/viirs-qualification");
const plan = planNrt("2026-09-26", REGIONS);
const policy = {regionIds:["wup"],maskVersion:"synthetic-mask",qaVersion:"synthetic-qa",minValidPixels:5,minValidFraction:.5,maxWindowAgeDays:3,maxPixelAgeDays:10};
// Synthetic contract fixture, never actual satellite evidence.
const obs = {regionId:"wup",product:"VJ213A4N",platform:"NOAA-21",version:"002",units:"1",evidenceKind:"source-native-pixel-extraction",windowStart:"2026-09-19",windowEnd:"2026-09-26",oldestPixelDay:"2026-09-22",newestPixelDay:"2026-09-25",retrievedDay:"2026-09-27",maskVersion:"synthetic-mask",qaVersion:"synthetic-qa",granuleSha256:["a".repeat(64)],forestPixels:20,validPixels:15,ndvi:.7};
test("two platforms and two anchor tiles, no claim of regional forest coverage",()=>{
 assert.equal(plan.length,4);
 for(const product of ["VJ213A4N","VJ113A4N"]){
  const subset=plan.filter(p=>p.product===product);
  assert.deepEqual(subset.map(p=>p.tile),["h11v04","h12v04"]);
  assert.deepEqual(subset.flatMap(p=>p.anchorRegions).sort(),REGIONS.map(r=>r.id).sort());
  assert.ok(subset.every(p=>p.filename.includes("A2026269")&&p.scope.includes("not forest coverage")));
 }
 assert.throws(()=>isoDay("2026-02-30"));
 assert.ok(planNrt("2024-12-31",REGIONS)[0].filename.includes("A2024366"));
 assert.throws(()=>planNrt("2026-09-26",[REGIONS[0],REGIONS[0]]));
});
test("listing is not numerical evidence, foreign and ambiguous links rejected",()=>{
 const p=plan[0],link='<a href="'+p.filename+'">granule</a>';
 assert.deepEqual(inspectIndex(link,p),{status:"LISTED",filename:p.filename,downloadUrl:p.index+p.filename,pixelEvidence:false});
 assert.equal(inspectIndex(link+link,p).status,"AMBIGUOUS");
 assert.equal(inspectIndex('<a href="https://foreign.invalid/'+p.filename+'">x</a>',p).status,"NOT_LISTED");
 assert.equal(inspectIndex("login required",p).status,"NOT_LISTED");
});
test("shadow eligibility is always false, even for valid evidence",()=>{
 const valid=validateObservation(obs,"2026-09-28",policy);
 assert.equal(valid.status,"AVAILABLE");assert.equal(valid.eligibleForForecast,false);
 assert.equal(validateObservation({...obs,product:"VJ113A4N",platform:"NOAA-20"},"2026-09-28",policy).status,"AVAILABLE");
 assert.equal(validateObservation(obs,"2026-10-02",policy).status,"STALE");
 assert.equal(validateObservation({...obs,oldestPixelDay:"2026-09-19"},"2026-09-28",{...policy,maxPixelAgeDays:7}).status,"STALE");
 assert.equal(validateObservation({...obs,validPixels:2},"2026-09-28",policy).status,"PARTIAL");
});
test("invalid inputs fail closed",()=>{
 for(const patch of [{ndvi:-9999},{ndvi:NaN},{units:"scaled-integer"},{qaVersion:null},{maskVersion:"different"},{platform:"Terra"},{oldestPixelDay:"2026-09-18"},{newestPixelDay:"2026-09-27"},{windowStart:"2026-09-20"},{validPixels:21},{granuleSha256:[]},{evidenceKind:"rendered-imagery"}]){
  const value=validateObservation({...obs,...patch},"2026-09-28",policy);
  assert.equal(value.status,"UNAVAILABLE",JSON.stringify(patch));
  assert.equal(value.ndvi,null);assert.equal(value.eligibleForForecast,false);
 }
 assert.equal(validateObservation(obs,"2026-09-25",policy).status,"UNAVAILABLE");
 assert.equal(validateObservation(obs,"2026-09-28",{}).status,"UNAVAILABLE");
 assert.ok(reconcile([obs,obs],"2026-09-28",policy).every(r=>r.reason==="ambiguous-duplicate"));
});
