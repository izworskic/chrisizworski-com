'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {compare}=require('../scripts/rogers-city-focused-evidence.cjs');
const fix=(mmsi,source,lat=45.4173,lon=-83.7733)=>({mmsi,source,lat,lon,seen:'2026-12-06T12:00:00Z',speedKnots:3,course:90,heading:90});
test('same-time contradictory fixes are excluded before footprint or source filtering',()=>{
 for(const source of ['aishub','aisstream']){
  const r=compare([fix('123456789','aishub')],[fix('123456789',source,46.05,-83.77)]);
  assert.deepEqual(r.conflicts,['123456789']);assert.equal(r.shared,0);assert.equal(r.wideCount,0);assert.equal(r.focusedCount,0);
 }
});
test('same identity and position with reversed source attribution is shared, not focused-only',()=>{
 const r=compare([fix('123456789','aishub')],[fix('123456789','aisstream')]);
 assert.equal(r.shared,1);assert.deepEqual(r.focusedOnly,[]);assert.deepEqual(r.wideOnly,[]);assert.deepEqual(r.conflicts,[]);
 assert.equal(r.sourceProvenance,'SOURCE_ONLY_INDETERMINATE_AFTER_CROSS_SOURCE_DEDUPLICATION');
});
test('geographic hole cannot create focused-only coverage within common footprint',()=>{
 const r=compare([], [fix('123456789','aishub',46.05,-83.77)]);
 assert.equal(r.focusedCount,0);assert.deepEqual(r.focusedOnly,[]);
});
test('genuine distinct normalized identities in common footprint are retained, not source absence claims',()=>{
 const r=compare([fix('123456789','aishub')],[fix('234567890','aishub')]);
 assert.deepEqual(r.focusedOnly,['234567890']);assert.deepEqual(r.wideOnly,['123456789']);assert.equal(r.shared,0);
});
