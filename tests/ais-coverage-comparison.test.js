const {test}=require('node:test'),assert=require('node:assert/strict'),{compare}=require('../lib/ais-coverage-comparison');const now=Date.parse('2026-12-06T12:00:00Z'),seen=new Date(now-60000).toISOString(),v={mmsi:'366938780',lat:45.4,lon:-83.7,seen,source:'aishub'},p=vessels=>({ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:seen,attribution:[{source:'aishub',credit:'fixture'}],vessels}),base={bbox:[45,-84,46,-83],now,approvedSources:['aishub'],source:'aishub',wideFootprints:[[45,-84,46,-83]],focusedFootprints:[[45,-84,46,-83]]};
test('focused-only within shared region',()=>assert.equal(compare({...base,wide:p([]),focused:p([v])}).state,'FOCUSED_ONLY_OBSERVED'));
test('empty is not failure',()=>assert.equal(compare({...base,wide:p([]),focused:p([])}).state,'NO_QUALIFYING_OBSERVATIONS'));
test('unauthorized fails closed',()=>assert.equal(compare({...base,wide:p([]),focused:{...p([v]),displayPolicy:null}}).state,'NOT_VERIFIED'));
test('outside, stale and uncredited excluded',()=>assert.equal(compare({...base,wide:p([]),focused:p([{...v,lat:42},{...v,mmsi:'367480260',seen:new Date(now-31*60000).toISOString()},{...v,mmsi:'123456789',source:'unknown'}])}).focusedCount,0));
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
