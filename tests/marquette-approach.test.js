const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const A = require('../public/assets/marquette-approach.js');
const now = Date.parse('2026-12-04T15:00:00Z');
const seen = (min = 3) => new Date(now - min * 60000).toISOString();
const ship = o => ({mmsi: 366001234, name: 'TEST', shipType: 70, speedKnots: 11, course: 0, seen: seen(), destination: '', ...o});

test('dock faces are the same geometry the existing Marquette watch uses', async () => {
  const core = await import('../public/marquette-ore-dock/watch-core.mjs');
  assert.deepEqual(A.ORE_FACE, [core.ORE_FACE.start, core.ORE_FACE.end]);
  assert.deepEqual(A.OTHER_FACE, [core.OTHER_FACE.start, core.OTHER_FACE.end]);
});

test('reference directions are computed: Soo east, Duluth west, Thunder Bay northwest', () => {
  const by = Object.fromEntries(A.places.map(p => [p.id, p]));
  assert.ok(by.soo.bearing > 80 && by.soo.bearing < 100);
  assert.ok(by.duluth.bearing > 260 && by.duluth.bearing < 290);
  assert.ok(by['thunder-bay'].bearing > 310 && by['thunder-bay'].bearing < 340);
  const html = fs.readFileSync('public/marquette-ore-dock/index.html', 'utf8');
  for (const p of A.places) assert.match(html, new RegExp('>' + p.name + '</text><text class="place-mi"[^>]*>' + p.miles + ' mi<'));
});

test('a single report beside a dock face names the side, never a berth or loading', () => {
  const mid = f => [(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2];
  const ore = mid(A.ORE_FACE), other = mid(A.OTHER_FACE);
  const ne = A.describe(ship({lat: ore[0] + 0.00025, lon: ore[1] + 0.00025, speedKnots: 0.1}), now);
  const sw = A.describe(ship({lat: other[0] - 0.0003, lon: other[1] - 0.00035, speedKnots: 0.1}), now);
  assert.deepEqual([ne.status, ne.side, ne.stopped], ['dock', 'ore', true]);
  assert.deepEqual([sw.status, sw.side], ['dock', 'other']);
  assert.equal(A.describe(ship({lat: ore[0] + 0.003, lon: ore[1] + 0.003}), now).side, null);
});

test('inbound needs course and speed toward the dock; destination alone is listed separately', () => {
  const east = [46.62, -86.70];
  assert.equal(A.describe(ship({lat: east[0], lon: east[1], course: 268}), now).status, 'inbound');
  assert.equal(A.describe(ship({lat: east[0], lon: east[1], course: 268, speedKnots: 1}), now).status, 'other');
  assert.equal(A.describe(ship({lat: east[0], lon: east[1], course: 90}), now).status, 'other');
  assert.equal(A.describe(ship({lat: east[0], lon: east[1], course: 90, destination: 'MARQUETTE MI'}), now).status, 'destination');
  const r = A.describe(ship({lat: east[0], lon: east[1], course: 268}), now);
  assert.equal(r.direction, 'east');
  assert.ok(r.miles > 30 && r.miles < 36);
});

test('stale, future, malformed and distant reports are ignored', () => {
  for (const bad of [ship({lat: 46.62, lon: -86.7, seen: seen(31)}), ship({lat: 46.62, lon: -86.7, seen: new Date(now + 60000).toISOString()}),
    ship({lat: 46.62, lon: -86.7, mmsi: 'x'}), ship({lat: '46.6', lon: -86.7}), ship({lat: 41.5, lon: -81.7})]) assert.equal(A.describe(bad, now), null);
});

test('classification orders dock ships first and keeps far inbound ships on the dial', () => {
  const ore = A.ORE_FACE[0];
  const r = A.classify([ship({mmsi: 366001239, lat: 47.2, lon: -89.6, course: 110, destination: 'MARQUETTE'}), ship({mmsi: 366001238, lat: ore[0] - 0.0012, lon: ore[1] + 0.0016, speedKnots: 0})], now);
  assert.equal(r.all[0].status, 'dock');
  assert.equal(r.dial.length, 2);
  assert.ok(r.dial.some(s => s.miles > A.DIAL_MILES));
});

test('page keeps the honest wording rules and the working-versus-idle dock distinction', () => {
  const html = fs.readFileSync('public/marquette-ore-dock/index.html', 'utf8');
  const js = fs.readFileSync('public/marquette-ore-dock/approach.js', 'utf8');
  assert.doesNotMatch(html + js, /loading now|dock clear|next arrival in|\bETA\b/i);
  assert.match(html, /has not loaded a ship since 1971/);
  assert.match(js, /not a confirmed berth or loading/);
  assert.match(html, /id="dock-now"/);
  assert.ok(html.indexOf('id="dock-now"') < html.indexOf('id="live-ship-map"'));
});

test('positions up to 30 minutes remain visible, but expired motion is not used for course or inbound status', () => {
  const v = ship({lat: 46.62, lon: -86.70, course: 268, seen: seen(20)});
  assert.deepEqual([A.describe(v, now).status, A.describe(v, now).motion, A.describe(v, now).course], ['other', 'unknown', null]);
  assert.equal(A.describe({...v,destination:'MARQUETTE'}, now).status, 'destination');
  assert.equal(A.describe({...v,seen:seen(15)}, now).status, 'inbound');
  const dock = ship({lat: A.DOCK[0],lon: A.DOCK[1],speedKnots:null});
  assert.deepEqual([A.describe(dock, now).status,A.describe(dock, now).motion,A.describe(dock, now).stopped], ['dock','unknown',false]);
});
