const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const S = require('../public/assets/mackinac-straits.js');
const now = Date.parse('2026-07-15T15:00:00Z');
const seen = (min = 3) => new Date(now - min * 60000).toISOString();
const ship = o => ({mmsi: 316001234, name: 'TEST', shipType: 70, speedKnots: 11, course: 95, seen: seen(), ...o});

test('center span and bridge axis match the existing tracker window model', () => {
  const src = fs.readFileSync('public/assets/mackinac-ship-window.js', 'utf8');
  assert.match(src, /lat: 45 \+ 48 \/ 60 \+ 55\.1 \/ 3600, lon: -\(84 \+ 43 \/ 60 \+ 40\.9 \/ 3600\)/);
  assert.match(src, /Math\.sin\(7 \* RAD\)/);
  assert.equal(S.AXIS_DEG, 7);
  assert.ok(Math.abs(S.CENTER.lat - 45.8153056) < 1e-6 && Math.abs(S.CENTER.lon + 84.7280278) < 1e-6);
});

test('viewing parks are the tracker atlas points and sit within a mile of the bridge line', () => {
  const tracker = fs.readFileSync('public/assets/freighter-tracker.js', 'utf8');
  for (const p of S.PARKS) {
    const re = p.id === 'bridge-view' ? /var bridgePark=\[45\.84696,-84\.72691\]/ : new RegExp('id:"' + p.id + '",[^}]*point:\\[' + p.point.join(',') + '\\]');
    assert.match(tracker, re, p.id);
    assert.ok(Math.abs(S.milesEast(...p.point)) < 1, p.id);
  }
});

test('approaching, under, leaving and stopped follow side and heading', () => {
  assert.equal(S.describe(ship({lat: 45.80, lon: -84.95}), now).status, 'approaching');
  assert.equal(S.describe(ship({lat: 45.82, lon: -84.55, course: 280}), now).status, 'approaching');
  assert.equal(S.describe(ship({lat: 45.83, lon: -84.40, course: 80}), now).status, 'leaving');
  const under = S.describe(ship({lat: 45.8155, lon: -84.725}), now);
  assert.deepEqual([under.status, under.toward], ['under', 'Lake Huron']);
  assert.equal(S.describe(ship({lat: 45.80, lon: -84.95, speedKnots: 0.2}), now).status, 'stopped');
  assert.equal(S.describe(ship({lat: 45.80, lon: -84.95, course: 5}), now).status, 'unclear');
  const west = S.describe(ship({lat: 45.80, lon: -84.95}), now);
  assert.equal(west.side, 'west');
  assert.ok(west.miles > 10 && west.miles < 11);
});

test('passenger ferries, stale, future, malformed and out-of-area reports are left out', () => {
  for (const bad of [ship({lat: 45.84, lon: -84.65, shipType: 60}), ship({lat: 45.8, lon: -84.9, seen: seen(31)}),
    ship({lat: 45.8, lon: -84.9, seen: new Date(now + 60000).toISOString()}), ship({lat: 45.8, lon: -84.9, mmsi: 'x'}),
    ship({lat: '45.8', lon: -84.9}), ship({lat: 44.8, lon: -84.9})]) assert.equal(S.describe(bad, now), null);
});

test('strip positions put the bridge in the middle and clamp at 30 miles', () => {
  assert.equal(S.stripPercent(0), 50);
  assert.equal(S.stripPercent(-15), 25);
  assert.equal(S.stripPercent(45), 100);
  const html = fs.readFileSync('public/mackinac-bridge-ship-watch/index.html', 'utf8');
  for (const [m, left] of [[-30, '0.00'], [-10, '33.33'], [20, '83.33']]) assert.match(html, new RegExp('left:' + left + '%"><span>' + Math.abs(m)));
});

test('page: noindex pilot, live answer before the map, honest wording, tracker handoff', () => {
  const html = fs.readFileSync('public/mackinac-bridge-ship-watch/index.html', 'utf8');
  const js = fs.readFileSync('public/mackinac-bridge-ship-watch/watch.js', 'utf8');
  assert.match(html, /name="robots" content="noindex,follow"/);
  assert.match(html, /rel="canonical" href="https:\/\/chrisizworski\.com\/mackinac-bridge-ship-watch\/"/);
  assert.match(html, /data-ship-watch="mackinac"/);
  assert.ok(html.indexOf('id="span-now"') < html.indexOf('id="live-ship-map"'));
  assert.doesNotMatch(html + js, /next arrival in|\bETA\b|arrives at \d/i);
  assert.match(html, /155 feet of clearance/);
  assert.doesNotMatch(html, /<iframe/i);
  const tracker = fs.readFileSync('public/great-lakes-freighter-tracking/index.html', 'utf8');
  assert.match(tracker, /href="\/mackinac-bridge-ship-watch\/"/);
});

test('span window bounds both axes and only recent AIS motion supplies course', () => {
  const center = ship({...S.CENTER, seen: seen(15)});
  assert.equal(S.describe(center, now).status, 'under');
  for (const lat of [45.84, 45.79]) {
    assert.equal(S.describe(ship({lat, lon: -84.7237}), now).status, 'off-span');
  }
  for (const seenAt of [new Date(now - 15 * 60000 - 1).toISOString(), seen(29), seen(30)]) {
    const position = S.describe({...center, seen: seenAt}, now);
    assert.deepEqual([position.status, position.heading, position.course, position.speed, position.toward], ['position', 'unknown', null, null, null]);
  }
  assert.equal(S.describe({...center, speedKnots: 102.2}, now).status, 'position');
  assert.equal(S.describe({...center, speedKnots: 1.4}, now).status, 'unclear');
});
