'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {diagnose,probe,args}=require('../scripts/ais-diagnose.cjs');
const NOW=Date.parse('2026-12-08T23:00:00Z');
const iso=t=>new Date(t).toISOString();
const fix=(extra={})=>({mmsi:'123456789',lat:45.4173,lon:-83.7733,seen:iso(NOW-60000),source:'aishub',shipType:70,speedKnots:4,course:20,heading:20,...extra});
const response=(vessels=[],extra={})=>({http:200,payload:{ok:true,checkedAt:iso(NOW),displayPolicy:'authorized-ship-watch-v1',vessels,attribution:[{source:'aishub',credit:'Fixture credit'}],...extra}});
const focused=(vessels=[],extra={})=>response(vessels,{scope:'calcite-regional-openwaters',...extra});
const calcite=(wide,regional)=>diagnose('calcite',{wide,focused:regional},NOW);
test('Calcite local reports use existing zone and do not certify activation or entitlement',()=>{
 const r=calcite(response([fix()]),focused([fix()]));
 assert.equal(r.mode,'REPLAY');
 assert.equal(r.reports.wide.state,'LOCAL_REPORT_OBSERVED');
 assert.equal(r.reports.focused.counts.local,1);
 assert.equal(r.comparison.commonFootprint.shared,1);
 assert.equal(r.comparison.localCommonFootprint.shared,1);
 assert.equal(r.providerEntitlement,'NOT_VERIFIED');
 assert.equal(r.activation,'NOT_CERTIFIED');
 assert.equal(r.reports.wide.upstreamRawRejects,null);
 assert.equal(r.reports.wide.ages.oldestSeconds,60);
 assert.ok(!JSON.stringify(r).includes('123456789'));
 assert.ok(r.limitations.some(x=>x.includes('Replay')));
});
test('empty success is not absence or local coverage',()=>{
 const r=calcite(response(),focused());
 assert.equal(r.reports.wide.state,'NO_LOCAL_REPORTS_RECEIVED');
 assert.equal(r.reports.wide.counts.local,0);
 assert.equal(r.comparison.commonFootprint.shared,0);
 assert.match(r.nextAction,/not proof of absence/);
});
test('missing, denied, throttled and invalid schema are distinguishable',()=>{
 const cases=[[{http:403,payload:{code:'AIS_DISPLAY_NOT_AUTHORIZED'}},'DISPLAY_DENIED'],[{http:503,payload:{code:'AIS_REGIONAL_ENTITLEMENT_NOT_VERIFIED'}},'ENTITLEMENT_NOT_VERIFIED'],[{http:429},'RATE_LIMITED'],[{http:502},'UNAVAILABLE'],[{http:200,payload:{ok:true}},'INVALID_RESPONSE'],[undefined,'UNAVAILABLE']];
 for(const [input,state] of cases){
  const r=calcite(input,focused());
  assert.equal(r.reports.wide.state,state);
  assert.equal(r.reports.wide.counts,null);
  assert.equal(r.comparison.state,'NOT_VERIFIED');
 }
});
test('policy, scope and timestamps are checked separately',()=>{
 assert.equal(calcite(response([], {displayPolicy:'unknown'}),focused()).reports.wide.state,'DISPLAY_POLICY_NOT_VERIFIED');
 assert.equal(calcite(response(),response()).reports.focused.state,'REGION_NOT_VERIFIED');
 assert.equal(calcite(response([], {checkedAt:iso(NOW+1)}),focused()).reports.wide.state,'INVALID_RESPONSE_TIME');
 assert.equal(calcite(response([], {checkedAt:iso(NOW-1800001)}),focused()).reports.wide.state,'STALE_RESPONSE');
});
test('age boundaries use observations, not receipt or cached generation',()=>{
 const r=calcite(response([fix({seen:iso(NOW-1800000)}),fix({mmsi:'223456789',seen:iso(NOW-1800001)}),fix({mmsi:'323456789',seen:iso(NOW+1)})]),focused());
 assert.equal(r.reports.wide.counts.eligible,1);
 assert.equal(r.reports.wide.counts.staleOrFuture,2);
 assert.equal(r.reports.wide.ages.oldestSeconds,1800);
 assert.equal(r.reports.wide.counts.recentMotionEligible,0);
});
test('reject malformed, uncredited and outside-footprint rows without raw values',()=>{
 const r=calcite(response([fix({mmsi:'bad-secret'}),fix({mmsi:'223456789',source:'unknown-secret'}),fix({mmsi:'323456789',lat:48,lon:-78})]),focused());
 const s=r.reports.wide;
 assert.equal(s.state,'DEGRADED_RESPONSE');
 assert.equal(s.counts.invalid,1);
 assert.equal(s.counts.uncredited,1);
 assert.equal(s.counts.outsideQueryFootprint,1);
 assert.equal(s.counts.eligible,0);
 assert.ok(!JSON.stringify(r).includes('secret'));
});
test('deduplicate and quarantine contradictory same-time observations',()=>{
 const r=calcite(response([fix(),fix(),fix({mmsi:'223456789'}),fix({mmsi:'223456789',lat:45.42})]),focused());
 assert.equal(r.reports.wide.counts.conflictingIdentities,1);
 assert.equal(r.reports.wide.counts.removedDuplicates,1);
 assert.equal(r.reports.wide.counts.eligible,1);
 assert.equal(r.comparison.state,'NOT_VERIFIED');
});
test('paired comparison excludes conflicts and disjoint query footprint',()=>{
 const r=calcite(response([fix()]),focused([fix({lat:45.42}),fix({mmsi:'223456789',lat:46.1,lon:-83.5})]));
 assert.equal(r.comparison.state,'PAIRED_WITH_CONFLICTS');
 assert.equal(r.comparison.conflictingIdentities,1);
 assert.equal(r.comparison.commonFootprint.shared,0);
 assert.equal(r.comparison.focusedOutsideWideFootprint,1);
});
test('unmatched response timestamps are not a paired comparison',()=>{
 const r=calcite(response(),focused([], {checkedAt:iso(NOW-61000)}));
 assert.equal(r.comparison.state,'NOT_PAIRED');
});
test('Toledo uses commercial geographic windows, not destination or transit claims',()=>{
 const r=diagnose('toledo',{wide:response([fix({lat:41.65,lon:-83.52}),fix({mmsi:'223456789',lat:41.79,lon:-83.25}),fix({mmsi:'323456789',lat:41.65,lon:-83.52,shipType:37})])},NOW);
 assert.equal(r.reports.wide.counts.local,1);
 assert.equal(r.reports.wide.counts.regional,2);
 assert.equal(r.comparison,null);
 assert.match(r.localScope,/not river geometry/);
});
test('Soo reports map rectangle only, without invented regional counts or entitlement',()=>{
 const r=diagnose('soo-locks',{focused:response([fix({lat:46.5,lon:-84.35})],{displayPolicy:undefined})},NOW);
 assert.equal(r.reports.focused.counts.local,1);
 assert.equal(r.reports.focused.counts.regional,null);
 assert.equal(r.reports.focused.displayPolicy,'NOT_APPLICABLE_TO_ENDPOINT');
 assert.equal(r.providerEntitlement,'NOT_VERIFIED');
});
test('live probe uses fixed existing endpoints, no credential, no redirect, no retries',async()=>{
 const calls=[];
 const result=await probe('calcite',async(url,options)=>{
  calls.push({url,options});return new Response(JSON.stringify({ok:true}),{status:200});
 });
 assert.equal(calls.length,2);
 assert.deepEqual(calls.map(c=>c.url).sort(),['https://chrisizworski.com/api/freighter-ais?shipWatch=1','https://chrisizworski.com/api/freighter-ais?shipWatch=1&region=calcite']);
 for(const c of calls){assert.equal(c.options.redirect,'error');assert.equal(c.options.method,'GET');assert.equal(c.options.headers.Authorization,undefined);}
 assert.equal(result.wide.http,200);
});
test('failed and oversized live responses remain unavailable or invalid, never retried',async()=>{
 let count=0;
 const r=await probe('toledo',async()=>{count++;return new Response('x'.repeat(2*1024*1024+1),{status:200});});
 assert.equal(count,1);assert.equal(r.wide.payload,null);
 assert.equal(diagnose('toledo',r,NOW).reports.wide.state,'INVALID_RESPONSE');
 const fail=await probe('soo-locks',async()=>{throw Error('secret');});
 assert.equal(fail.focused.http,null);
 assert.ok(!JSON.stringify(fail).includes('secret'));
});
test('argument parser requires explicit live or replay and allowlisted port',()=>{
 assert.deepEqual(args(['--port','calcite','--live']),{port:'calcite',live:true,input:null});
 assert.equal(args(['--port','toledo','--input','fixture.json']).input,'fixture.json');
 for(const a of [[],['--port','calcite'],['--port','__proto__','--live'],['--port','https://example.com','--live'],['--port','calcite','--live','--input','x'],['--port','calcite','--live','--live']])assert.throws(()=>args(a));
});

test('newer valid fix supersedes older same-time conflict, regardless of order',()=>{
 const old=fix({seen:iso(NOW-120000)}),oldConflict={...old,lat:45.42},newest=fix();
 for(const rows of [[old,oldConflict,newest],[newest,oldConflict,old]]){
  const r=calcite(response(rows),focused([newest]));
  assert.equal(r.reports.wide.counts.conflictingIdentities,0);
  assert.equal(r.reports.wide.counts.eligible,1);
  assert.equal(r.comparison.commonFootprint.shared,1);
 }
});
test('one healthy endpoint cannot conceal the corrective action for its failed pair',()=>{
 for(const bad of [{http:502},{http:429},focused([], {checkedAt:iso(NOW-1800001)})]){
  const r=calcite(response([fix()]),bad);
  assert.equal(r.reports.wide.state,'LOCAL_REPORT_OBSERVED');
  assert.equal(r.comparison.state,'NOT_VERIFIED');
  assert.match(r.nextAction,/Investigate the unavailable, invalid or stale endpoint/);
  assert.equal(r.activation,'NOT_CERTIFIED');
 }
});
test('Soo live-mode cost limitation is explicit even with empty reception',()=>{
 const r=diagnose('soo-locks',{focused:response() },NOW,'LIVE_PUBLIC_ENDPOINT');
 assert.ok(r.limitations.some(x=>x.includes('next-ship ranking service')));
});
