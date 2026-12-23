'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/fieldstate-live');
const { river, reservoir, coastal, wildfire } = require('../lib/fieldstate');
const { fetchNwsAlerts, computeAgeMinutes } = require('../lib/fieldstate/alerts-and-age');
const { calculateRoadTripCost } = require('../lib/road-trip-cost.cjs');
const compareTrip = require('../public/drive-or-fly-calculator/trip');

const now = Date.parse('2026-12-19T16:00:00Z');
const stamp = minutes => new Date(now - minutes * 60000).toISOString();
const point = (minutes, value) => ({ dateTime: stamp(minutes), value: String(value) });
const reply = (body, ok = true) => ({ ok, json: async () => body });
const feature = event => ({ properties: { event } });
const gauge = (points, site = '04174500', code = '00060') => ({
  value: { timeSeries: [{ sourceInfo: { siteCode: [{ value: site }] },
    variable: { variableCode: [{ value: code }] }, values: [{ value: points }] }] }
});

async function request(query) {
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; }
  };
  await handler({ method: 'GET', query }, res);
  return res;
}

test('only a completed NWS check can report no matching hazards', async () => {
  const run = fetcher => fetchNwsAlerts(44, -84, ['flood'], fetcher);
  for (const fetcher of [
    async () => { throw new Error('network outage'); },
    async () => reply({ features: [] }, false),
    async () => ({ ok: true, json: async () => { throw new Error('bad JSON'); } }),
    async () => reply({ features: [null, feature('  ')] }),
    async () => reply({ features: [], pagination: { next: 'more' } })
  ]) assert.equal(await run(fetcher), null);
  assert.equal(await fetchNwsAlerts(null, -84, [], async () => reply({ features: [] })), null);
  assert.deepEqual(await run(async () => reply({ features: [feature('Frost Advisory')] })), []);
  const warnings = await run(async () => reply({ features: [null, ...Array(4).fill(feature('Flood Watch')), feature('Flood Warning')] }));
  assert.equal(warnings.at(-1).event, 'Flood Warning');
});

test('river API distinguishes empty, failed, malformed, warning and recovered checks', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  let response;
  t.mock.method(globalThis, 'fetch', async url => url.includes('/alerts/') ? response
    : reply(gauge([point(360, 300), point(0, 300)])));
  for (const [source, state, status] of [
    [reply({ features: [] }), 'none', 'GO'],
    [reply({}, false), 'unavailable', 'CAUTION'],
    [reply({}), 'unavailable', 'CAUTION'],
    [reply({ features: [feature('Flash Flood Warning')] }), 'active', 'NO-GO'],
    [reply({ features: [] }), 'none', 'GO']
  ]) {
    response = source;
    const { code, headers, body } = await request({ domain: 'river', id: 'huron-mi' });
    assert.equal(code, 200);
    assert.equal(body.alertStatus, state);
    assert.equal(body.status, status);
    assert.equal(body.cfs, 300);
    assert.equal(body.surgePct, 0);
    assert.equal(body.surgeFlag, 'STEADY');
    assert.ok(Array.isArray(body.alerts));
    assert.equal(body.craftMatrix.tube, status);
    assert.doesNotMatch(headers['cache-control'], /stale-while-revalidate/);
    if (state === 'unavailable') {
      assert.ok(!Object.values(body.craftMatrix).includes('GO'));
      assert.match(headers['cache-control'], /s-maxage=60,/);
    }
  }
});

test('alert outage removes favorable claims without overriding a stronger restriction', () => {
  const beach = coastal.BEACH_DRIVING_SPOTS.find(s => s.id === 'obx-corolla-4x4');
  const drive = (v, alerts) => coastal.analyzeBeachDrivingSpot(beach, {
    hourly: [{ t: '2026-06-21 10:00', v }], alerts
  });
  const hike = (usAqi, alerts) => wildfire.evaluateWildfireSmoke({
    hourlyAqi: [{ t: '2026-06-21T10:00', usAqi, pm25: 4 }], alerts
  });
  for (const decide of [alerts => drive('0.8', alerts), alerts => hike(30, alerts)]) {
    assert.equal(decide([]).status, 'GO');
    assert.equal(decide(null).status, 'CAUTION');
    assert.equal(decide(undefined).alertStatus, 'unavailable');
    assert.doesNotMatch(decide(null).headline, /passable|clear|good/i);
  }
  assert.equal(drive('6', null).status, 'NO-GO');
  assert.equal(hike(180, null).status, 'NO-GO');
  assert.ok(!Object.values(hike(30, null).exertionCalls).includes('GO'));
  assert.equal(river.evaluateRiverFloat(river.RIVERS[0], { cfs: 30000, alerts: null }).status, 'NO-GO');
});

test('named parks use the selected coordinates for air quality and alert checks', async () => {
  const queries = [];
  const result = await wildfire.fetchLiveWildfireSmoke({ parkId: 'yosemite-ca', lat: null, lon: null }, async url => {
    queries.push(new URL(url));
    if (url.includes('/alerts/')) return reply({}, false);
    if (url.includes('air-quality-api')) return reply({ hourly: { time: ['2026-06-21T10:00'], us_aqi: [31] } });
    return reply({ features: [] });
  });
  assert.equal(queries.find(u => u.hostname === 'api.weather.gov').searchParams.get('point'), '37.7459,-119.5332');
  assert.equal(queries.find(u => u.hostname.includes('air-quality-api')).searchParams.get('latitude'), '37.7459');
  assert.equal(result.alertStatus, 'unavailable');
  assert.equal(result.status, 'CAUTION');
});

test('unrecognized sites and partial locations never silently select another site', async t => {
  const network = t.mock.method(globalThis, 'fetch', async () => { throw Error('Unexpected request'); });
  for (const query of [{ domain: 'river', id: 'missing' }, { domain: 'reservoir', id: 'missing' },
    { domain: 'beach-driving', id: 'missing' }, { domain: 'wildfire', id: 'missing' },
    { domain: 'wildfire', lat: '44' }, { domain: 'wildfire', zip: '97701' }]) {
    assert.equal((await request(query)).code, 400);
  }
  assert.equal(network.mock.callCount(), 0);
});

test('compare elapsed time on the selected gauge even if records arrive out of order', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const run = (points, site) => river.fetchLiveRiver('huron-mi', {}, async url =>
    url.includes('/alerts/') ? reply({ features: [] }) : reply(gauge(points, site)));
  const anchor = { dateTime: '2026-12-19T05:00:00-05:00', value: '200' };
  const r = await run([point(0, 240), anchor, point(360, 200), point(-1, 999), point(60, 218)]);
  assert.equal(r.surgePct, 20);
  assert.equal(r.surgeFlag, 'RISING');
  assert.equal(r.hydrograph.length, 3);
  for (const points of [[point(359, 200)], [point(360, '')], [point(360, 0)], [anchor, point(360, 50)]]) {
    const partial = await run([...points, point(0, 240)]);
    assert.equal(partial.surgePct, null);
    assert.equal(partial.surgeFlag, 'UNKNOWN');
    assert.ok(!Object.values(partial.craftMatrix).includes('GO'));
  }
  await assert.rejects(run([point(0, 240)], '99999999'), /No live discharge/);
  await assert.rejects(run([point(-1, 240)]), /No live discharge/);
});

test('water levels describe ramp depth without claiming access or a weather watch', () => {
  const lake = reservoir.RESERVOIRS.find(r => r.id === 'lake-powell');
  const read = elevationFt => reservoir.evaluateReservoirRamps(lake, { elevationFt, observedAt: stamp(5), nowMs: now });
  const mixed = read(3541.7);
  assert.equal(mixed.status, 'CAUTION');
  assert.match(mixed.headline, /2 of 5 tracked ramps meet the depth estimate/);
  assert.equal(mixed.ramps.filter(r => r.badge === 'Meets depth').length, 2);
  assert.equal(mixed.closedCount, 3);
  assert.match(read(3523).headline, /Limited depth margin/);
  assert.match(read(3705).headline, /High water/);
  for (const site of reservoir.RESERVOIRS) {
    for (const ramp of site.ramps) {
      assert.doesNotMatch(ramp.note, /\b(opens?|closed|closes|usable|launchable)\b/i);
    }
  }
  for (const ft of [3510, 3523, 3541.7, 3600, 3705]) {
    const result = read(ft);
    for (const text of [result.headline, ...result.ramps.map(r => r.badge)]) {
      assert.doesNotMatch(text, /\b(open|closed|launchable|usable|flood watch)\b/i);
    }
  }
});

test('unverified or stale gauges cannot make an individual launch or craft recommendation', () => {
  const lake = reservoir.RESERVOIRS.find(r => r.id === 'lake-powell');
  const ramps = observedAt => reservoir.evaluateReservoirRamps(lake, { observedAt, elevationFt: 3600, nowMs: now });
  assert.equal(ramps(stamp(240)).openCount, 5);
  assert.equal(computeAgeMinutes(stamp(0), now), 0);
  for (const observedAt of [null, '2026-02-30T00:00Z', '2026-12-19 11:00', stamp(-1), stamp(241)]) {
    const r = ramps(observedAt);
    assert.equal(r.status, 'CAUTION');
    assert.equal(r.openCount, 0);
    assert.ok(r.ramps.every(row => row.verdict !== 'OPEN' && row.daysToClosure === null));
    const f = river.evaluateRiverFloat(river.RIVERS[0], { observedAt, nowMs: now, cfs: 250, cfs6hAgo: 250, alerts: [] });
    assert.ok(!Object.values(f.craftMatrix).includes('GO'));
  }
});

test('only display gallons are rounded, including one-way and half-cent cases', () => {
  for (const miles of [1, 19, 83, 300, 337, 450, 1600]) {
    for (const mpg of [20, 28, 35.5]) {
      for (const gas of [3.25, 3.35, 4.05]) {
        const road = calculateRoadTripCost({ oneWayMiles: miles, mpg, gasPriceUsd: gas, oneWayTollsUsd: 18 });
        const trip = compareTrip({ miles, mpg, gas, tolls: 36, rooms: 0, wear: 0, people: 2, fare: 65, fees: 0, ground: 0 });
        assert.equal(Math.round(road.gasTotalUsd * 100), trip.road);
      }
    }
  }
  const leg = calculateRoadTripCost({ roundTrip: false, oneWayMiles: 300, mpg: 28, gasPriceUsd: 3.25, oneWayTollsUsd: 18 });
  assert.equal(leg.gasTotalUsd, 52.82);
});
