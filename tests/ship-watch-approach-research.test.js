'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createRoute,buildCandidate,recordedPair,portIntent}=require('../lib/ship-watch-approach-research.cjs');
const {audit}=require('../scripts/audit-ship-watch-approaches.cjs');
const now=Date.parse('2026-08-01T12:00:00Z');
const iso=n=>new Date(n).toISOString();
const route=createRoute({channel:[[45,-85.5],[45,-85],[45,-84.5]],viewpoints:{park:{name:'SYNTHETIC',lat:45,lon:-84.7}},
  refLat:45,maxOffsetKm:.3,provenance:'SYNTHETIC TEST ONLY'});
const prior={mmsi:'123456789',name:'SYNTHETIC',lat:45,lon:-85.02,seen:iso(now-3*60000),speedKnots:8.5,course:90,shipType:70,source:'fixture'};
const current={...prior,lon:-85.01,seen:iso(now)};
test('route-aligned pair can produce a distant conditional research window but not publish it',()=>{
  const c=buildCandidate(route,prior,current,'park',now);
  assert.ok(c&&c.window&&c.channelNm>10);
  assert.equal(c.liveForecastAuthorized,false);
  assert.ok(c.window.start<=c.window.midpoint&&c.window.midpoint<=c.window.end);
  assert.ok(c.baselineMidpoint>now);
});
test('intervening dock, changed provider, stale, stationary, reversed or off-route motion fail closed',()=>{
  const c=buildCandidate(route,prior,current,'park',now,{interveningStops:[{name:'SYNTHETIC dock',km:route.project(45,-84.9).km}]});
  assert.equal(c.state,'ROUTE_ALIGNED_TARGET_UNRESOLVED');assert.equal(c.window,null);
  for(const v of [{...current,course:270},{...current,source:'other'},{...current,speedKnots:0},{...current,lat:45.03},
    {...current,seen:iso(now+1)},{...current,course:null},{...current,lon:-84.5}])assert.equal(buildCandidate(route,prior,v,'park',now),null);
  assert.equal(buildCandidate(route,prior,current,'park',now+20*60000),null);
});
test('Duluth-style port intent never implies an exact dock or a window',()=>{
  const v={...current,lat:46.58,lon:-86.6,course:270,destination:'MARQUETTE'};
  const c=portIntent('marquette',v,now);
  assert.ok(c&&c.distanceNm>20);assert.equal(c.window,null);
  assert.equal(portIntent('marquette',{...v,destination:'DULUTH'},now),null);
  assert.equal(portIntent('marquette',{...v,course:90},now),null);
  assert.equal(portIntent('marquette',{...v,destination:'PRESQUE ISLE'},now),null);
});
test('actual archive audit preserves unknown outcome and withheld long-range claims',()=>{
  const a=audit();
  assert.equal(a.saginaw.length,3);
  assert.equal(a.saginaw.filter(s=>s.crossingBracket).length,2);
  assert.equal(a.saginaw.filter(s=>s.unknownOutcome).length,1);
  assert.ok(a.saginaw.some(s=>s.candidate&&s.candidate.leadToObservedBracketMinutes[0]>0));
  assert.ok(a.marquette.every(s=>!s.reviewedApproachRoute&&s.window===null));
  assert.equal(a.mackinac.length,2);
  assert.ok(a.mackinac.every(s=>!s.reviewedLongRangeRoute));
  assert.equal(a.independentFieldAccuracyVerified,false);
  assert.equal(a.liveForecastAuthorized,false);
});
