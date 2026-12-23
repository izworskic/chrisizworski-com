'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../public/assets/snow-totals-core.js');
const places = require('../public/assets/michigan-places.json').places;
const named = name => C.forecastTown(C.findTown(name, [], places), places);
const town = named('Traverse City');
const now = Date.parse('2026-12-15T18:45Z');
const packet = {
  forecastUpdated:'2026-12-15T17:00Z', location:{latitude:44.75,longitude:-85.60},
  hours:[{t:'2026-12-15T18:00Z'}], headline:'A local forecast.',
  storm:{start:'2026-12-16T00:00Z',end:'2026-12-16T09:00Z',totalIn:2,
    heaviest:{from:'2026-12-16T00:00Z',to:'2026-12-16T03:00Z',inches:1}}
};
test('Yesterday counts only dated reports between Eastern midnights, including DST days',()=>{
  for (const [day, start, length] of [
    ['2026-12-15','2026-12-14T05:00Z',24],
    ['2026-03-09','2026-03-08T05:00Z',23],
    ['2026-11-02','2026-11-01T04:00Z',25]
  ]) {
    const t = Date.parse(day+'T12:15Z'), a = Date.parse(start), b = a + length*C.HOUR;
    const rows = [a-1,a,b-1,b,b+1].map((ms,i)=>({place:'A',county:'Bay',inches:i,reportedAt:new Date(ms).toISOString()}));
    assert.deepEqual(C.inWindow(rows,'yesterday',t),rows.slice(1,3));
    assert.equal(C.rowsFor(rows,'yesterday',t)[0].inches,2);
    assert.equal(C.rowsFor(rows,'48h',t)[0].inches,4);
    assert.deepEqual(C.rowsFor([],'yesterday',t),[]);
  }
});
test('Upper Peninsula map preserves the selected day and all 15 U.P. counties',()=>{
  const input={window:'yesterday',region:'upper-peninsula',town:'Marquette'};
  assert.deepEqual(C.parseParams(new URL(C.shareUrl('https://example.org/',input)).search),input);
  const counties=C.REGIONS.filter(r=>C.matchesRegion(input.region,r.id)).flatMap(r=>r.counties);
  assert.equal(new Set(counties).size,15);
  assert.ok(C.matchesRegion(input.region,C.regionOf('Marquette')));
  assert.ok(!C.matchesRegion(input.region,C.regionOf('Bay')));
  assert.ok(C.matchesRegion(null,C.regionOf('Bay')));
});
test('only matched places carry through to timing, independent of observed totals',()=>{
  for (const name of ['Marquette County','Bear Lake','Sand Lake','Unknown Place','']) assert.equal(named(name),null);
  assert.equal(C.forecastTown({kind:'town',label:'Ambiguous'}),null);
  assert.equal(C.forecastTown({kind:'nearby',place:{kind:'c',name:'Bay',lat:43.6,lon:-83.9}}),null);
  assert.equal(named('Bay City').belt,null);
  assert.equal(named('Marquette').belt.id,'mi-marquette');
  assert.equal(town.belt.id,'mi-traverse');
  assert.equal(town.lat,'44.75');
  assert.equal(town.lon,'-85.60');
});
test('only a recent forecast for the selected town can supply snow timing',()=>{
  const view=C.forecastSummary(packet,town,now);
  assert.equal(view.headline,packet.headline);
  assert.match(view.peak,/7:00 PM.*10:00 PM ET/);
  assert.equal(view.status,'storm');
  assert.equal(C.forecastSummary(packet,town,view.expires),null);
  assert.equal(C.forecastSummary(packet,named('Marquette'),now),null);
  for(const fields of [
    {forecastUpdated:null},{forecastUpdated:'2026-12-15T04:00Z'},{forecastUpdated:'2026-12-15T19:45Z'},
    {hours:[]},{hours:[{t:'2026-12-14T00:00Z'}]},{storm:undefined},{location:null},{storm:{totalIn:1}},
    {storm:{start:'2026-12-15T00:00Z',end:'2026-12-15T08:00Z',totalIn:1}}
  ])assert.equal(C.forecastSummary({...packet,...fields},town,now),null);
  assert.equal(C.forecastSummary(null,town,now),null);
  const quiet=C.forecastSummary({...packet,storm:null,degraded:true},town,now);
  assert.equal(quiet.status,'no_window');
  assert.equal(quiet.partial,true);
  assert.equal(quiet.peak,null);
});
