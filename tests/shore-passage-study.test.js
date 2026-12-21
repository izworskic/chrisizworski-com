'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createStudy, rangeStudy } = require('../lib/shore-passage-study.cjs');
const { run, riverStudy, archiveTracks, replay, bay, saginaw, mackinac } = require('../scripts/replay-shore-passage.cjs');
const bridge = require('./fixtures/mackinac-noaa-passages.json').cases;
const config = require('../data/passage-corridors/st-clair-detroit.json');
const { read } = require('../scripts/read-saginaw-research-cohort.cjs');
const limits = { locationId: 'synthetic-site', geometryVersion: 'test-v1', minKnots: 1, maxKnots: 16, maxAgeSeconds: 240, maxGapSeconds: 180, minChangeKm: 0.02 };
const time = Date.parse('2025-06-05T16:00:00Z');
const fix = (lat, lon, t) => ({source: 'synthetic', mmsi:'999000001', shipType:70, speedKnots:8,
  lat, lon, seen:new Date(t).toISOString()});

test('recorded river intervals match identity, gate, direction and both times, not just totals', () => {
  const { rows, riverResult, reference, bayResult, bridgeResult } = run();
  assert.equal(rows, 2097);
  assert.equal(reference.length, 54);
  assert.deepEqual(riverResult.brackets.slice().sort(), reference.slice().sort());
  assert.equal(new Set(reference.map(b=>b[1])).size, 10);
  assert.deepEqual(bayResult.counts, { closer:41, farther:20 });
  assert.deepEqual(bayResult.skipped, { time:2, motion:2 });
  assert.deepEqual(bridgeResult.brackets, bridge.map((c,i) =>
    [c.before.mmsi, 'center-span', i ? 1 : -1, Date.parse(c.before.seen), Date.parse(c.after.seen)]));
});

test('replay of the 79-day archive retains two slow Smith Park omissions and no extra intervals', () => {
  const r = run({expanded:true});
  assert.equal(r.rows, 110959);
  assert.equal(r.reference.length, 276);
  assert.equal(r.riverResult.brackets.length, 274);
  assert.deepEqual(r.added, []);
  assert.deepEqual(r.omitted.map(x=>[x[1], x[3]]).sort(), [
    ['park:smith',1755014412000], ['park:smith',1762306739000]
  ]);
});

test('St. Clair and Detroit use the same adapter at every viewpoint, both directions (synthetic only)', () => {
  const study = riverStudy(config, limits);
  assert.equal(Object.keys(config.viewpoints).length, 7);
  for (const [id, p] of Object.entries(config.viewpoints)) {
    // Place synthetic fixes along the local axis on either side of the public point.
    const axis = require('../lib/river-passage').create(config);
    const bearing = axis.channelBearing(axis.VIEW_KM[id]) * Math.PI / 180;
    const dx = 0.18 * Math.sin(bearing) / (111.32 * Math.cos(config.refLat*Math.PI/180));
    const dy = 0.18 * Math.cos(bearing) / 111.32;
    for (const sign of [-1, 1]) {
      const a = fix(p.lat - sign*dy, p.lon - sign*dx, time-90000);
      const b = fix(p.lat + sign*dy, p.lon + sign*dx, time);
      const result = study.compare(a,b,time);
      assert.equal(result.forecastEnabled, false);
      assert.equal(result.source, 'synthetic');
      assert.equal(result.locationId, config.id);
      assert.equal(result.decision, 'observation-only');
      assert.equal(result.access, 'offline-study-only');
      assert.equal(result.asOfMs, time);
      assert.deepEqual(result.observations.filter(o=>o.state==='bracketed').map(o=>[o.id,o.direction]), [[id,sign]]);
    }
  }
});

test('a range change never claims a crossing or ETA, even after the ship moves past the point', () => {
  const study = rangeStudy({id:'sample', lat:44, lon:-84, radiusKm:5}, limits);
  const a = fix(44.002,-84,time-90000), b = fix(43.999,-84,time);
  const result = study.compare(a,b,time);
  assert.equal(result.observations[0].state, 'closer');
  assert.equal(result.observations[0].direction, null);
  assert.equal(result.forecastEnabled,false);
  assert.ok(!JSON.stringify(result).includes('eta'));
  assert.equal(study.compare(a, {...b,lat:44.002},time).reason,'progress');
  assert.throws(()=>rangeStudy({id:'bad', lat:null, lon:0, radiusKm:5},limits));
  assert.throws(()=>createStudy({...limits,mode:'along',references:[{id:'x',km:0},{id:'x',km:1}],project:()=>0}));
});

test('no new source, stale or conflicting evidence, stationary signal, jump, or off-axis pair qualifies', () => {
  const { before:a, after:b } = bridge[0], now=Date.parse(b.seen);
  assert.equal(mackinac.compare(a,b,now+240000).observations.length,1);
  for (const edit of [{speedKnots:0},{speedKnots:null},{shipType:52},{lat:NaN},{lon:181},
    {lat:44},{seen:a.seen},{seen:'invalid'},{source:'unapproved'},{mmsi:'999000002'},{conflict:true}]) {
    const r = mackinac.compare(a,{...b,...edit},now);
    assert.equal(r.decision,'abstain');
    assert.ok(r.reason);
    assert.deepEqual(r.observations,[]);
  }
  for (const at of [NaN, now-1, now+240001]) assert.equal(mackinac.compare(a,b,at).reason,'time');
  assert.equal(mackinac.compare({...a,seen:new Date(now-181000).toISOString()},b,now).reason,'time');
  assert.equal(mackinac.compare({...a,seen:new Date(now-29000).toISOString()},b,now).reason,'time');
  assert.equal(mackinac.compare({...a,source:'unapproved'},{...b,source:'unapproved'},now).reason,'source');
  assert.equal(mackinac.compare({...a,lat:a.lat+0.01},{...b,lat:b.lat+0.01},now).reason,'outside');
  assert.equal(saginaw.compare(a,b,now).reason,'outside');
  assert.equal(bay.compare(a,b,now).reason,'outside');
});

test('duplicates collapse, a conflict breaks both adjacent pairs and cannot be skipped', () => {
  const p = read()[0];
  const r = archiveTracks([p, {...p}, {...p,t:p.t+60000}, {...p,t:p.t+60000,lat:p.lat+0.001}, {...p,t:p.t+120000}]);
  assert.equal(r[0].length,3);
  assert.deepEqual(replay(bay,r).skipped, {'invalid-fix':2});
});

test('500 seeded range reversals swap closer and farther, or abstain symmetrically', () => {
  let seed=20261215;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  const study=rangeStudy({id:'sample',lat:44,lon:-84,radiusKm:5},limits);
  let used = 0;
  for(let n=0;n<500;n++){
    const a=fix(44+rand()/30,-84+rand()/90,time-90000);
    const b=fix(a.lat+0.006*(rand()-0.5),a.lon+0.006*(rand()-0.5),time);
    const x=study.compare(a,b,time), y=study.compare({...b,seen:a.seen},{...a,seen:b.seen},time);
    assert.equal(x.reason,y.reason);
    if(x.reason)continue;
    used++;
    const state=x.observations[0].state;
    assert.ok(['closer','farther'].includes(state));
    assert.equal(y.observations[0].state,state==='closer'?'farther':'closer');
  }
  assert.ok(used>200);
});
