const {test}=require('node:test'),assert=require('node:assert/strict'),{compare:compareExact}=require('../lib/ais-coverage-comparison');const now=Date.parse('2026-12-06T12:00:00Z'),seen=new Date(now-60000).toISOString(),v={mmsi:'366938780',lat:45.4,lon:-83.7,seen,source:'aishub'},p=vessels=>({ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:seen,attribution:[{source:'aishub',credit:'fixture'}],vessels}),base={bbox:[45,-84,46,-83],now,approvedSources:['aishub'],source:'aishub',wideFootprints:[[45,-84,46,-83]],focusedFootprints:[[45,-84,46,-83]]};
const queryFixture=(scope,footprints)=>({kind:'authenticated-provider-query-v1',scope,source:'aishub',
 requestId:'fixture-'+scope,requestedAt:new Date(now-70000).toISOString(),completedAt:seen,footprints});
const compare=args=>compareExact({queryEvidence:{
 wide:queryFixture('wide',args.wideFootprints),focused:queryFixture('focused',args.focusedFootprints)
 },...args});
test('focused-only within shared region',()=>assert.equal(compare({...base,wide:p([]),focused:p([v])}).state,'FOCUSED_ONLY_OBSERVED'));
test('empty is not failure',()=>assert.equal(compare({...base,wide:p([]),focused:p([])}).state,'NO_QUALIFYING_OBSERVATIONS'));
test('unauthorized fails closed',()=>assert.equal(compare({...base,wide:p([]),focused:{...p([v]),displayPolicy:null}}).state,'NOT_VERIFIED'));
test('outside and stale reports are excluded',()=>assert.equal(compare({...base,wide:p([]),focused:p([{...v,lat:42},{...v,mmsi:'367480260',seen:new Date(now-31*60000).toISOString()}])}).focusedCount,0));
test('unpaired timestamps rejected',()=>assert.equal(compare({...base,wide:p([]),focused:{...p([v]),checkedAt:new Date(now-180000).toISOString()}}).state,'NOT_PAIRED'));

test('same-time contradictory fixes excluded',()=>assert.equal(compare({...base,wide:p([]),focused:p([v,{...v,lat:45.5}])}).focusedCount,0));
test('duplicate fixes count once',()=>assert.equal(compare({...base,wide:p([v,v]),focused:p([v,v])}).shared,1));
test('future fixes excluded',()=>assert.equal(compare({...base,wide:p([]),focused:p([{...v,seen:new Date(now+1).toISOString()}])}).focusedCount,0));
test('exact 30 minute boundary',()=>assert.equal(compare({...base,wide:p([]),focused:p([{...v,seen:new Date(now-1800000).toISOString()}])}).focusedCount,1));
test('invalid geographic scope rejected',()=>assert.throws(()=>compare({...base,bbox:[-91,-84,46,-83],wide:p([]),focused:p([])})));
test('numeric identity rejected',()=>assert.equal(compare({...base,wide:p([]),focused:p([{...v,mmsi:366938780}])}).focusedCount,0));
test('provider failure cannot become empty',()=>assert.equal(compare({...base,wide:p([]),focused:null}).state,'NOT_VERIFIED'));
test('deterministic load 10000 duplicate observations',()=>assert.equal(compare({...base,wide:p(Array(10000).fill(v)),focused:p([v])}).shared,1));

test('footprint hole is not focused-only',()=>assert.equal(compare({...base,wideFootprints:[[45,-84,45.3,-83]],wide:p([]),focused:p([v])}).focusedCount,0));
test('missing footprint fails closed',()=>assert.equal(compare({...base,wideFootprints:null,wide:p([]),focused:p([v])}).state,'FOOTPRINT_NOT_VERIFIED'));
test('no shared footprint',()=>assert.equal(compare({...base,wideFootprints:[[40,-84,41,-83]],wide:p([]),focused:p([v])}).state,'NO_SHARED_FOOTPRINT'));
test('different sources cannot be paired',()=>assert.equal(compare({...base,wide:p([]),focused:{...p([{...v,source:'aisstream'}]),attribution:[{source:'aisstream',credit:'fixture'}]}}).state,'ATTRIBUTION_NOT_VERIFIED'));
test('missing attribution is not empty',()=>assert.equal(compare({...base,wide:{...p([v]),attribution:[]},focused:p([])}).state,'ATTRIBUTION_NOT_VERIFIED'));
test('cross-response contradiction',()=>assert.equal(compare({...base,wide:p([v]),focused:p([{...v,lat:45.8}])}).state,'CONTRADICTORY_PAIR'));

test('a feed credit cannot authenticate unattributed rows',()=>{
 for(const source of [null,undefined,'unknown']){
  assert.deepEqual(compare({...base,wide:p([{...v,source}]),focused:p([])}),{state:'ATTRIBUTION_NOT_VERIFIED'});
  assert.deepEqual(compare({...base,wide:p([{...v,source}]),focused:p([v])}),{state:'ATTRIBUTION_NOT_VERIFIED'});
 }
});
test('other sources qualify only as attributed inputs, not selected-source observations',()=>{
 const mixed=()=>({...p([{...v,source:'aisstream'}]),attribution:[...p([]).attribution,{source:'aisstream',credit:'fixture'}]});
 assert.equal(compare({...base,wide:mixed(),focused:p([])}).state,'ATTRIBUTION_NOT_VERIFIED');
 assert.equal(compare({...base,approvedSources:['aishub','aisstream'],wide:mixed(),focused:p([])}).state,'NO_QUALIFYING_OBSERVATIONS');
});
test('a newer fix outside the intersection does not erase a shared in-box observation',()=>{
 const outside={...v,lat:46.01,seen:new Date(now-30000).toISOString()};
 const result=compare({...base,wide:p([v,outside]),focused:p([v])});
 assert.deepEqual([result.state,result.shared,result.focusedOnly],['OBSERVATIONS_PRESENT',1,[]]);
});
test('same-time conflict straddling the border is not counted as focused-only',()=>{
 const result=compare({...base,wide:p([{...v,lat:46.01}]),focused:p([v])});
 assert.deepEqual(result,{state:'CONTRADICTORY_PAIR',conflicts:[v.mmsi]});
});
test('same-response same-time contradiction straddling the border is excluded',()=>{
 assert.equal(compare({...base,wide:p([]),focused:p([v,{...v,lat:46.01}])}).focusedCount,0);
});

test('observed display credits are not required for provider-verified empty responses',()=>{
 const empty={...p([]),attribution:[]};
 assert.equal(compare({...base,wide:empty,focused:empty}).state,'NO_QUALIFYING_OBSERVATIONS');
 assert.equal(compare({...base,wide:empty,focused:p([v])}).state,'FOCUSED_ONLY_OBSERVED');
 assert.equal(compareExact({...base,wide:empty,focused:empty}).state,'NOT_VERIFIED');
 assert.equal(compareExact({...base,wide:p([]),focused:p([])}).state,'NOT_VERIFIED');
});
test('query attestation must be present for both sides and bound to source, scope, region and completion',()=>{
 const wide=queryFixture('wide',base.wideFootprints),focused=queryFixture('focused',base.focusedFootprints);
 const empty={...p([]),attribution:[]};
 for(const altered of [undefined,{...focused,kind:'assumed'}, {...focused,source:'aisstream'}, {...focused,scope:'wide'},
  {...focused,footprints:[[44,-84,46,-83]]},{...focused,completedAt:new Date(now-59000).toISOString()},
  {...focused,requestedAt:new Date(now-1).toISOString()},
  {...focused,requestedAt:new Date(now-180000).toISOString()},{...focused,requestId:wide.requestId}]){
  assert.equal(compareExact({...base,wide:empty,focused:empty,queryEvidence:{wide,focused:altered}}).state,'NOT_VERIFIED');
 }
});
test('a query attestation cannot replace nonempty per-vessel observation credits',()=>{
 const wide={...p([v]),attribution:[]},focused={...p([]),attribution:[]};
 assert.equal(compare({...base,wide,focused}).state,'ATTRIBUTION_NOT_VERIFIED');
});
