'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { tideVisit, islandVisit } = require('./platform/visit-windows.cjs');
const { tideInput, ferryInput, originalTide } = require('./platform/window-cases.cjs');
const { impact } = require('./platform/contracts.cjs');
const { replay, exitCode } = require('./platform/replay.cjs');
const island = require('../public/assets/mackinac-ferry-decision');
const hour = 3600000;
const minute = 60000;
const at = hm => Date.parse('2026-06-21T' + hm + 'Z');

test('separate trip inputs cannot leak into public scopes or live requests', async t => {
  const network = t.mock.method(globalThis,'fetch',()=>{ throw Error('Unexpected live fetch'); });
  const rows = await replay(['windows@1']);
  assert.equal(exitCode(rows,false),0);
  assert.equal(network.mock.callCount(),0);
  assert.ok(rows.some(x=>x.key==='island-visit@1'));
  assert.ok(rows.some(x=>x.key==='tide-visit@1'));
  assert.ok(!rows.some(x=>x.key==='flow@1'));
  assert.ok(impact('lib/mackinac-island/spatial.js').replay.includes('mackinac-ferry@1'));
  assert.ok(impact('lib/fieldstate/coastal-hydro.js').affected.includes('tide-visit@1'));
});

test('use the same ferry, arrival and deadline, retaining the return boarding margin once', () => {
  const f = ferryInput();
  const copy = structuredClone(f);
  // Detroit 09:00 + 16 min to 15:30 - 30 min. Four hours end at 15:00 for an 11:00 start.
  assert.deepEqual(islandVisit(f).windows,[{
    startMs:at('13:16'),endMs:at('19:00'),latestStartMs:at('15:00'),starts:['timetable'],ends:['timetable']
  }]);
  assert.deepEqual(f,copy);
  assert.equal(islandVisit({...f,durationMinutes:344}).status,'fits');
  assert.equal(islandVisit({...f,durationMinutes:345}).reason,'too_short');
  f.trip.by='14:00';
  assert.equal(islandVisit(f).windows[0].endMs,at('17:30'));
  f.trip.by='13:59';
  assert.equal(islandVisit(f).status,'no-fit');
});

test('arrival and current time affect the outgoing sailing, including one second beyond the lead cutoff', () => {
  const f = ferryInput();
  assert.equal(islandVisit({...f,nowMs:at('12:00')}).windows[0].startMs,at('13:16'));
  assert.equal(islandVisit({...f,nowMs:at('12:00')+1000}).windows[0].startMs,at('14:16'));
  assert.equal(islandVisit({...f,nowMs:at('13:01')}).status,'no-fit');
  f.trip.arrive='09:01';
  assert.equal(islandVisit(f).status,'no-fit');
});

test('a late return can support total island time but too little daylight for the activity', () => {
  const f = ferryInput();
  const row = f.feed.schedules[f.route].data[0];
  row.out=[1200]; row.back=[1410]; f.trip.by='23:30'; f.durationMinutes=120;
  const old = island.compare({...f.trip,date:f.date,goal:f.durationMinutes},f.feed,{today:f.date,now:420});
  assert.equal(old.options[0].fits,true);
  assert.equal(old.options[0].usable,164);
  assert.equal(islandVisit(f).reason,'too_short');
  f.durationMinutes=30;
  assert.deepEqual(islandVisit(f).windows[0].ends,['daylight']);
});

test('withhold disputed, missing, stale and unsupported ferry trips, preserve valid closures and recover', () => {
  const f = ferryInput();
  const entry = f.feed.schedules[f.route], row=entry.data[0];
  assert.equal(islandVisit({...f,route:'arnold-mackinaw'}).status,'unknown');
  assert.equal(islandVisit({...f,trip:{...f.trip,trip:'overnight'}}).status,'unknown');
  for (const checked of ['2026-06-13','2026-06-22','bad']) {
    entry.checked=checked;
    assert.equal(islandVisit(f).status,'unknown');
  }
  entry.checked='2026-06-14';
  assert.equal(islandVisit(f).status,'fits');
  row.conflict=true;
  assert.equal(islandVisit(f).status,'unknown');
  row.closed=true;
  assert.equal(islandVisit(f).status,'closed');
  row.closed=false; row.conflict=false;
  row.exceptSunday=[540];
  assert.equal(islandVisit(f).windows[0].startMs,at('14:16'));
  row.back.reverse();
  assert.equal(islandVisit(f).status,'unknown');
  row.back.reverse();
  assert.equal(islandVisit(f).status,'fits');
  f.feed.schedules['winter-stignace']=entry;
  assert.equal(islandVisit({...f,route:'winter-stignace'}).reason,'crossing_unconfirmed');
});

test('forecast sample bounds, real zero and full return time limit the latest start', () => {
  const t=tideInput();
  assert.equal(originalTide(t).minPredFt,0);
  assert.deepEqual(tideVisit(t).windows,[{
    startMs:at('18:00'), endMs:at('20:00'),latestStartMs:at('18:00'),starts:['predictions'],ends:['predictions']
  }]);
  assert.equal(tideVisit({...t,arrivalMs:at('18:00')+1}).reason,'too_short');
  assert.equal(tideVisit({...t,returnMinutes:31}).reason,'too_short');
  assert.equal(tideVisit({...t,returnByMs:at('19:59')}).reason,'too_short');
  assert.equal(tideVisit({...t,nowMs:at('20:00')}).reason,'elapsed');
  assert.equal(tideVisit({...t,returnMinutes:0}).windows[0].latestStartMs,at('18:30'));
  assert.equal(tideVisit({...t,nowMs:at('19:00')}).longestMs,hour);
  t.forecast.predictions.reverse();
  assert.equal(tideVisit(t).status,'fits');
});

test('no invented interval from a gap, isolated low, invalid prediction, conflicting duplicate or malformed scope', () => {
  const t=tideInput();
  for (const change of [{station:'8413320'},{datum:'NAVD'},{units:'metric'},{product:'water_level'},
    {interval:'hilo'},{time_zone:'gmt'},{expiresMs:t.nowMs},{checkedMs:t.nowMs+1},{predictions:null}]) {
    assert.equal(tideVisit({...t,forecast:{...t.forecast,...change}}).status,'unknown');
  }
  assert.equal(tideVisit({...t,spotId:'unknown'}).status,'unknown');
  const values=t.forecast.predictions;
  const original=values[12];
  values.splice(12,1);
  assert.equal(tideVisit(t).reason,'coverage');
  values.push(original,{...original,v:'6'});
  assert.equal(tideVisit(t).status,'unknown');
  values.pop();
  for (const v of [null,'','  ',false,'0 m','NaN']) {
    original.v=v;
    assert.equal(tideVisit(t).status,'unknown');
  }
  original.v='3';
  assert.equal(tideVisit(t).reason,'none');
  original.v='0';
  assert.equal(tideVisit(t).status,'fits');
});

test('ambiguous and nonexistent local hours are held, independent of host time zone', () => {
  for (const date of ['2026-03-08','2026-11-01']) {
    const t=tideInput();
    const delta=Date.parse(date)-Date.parse(t.date);
    t.date=date;
    for(const key of ['arrivalMs','returnByMs','nowMs']) t[key]+=delta;
    for(const key of ['checkedMs','expiresMs']) t.forecast[key]+=delta;
    for(const row of t.forecast.predictions) row.t=date+row.t.slice(10);
    assert.equal(tideVisit(t).reason,'clock');
  }
});
