const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const data = require('../public/saginaw-river-ship-watch/corridor.json');
const L = require('../public/assets/saginaw-river-line.js');
const m = L.model(data);
const now = Date.parse('2026-12-04T15:00:00Z');
const seen = (min = 3) => new Date(now - min * 60000).toISOString();
const ship = o => ({mmsi: 316043882, name: 'TEST', shipType: 70, speedKnots: 4, course: 230, seen: seen(), ...o});

test('CFR river miles agree with published bridge coordinates within 50 m', () => {
  const published = {independence: [43.6131, -83.8727], liberty: [43.60466, -83.8905], veterans: [43.5962917, -83.8936167]};
  for (const [id, p] of Object.entries(published)) {
    const b = m.bridges.find(x => x.id === id);
    assert.ok(Math.hypot((p[0] - b.point[0]) * 111190, (p[1] - b.point[1]) * 80570) < 50, id);
  }
});

test('river line order: six drawbridges, every dock below Wenonah Park, parks where the page says', () => {
  assert.deepEqual(m.bridges.map(b => b.mile), [3.10, 3.88, 4.94, 4.99, 5.60, 6.78]);
  const wenonah = m.parks.find(p => p.id === 'wenonah').mile;
  assert.ok(m.docks.every(d => d.mile < wenonah));
  assert.equal(Math.round(m.parks.find(p => p.id === 'smith').mile * 10) / 10, 2.5);
  assert.equal(Math.round(wenonah * 10) / 10, 5.5);
});

test('static river line and bridge table match the model', () => {
  const html = fs.readFileSync('public/saginaw-river-ship-watch/index.html', 'utf8');
  const stops = [...html.matchAll(/<li class="stop (bridge|dock|park)[^"]*" data-mile="([\d.]+)"/g)].map(x => [x[1], Number(x[2])]);
  const expected = m.stops.map(s => [s.kind, Math.round(s.mile * 100) / 100]);
  assert.deepEqual(stops, expected);
  for (const b of L.BRIDGES) {
    assert.match(html, new RegExp('<td>' + b.mile.toFixed(2) + '</td><th scope="row">' + b.name + '</th><td>' + b.type + '</td><td>' + b.clearanceFt + ' ft</td>'));
  }
});

test('upbound ship below downtown: direction, next bridge and downtown limit', () => {
  const r = m.onRiver(ship({lat: 43.6085, lon: -83.8835}), now);
  assert.equal(r.direction, 'upriver');
  assert.equal(r.nextBridge.id, 'cmr');
  assert.deepEqual(r.bridgesAhead.map(b => b.id), ['cmr', 'liberty', 'veterans', 'lafayette']);
  assert.equal(r.reachesDowntown, false);
});

test('downbound ship lists bridges toward the bay in order', () => {
  const p = m.bridges.find(b => b.id === 'lafayette').point;
  const r = m.onRiver(ship({lat: p[0] + 0.004, lon: p[1] + 0.0015, course: 15}), now);
  assert.equal(r.direction, 'downriver');
  assert.deepEqual(r.bridgesAhead.map(b => b.id), ['veterans', 'liberty', 'cmr', 'independence', 'lake-state']);
});

test('stopped near a dock is a reported position; crosswise course stays unknown', () => {
  const dock = data.docks.find(d => d.name === 'Port Fisher Terminal');
  const stopped = m.onRiver(ship({lat: dock.point[0], lon: dock.point[1], speedKnots: 0}), now);
  assert.equal(stopped.direction, 'stopped');
  assert.equal(stopped.nearDock, 'Port Fisher Terminal');
  assert.equal(stopped.bridgesAhead.length, 0);
  const r = m.onRiver(ship({lat: 43.6085, lon: -83.8835, course: 140}), now);
  assert.equal(r.direction, 'unknown');
});

test('stale, future, malformed and off-river reports are not placed on the river', () => {
  for (const bad of [ship({lat: 43.6085, lon: -83.8835, seen: seen(31)}), ship({lat: 43.6085, lon: -83.8835, seen: new Date(now + 60000).toISOString()}),
    ship({lat: 43.6085, lon: -83.8835, mmsi: 'x'}), ship({lat: '43.6', lon: -83.88}), ship({lat: 43.62, lon: -83.95})]) assert.equal(m.onRiver(bad, now), null);
});

test('bay classification uses reported destination only for the inbound list', () => {
  const r = m.classify([ship({mmsi: 311000123, lat: 43.86, lon: -83.62, destination: 'BAY CITY MI'}), ship({mmsi: 311000124, lat: 43.9, lon: -83.6, destination: 'DULUTH'}), ship({mmsi: 311000125, lat: 45.8, lon: -84.7})], now);
  assert.deepEqual([r.inbound.length, r.bay.length, r.river.length], [1, 1, 0]);
});

test('33 CFR 117.647 rules by Detroit date and weekday', () => {
  const at = s => L.bridgeRules(Date.parse(s)).season;
  assert.equal(at('2026-01-01T12:00:00Z'), 'winter-notice');
  assert.equal(at('2026-03-31T20:00:00Z'), 'winter-notice');
  assert.equal(at('2026-04-01T12:00:00Z'), 'on-signal');
  assert.equal(at('2026-07-15T15:00:00Z'), 'recreational-schedule'); // Wednesday 11 a.m. Detroit
  assert.equal(at('2026-07-15T23:30:00Z'), 'on-signal'); // 7:30 p.m. Detroit
  assert.equal(at('2026-07-18T15:00:00Z'), 'on-signal'); // Saturday
  assert.equal(at('2026-11-02T15:00:00Z'), 'on-signal');
  assert.equal(at('2027-01-01T04:30:00Z'), 'on-signal'); // still Dec 31 in Detroit
});

test('dated Lafayette notice is independent of the standing rule and expires in Detroit time', () => {
  const notice = s => L.lafayetteNotice(Date.parse(s));
  assert.equal(notice('2026-12-01T04:59:00Z'), null);
  assert.match(notice('2026-12-01T05:00:00Z'), /3-hour/);
  assert.match(notice('2027-01-01T04:59:00Z'), /3-hour/);
  assert.match(notice('2027-01-01T05:00:00Z'), /no openings for masted navigation/);
  assert.match(notice('2027-03-28T03:59:00Z'), /no openings for masted navigation/);
  assert.equal(notice('2027-03-28T04:00:00Z'), null);
  assert.doesNotMatch(L.bridgeRules(now).headline, /open on signal today/);
  assert.match(fs.readFileSync('public/saginaw-river-ship-watch/index.html','utf8'), /broadcast-notice-to-mariners-message\?guid=70446223/);
});
