'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const traffic = require('../lib/nyc-crossing/traffic');
const { buildSnapshot } = require('../lib/nyc-crossing/engine');

const NOW = new Date('2026-10-07T14:15:00Z');
const CACHE_URL = 'https://cache.example.test';
const {FIXED_BEARINGS,FIXED_COORDINATES,FIXED_RADII,VERIFIED,routeBody}=require('./nyc-crossing-fixtures.cjs');
const PROBE_IDS = Object.keys(FIXED_COORDINATES);
const PROBE_COUNT = PROBE_IDS.length;

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function harness(respond = id => response(200, routeBody(id))) {
  const h = {
    env: { MAPBOX_TOKEN: 'synthetic-secret-token', TOOL_STATE_URL: CACHE_URL, VERCEL_OIDC_TOKEN: 'synthetic-cache-token' },
    commands: [],
    requests: [],
    cached: null,
    respond,
  };
  h.fetchImpl = async (url, options) => {
    if (url === CACHE_URL) {
      const command = JSON.parse(options.body);
      h.commands.push(command);
      if (command[0] === 'GET') return response(200, { result: h.cached });
      assert.equal(command[0], 'SET');
      h.cached = command[2];
      return response(200, { result: 'OK' });
    }
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://api.mapbox.com');
    const coordinates = decodeURIComponent(parsed.pathname.split('/').pop());
    const id = Object.keys(FIXED_COORDINATES).find(key => FIXED_COORDINATES[key] === coordinates);
    assert.ok(id, 'request must retain the exact three fixed bridge coordinates');
    assert.equal(parsed.searchParams.get('radiuses'), FIXED_RADII[id] || '200;120;200');
    assert.equal(parsed.searchParams.get('bearings'), FIXED_BEARINGS[id] || null, 'only new probes add inbound carriageway constraints');
    assert.equal(parsed.searchParams.get('alternatives'), 'false');
    assert.equal(parsed.searchParams.get('overview'), VERIFIED.includes(id) ? 'full' : 'false');
    assert.equal(parsed.searchParams.get('geometries'), VERIFIED.includes(id) ? 'geojson' : null);
    assert.equal(parsed.searchParams.get('depart_at'), 'now');
    h.requests.push({ id, options });
    return h.respond(id, options);
  };
  h.fetch = () => traffic.fetchMapboxTraffic({ env: h.env, fetchImpl: h.fetchImpl, now: NOW });
  return h;
}

const drain = () => new Promise(resolve => setImmediate(resolve));
function assertNoCache(h) {
  assert.equal(traffic._internal.mapboxMemoryCache.value, null);
  assert.equal(traffic._internal.mapboxMemoryCache.expiresAt, 0);
  assert.equal(h.commands.filter(command => command[0] === 'SET').length, 0);
}

test.beforeEach(() => traffic._internal.clearMapboxCache());
test.afterEach(() => traffic._internal.clearMapboxCache());

test('real attempt signals allow eight seconds; eight concurrent probes and one retry bound total routing time to sixteen seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW.getTime() });
  const budgets = [];
  t.mock.method(AbortSignal, 'timeout', ms => {
    budgets.push(ms);
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('deadline', 'TimeoutError')), ms);
    return controller.signal;
  });
  const h = harness((_id, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  const started = Date.now();
  const pending = h.fetch();
  await drain();
  assert.equal(h.requests.length, PROBE_COUNT, 'all eight probes start concurrently');
  t.mock.timers.tick(7999);
  await drain();
  assert.equal(h.requests.length, PROBE_COUNT, 'no premature 2.5-second abort');
  t.mock.timers.tick(1);
  await drain();
  assert.equal(h.requests.length, PROBE_COUNT * 2, 'one retry per timed-out probe');
  t.mock.timers.tick(8000);
  const result = await pending;
  assert.equal(Date.now() - started, 16000);
  assert.equal(result.state, 'UNAVAILABLE');
  assert.match(result.reason, /timeout \(8000 ms, attempt 1\)/);
  assert.match(result.reason, /timeout \(8000 ms, attempt 2\)/);
  assert.deepEqual(budgets.filter(ms => ms !== traffic.MAPBOX_CACHE_TIMEOUT_MS), Array(PROBE_COUNT * 2).fill(8000));
  assertNoCache(h);
});

test('a timeout is not cached and the very next request can recover immediately', async () => {
  const h = harness(() => { throw new DOMException('deadline', 'TimeoutError'); });
  assert.equal((await h.fetch()).state, 'UNAVAILABLE');
  assert.equal(h.requests.length, PROBE_COUNT * 2);
  assertNoCache(h);
  h.respond = id => response(200, routeBody(id));
  const result = await h.fetch();
  assert.equal(result.state, 'LIVE');
  assert.equal(h.requests.length, PROBE_COUNT * 3);
});

test('persistent HTTP 5xx is retried once, is not cached, and recovers on the next request', async () => {
  const h = harness(() => response(503, { message: 'Routing temporarily unavailable' }));
  const failed = await h.fetch();
  assert.equal(failed.state, 'UNAVAILABLE');
  assert.match(failed.reason, /HTTP 503 \(Routing temporarily unavailable\)/);
  assert.equal(h.requests.length, PROBE_COUNT * 2);
  assertNoCache(h);
  h.respond = id => response(200, routeBody(id));
  assert.equal((await h.fetch()).state, 'LIVE');
  assert.equal(h.requests.length, PROBE_COUNT * 3);
});

test('a transient HTTP 5xx recovers on the single retry and preserves attempt diagnostics', async () => {
  const counts = {};
  const h = harness(id => {
    counts[id] = (counts[id] || 0) + 1;
    return counts[id] === 1 ? response(502, { message: 'Bad Gateway' }) : response(200, routeBody(id));
  });
  const result = await h.fetch();
  assert.equal(result.state, 'LIVE');
  assert.deepEqual(counts, Object.fromEntries(PROBE_IDS.map(id => [id, 2])));
  assert.match(result.reason, /HTTP 502/);
  assert.match(result.reason, /LIVE \(\d+ ms, attempt 2\)/);
});

test('a transient timeout recovers on exactly one retry per probe', async () => {
  const counts = {};
  const h = harness(id => {
    counts[id] = (counts[id] || 0) + 1;
    if (counts[id] === 1) throw new DOMException('deadline', 'TimeoutError');
    return response(200, routeBody(id));
  });
  const result = await h.fetch();
  assert.equal(result.state, 'LIVE');
  assert.deepEqual(counts, Object.fromEntries(PROBE_IDS.map(id => [id, 2])));
  assert.match(result.reason, /timeout/);
  assert.match(result.reason, /LIVE \(\d+ ms, attempt 2\)/);
});

test('successful LIVE routes use normal memory and shared cache TTLs and avoid another provider request', async () => {
  const h = harness();
  const result = await h.fetch();
  await drain();
  assert.equal(result.state, 'LIVE');
  assert.equal(traffic._internal.mapboxMemoryCache.value, result);
  assert.ok(traffic._internal.mapboxMemoryCache.expiresAt > Date.now() + 59000);
  const write = h.commands.find(command => command[0] === 'SET');
  assert.deepEqual(write.slice(3), ['EX', 90]);
  assert.equal(JSON.parse(require('../lib/tool-state')._codec.decode(write[2])).state, 'LIVE');
  assert.equal(await h.fetch(), result);
  assert.equal(h.requests.length, PROBE_COUNT);
  assert.equal(h.commands.filter(command => command[0] === 'GET').length, 1);
  traffic._internal.clearMapboxCache();
  assert.equal((await h.fetch()).state, 'LIVE', 'successful shared cache can warm memory');
  assert.equal(h.requests.length, PROBE_COUNT);
});

test('PARTIAL results do not delay recovery of their failed probe', async () => {
  const h = harness(id => id === 'williamsburg' ? response(503, { message: 'Unavailable' }) : response(200, routeBody(id)));
  assert.equal((await h.fetch()).state, 'PARTIAL');
  assert.equal(h.requests.length, PROBE_COUNT + 1);
  assertNoCache(h);
  h.respond = id => response(200, routeBody(id));
  assert.equal((await h.fetch()).state, 'LIVE');
  assert.equal(h.requests.length, PROBE_COUNT * 2 + 1);
});

test('a failure in any new bridge cannot be hidden by the original two LIVE probes or cached', async () => {
  for (const failedId of ['manhattan', 'rfk', 'verrazzano', ...VERIFIED]) {
    traffic._internal.clearMapboxCache();
    const h = harness(id => id === failedId ? response(503, { message: 'Temporary outage' }) : response(200, routeBody(id)));
    const partial = await h.fetch();
    assert.equal(partial.state, 'PARTIAL');
    assert.equal(partial.routes.length, PROBE_COUNT - 1);
    assert.equal(partial.routes.some(route => route.crossingId === 'queensboro'),failedId !== 'queensboro');
    assert.ok(partial.routes.some(route => route.crossingId === 'williamsburg'));
    assert.equal(h.requests.length, PROBE_COUNT + 1);
    assertNoCache(h);
    h.respond = id => response(200, routeBody(id));
    assert.equal((await h.fetch()).state, 'LIVE');
    assert.equal(h.requests.length, 2 * PROBE_COUNT + 1);
  }
});

test('NOT_CONFIGURED never fetches or populates either cache', async () => {
  const h = harness();
  h.env.MAPBOX_TOKEN = '';
  assert.equal((await h.fetch()).state, 'NOT_CONFIGURED');
  assert.equal(h.commands.length, 0);
  assert.equal(h.requests.length, 0);
  assertNoCache(h);
});

test('old UNAVAILABLE, PARTIAL, and NOT_CONFIGURED documents are ignored on cache reads', async () => {
  for (const state of ['UNAVAILABLE', 'PARTIAL', 'NOT_CONFIGURED']) {
    traffic._internal.clearMapboxCache();
    const old = { state, reason: 'old cached failure', routes: [] };
    traffic._internal.mapboxMemoryCache.value = old;
    traffic._internal.mapboxMemoryCache.expiresAt = Date.now() + 60000;
    const h = harness();
    h.cached = JSON.stringify(old);
    assert.equal((await h.fetch()).state, 'LIVE');
    assert.equal(h.requests.length, PROBE_COUNT);
  }
});

test('401, 403, and all other tested 4xx responses never retry or cache', async () => {
  for (const status of [400, 401, 403, 404, 422, 429]) {
    const h = harness(() => response(status, { message: status === 401 ? 'Invalid Token' : 'Request rejected' }));
    const result = await h.fetch();
    assert.equal(result.state, 'UNAVAILABLE');
    assert.match(result.reason, new RegExp(`HTTP ${status}`));
    assert.equal(h.requests.length, PROBE_COUNT);
    assertNoCache(h);
  }
});

test('a known 4xx with a timed-out error body still does not retry', async () => {
  const h = harness(() => ({ ok: false, status: 403, json: async () => { throw new DOMException('deadline', 'TimeoutError'); } }));
  const result = await h.fetch();
  assert.match(result.reason, /HTTP 403/);
  assert.equal(h.requests.length, PROBE_COUNT);
  assertNoCache(h);
});

test('NoRoute, NoSegment, normalization, distance, and waypoint failures are distinct and never retry', async () => {
  const cases = [
    [{ code: 'NoRoute' }, /Mapbox NoRoute/],
    [{ code: 'NoSegment' }, /Mapbox NoSegment/],
    [{ code: 'Ok', routes: [] }, /response normalization failure/],
    [{ ...routeBody(), routes: [null] }, /response normalization failure/],
    [{ ...routeBody(), routes: [{ duration: 0, duration_typical: 300, distance: 2600 }] }, /duration\/duration_typical failed sanity checks/],
    [{ ...routeBody(), routes: [{ duration: 300, distance: 2600 }] }, /duration\/duration_typical failed sanity checks/],
    [{ ...routeBody(), routes: [{ duration: 300, duration_typical: 300, distance: 12000 }] }, /route-distance sanity failure/],
    [{ ...routeBody(), waypoints: [{ distance: 251 }] }, /waypoint snap failure/],
  ];
  for (const [body, reason] of cases) {
    const h = harness(() => response(200, body));
    const result = await h.fetch();
    assert.equal(result.state, 'UNAVAILABLE');
    assert.match(result.reason, reason);
    assert.equal(h.requests.length, PROBE_COUNT);
    assertNoCache(h);
  }
});

test('malformed JSON does not retry; a body timeout does retry once', async () => {
  for (const [error, expectedRequests, reason] of [
    [new SyntaxError('Unexpected JSON'), PROBE_COUNT, /response normalization failure/],
    [new DOMException('body deadline', 'TimeoutError'), PROBE_COUNT * 2, /timeout/],
  ]) {
    const h = harness(() => ({ ok: true, json: async () => { throw error; } }));
    const result = await h.fetch();
    assert.equal(result.state, 'UNAVAILABLE');
    assert.match(result.reason, reason);
    assert.equal(h.requests.length, expectedRequests);
    assertNoCache(h);
  }
});

test('network failures do not retry and diagnostics redact tokens in messages and URLs', async () => {
  const h = harness(() => { throw new Error(`fetch failed: https://api.mapbox.com?access_token=${h.env.MAPBOX_TOKEN}`); });
  const result = await h.fetch();
  assert.equal(h.requests.length, PROBE_COUNT);
  assert.doesNotMatch(result.reason, /synthetic-secret-token/);
  assert.match(result.reason, /redacted/);
  assertNoCache(h);
  h.respond = () => response(403, { message: `Forbidden: ${h.env.MAPBOX_TOKEN}` });
  const forbidden = await h.fetch();
  assert.match(forbidden.reason, /HTTP 403 \(Forbidden: \[redacted\]\)/);
  assert.doesNotMatch(forbidden.reason, /synthetic-secret-token/);
});

test('all eight fixed crossing probes normalize to finite ETA, typical baseline, and valid distance', async () => {
  const result = await harness().fetch();
  assert.equal(result.state, 'LIVE');
  for (const id of Object.keys(FIXED_COORDINATES)) {
    const route = result.routes.find(item => item.crossingId === id);
    assert.equal(route.sourceName, 'Mapbox live traffic routing');
    assert.ok(Number.isFinite(route.etaMinutes));
    assert.ok(Number.isFinite(route.baselineMinutes));
    assert.equal(route.baselineKind, 'MAPBOX_TYPICAL_TRAFFIC');
    assert.equal(route.scope, traffic.MAPBOX_PROBES[id].scope);
    assert.equal(route.mapboxDistanceMeters, routeBody(id).routes[0].distance);
  }
  assert.equal(buildSnapshot({ traffic: traffic.mergeTraffic([], [], result, NOW) }).fastest, null);
});

test('new probes keep their own measured segment scopes and do not relabel the official DOT scopes', () => {
  const expected = { manhattan: 'CROSSING_APPROACH', rfk: 'APPROACH_SEGMENT', verrazzano: 'CROSSING_ONLY' };
  for (const [id, scope] of Object.entries(expected)) {
    const route = traffic.normalizeMapboxResponse(id, routeBody(id), NOW);
    assert.equal(route.scope, scope);
    assert.equal(traffic.MAPBOX_PROBES[id].coordinates.length, 3);
    const invalidDistance = routeBody(id);
    invalidDistance.routes[0].distance = traffic.MAPBOX_PROBES[id].maxDistanceMeters + 1;
    assert.throws(() => traffic.normalizeMapboxResponse(id, invalidDistance, NOW), /route-distance sanity failure/);
    const invalidSnap = routeBody(id);
    invalidSnap.waypoints[1].distance = 251;
    assert.throws(() => traffic.normalizeMapboxResponse(id, invalidSnap, NOW), /waypoint snap failure/);
  }
  assert.equal(traffic.NYCDOT_LINKS['4616340'].scope, 'APPROACH_CORRIDOR');
  assert.equal(traffic.NYCDOT_LINKS['4456452'].scope, 'APPROACH_SEGMENT');
  assert.equal(traffic.NYCDOT_LINKS['4763652'].scope, 'CROSSING_ONLY');
});

test('RFK middle anchor pins the inbound Harlem River lift span and wrong-carriageway loops stay rejected', () => {
  const probe = traffic.MAPBOX_PROBES.rfk;
  assert.deepEqual(probe.coordinates[1], [-73.927788, 40.800378]);
  assert.equal(probe.bearings, '300,45;300,45;210,60');
  assert.equal(probe.radiuses, '50;30;50');
  const valid = routeBody('rfk');
  valid.routes[0].distance = 1447;
  assert.equal(traffic.normalizeMapboxResponse('rfk', valid, NOW).mapboxDistanceMeters, 1447);
  valid.routes[0].distance = 4719;
  assert.throws(() => traffic.normalizeMapboxResponse('rfk', valid, NOW), /distance 4719 m; allowed 900–2500 m/);
});

test('legacy LIVE caches covering only the original two bridges cannot hide the three new probes', async () => {
  const old = {
    state: 'LIVE', reason: 'legacy coverage',
    routes: ['queensboro', 'williamsburg'].map(id => traffic.normalizeMapboxResponse(id, routeBody(id), NOW)),
  };
  traffic._internal.mapboxMemoryCache.value = old;
  traffic._internal.mapboxMemoryCache.expiresAt = Date.now() + 60000;
  const h = harness();
  h.cached = JSON.stringify(old);
  const result = await h.fetch();
  assert.equal(result.state, 'LIVE');
  assert.equal(h.requests.length, PROBE_COUNT);
  assert.equal(result.routes.length, PROBE_COUNT);
});

test('missing or bad-status official readings for bridges and tunnels get Mapbox fallbacks; restored official readings win immediately', async () => {
  const links = [
    ['4456510', 'queens-midtown', 'QMT W Toll Plaza - Manhattan Side'],
    ['4456501', 'hugh-carey', 'BBT W Toll Plaza - Manhattan Portal'],
    ['4616339', 'brooklyn', 'BQE N Atlantic Ave - BKN Bridge Manhattan Side'],
    ['4616340', 'manhattan', 'BQE N Atlantic Ave - MAN Bridge Manhattan Side'],
    ['4456452', 'rfk', 'TBB W - FDR S MANHATTAN TRUSS - E116TH STREET'],
    ['4763652', 'verrazzano', 'VNB E SI GANTRY UPPER LEVEL - BROOKLYN GANTRY UPPER LEVEL'],
  ];
  let status = -101;
  const h = harness();
  const fetchImpl = (url, options) => {
    if (url === traffic.PA_SOURCE) return response(200, []);
    if (url === traffic.NYCDOT_SOURCE) {
      const eastern = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      }).format(new Date()).replace(',', '');
      const tsv = [
        'Id\tSpeed\tTravelTime\tStatus\tDataAsOf\tlinkId\tOwner\tTranscom_id\tBorough\tlinkName',
        ...links.map(([linkId, , name]) => `1\t${status === 0 ? 25 : 0}\t${status === 0 ? 180 : 0}\t${status}\t${eastern}\t${linkId}\tDOT\t${linkId}\tManhattan\t${name}`),
      ].join('\n');
      return { ok: true, text: async () => tsv };
    }
    return h.fetchImpl(url, options);
  };
  const fallback = await traffic.fetchTraffic(fetchImpl, { env: h.env });
  assert.equal(fallback.mapboxCount, PROBE_COUNT);
  for (const [, id] of links) {
    assert.equal(fallback.routes.find(route => route.crossingId === id).sourceName, 'Mapbox live traffic routing');
  }
  assert.equal(buildSnapshot({ traffic: fallback }).fastest, null);
  status = 0;
  const restored = await traffic.fetchTraffic(fetchImpl, { env: h.env });
  assert.equal(restored.mapboxCount, 2);
  for (const [, id] of links) {
    assert.equal(restored.routes.find(route => route.crossingId === id).sourceName, 'NYC DOT Traffic Management Center');
  }
  assert.equal(h.requests.length, PROBE_COUNT, 'working fallback cache does not mask a returning official reading');
  assert.equal(buildSnapshot({ traffic: restored }).fastest, null);
});

test('official PANYNJ and NYC DOT readings still outrank overlapping Mapbox results and unlike scopes never rank fastest', async () => {
  const pa = traffic.normalizePortAuthority([{
    crossingDisplayName: 'Lincoln Tunnel', travelDirection: 'ToNY', isDataAvailable: true,
    isCrossingClosed: false, timeStamp: '10:14 AM', routeTravelTime: 12, routeTravelTimeHist: 9,
  }], NOW);
  const dot = traffic.normalizeNycdotTraffic([
    'Id\tSpeed\tTravelTime\tStatus\tDataAsOf\tlinkId\tOwner\tTranscom_id\tBorough\tlinkName',
    '1\t23\t210\t0\t10/7/2026 10:14:00\t4456510\tMTA\t4456510\tManhattan\tQMT W Toll Plaza - Manhattan Side',
  ].join('\n'), NOW);
  assert.equal(pa.length, 1);
  assert.equal(dot.length, 1);
  const mapbox = await harness().fetch();
  mapbox.routes = [...mapbox.routes,
    { ...mapbox.routes[0], crossingId: 'lincoln', etaMinutes: 1 },
    { ...mapbox.routes[1], crossingId: 'queens-midtown', etaMinutes: 1 },
  ];
  const merged = traffic.mergeTraffic(pa, dot, mapbox, NOW);
  assert.equal(merged.routes.find(route => route.crossingId === 'lincoln'), pa[0]);
  assert.equal(merged.routes.find(route => route.crossingId === 'queens-midtown'), dot[0]);
  assert.equal(merged.mapboxCount, PROBE_COUNT-1);
  assert.equal(merged.comparable, false);
  const snapshot = buildSnapshot({ traffic: merged });
  assert.equal(snapshot.fastest, null);
  assert.equal(snapshot.routes.find(route => route.id === 'lincoln').trafficSourceName, 'Port Authority');
  assert.equal(snapshot.routes.find(route => route.id === 'queens-midtown').trafficSourceName, 'NYC DOT Traffic Management Center');
});

test('API responses with failed, partial, or unconfigured Mapbox cannot poison the CDN; LIVE retains normal caching', async t => {
  const baseline = require('../lib/nyc-crossing/baseline');
  let state;
  t.mock.method(traffic, 'fetchTraffic', async () => traffic.mergeTraffic([], [], { state, reason: 'test', routes: [] }, NOW));
  t.mock.method(baseline, 'enrichNycdotBaselines', async value => value);
  const handlerPath = require.resolve('../api/nyc-crossing');
  delete require.cache[handlerPath];
  const handler = require(handlerPath);
  for (state of ['UNAVAILABLE', 'PARTIAL', 'NOT_CONFIGURED', 'LIVE']) {
    const headers = {};
    const res = { setHeader: (key, value) => { headers[key] = value; }, status: () => res, json: value => value };
    await handler({ query: {} }, res);
    assert.equal(headers['Cache-Control'], state === 'LIVE' ? 'public, max-age=0, s-maxage=45, stale-while-revalidate=15' : 'no-store');
    assert.equal(headers['X-Robots-Tag'], 'noindex, nofollow');
  }
  delete require.cache[handlerPath];
});

function smokeSnapshot(state, reason, ids = []) {
  const routes = ids.map(id => traffic.normalizeMapboxResponse(id, routeBody(id), NOW));
  return buildSnapshot({ traffic: traffic.mergeTraffic([], [], { state, reason, routes }, NOW) });
}

test('production smoke fails authorization/request errors even when another probe is LIVE', async () => {
  const { evaluateMapboxHealth, mapboxDiagnostics } = await import('../scripts/smoke-nyc-crossing-production.mjs');
  for (const reason of ['HTTP 401 (Invalid Token)', 'Invalid Token', 'Not Authorized', 'HTTP 403', 'Forbidden', 'HTTP 422']) {
    const data = smokeSnapshot('PARTIAL', reason, ['queensboro']);
    assert.throws(() => evaluateMapboxHealth(data), error => error.fatal === true && error.message.includes(reason));
    assert.match(mapboxDiagnostics(data), /queensboro=LIVE \(source=Mapbox live traffic routing\)/);
    assert.match(mapboxDiagnostics(data), /williamsburg=UNAVAILABLE \(source=none\)/);
  }
});

test('production smoke explicitly reports temporary outages as DEGRADED and only all eight healthy probes earn PASS', async () => {
  const { evaluateMapboxHealth } = await import('../scripts/smoke-nyc-crossing-production.mjs');
  assert.equal(evaluateMapboxHealth(smokeSnapshot('UNAVAILABLE', 'queensboro: timeout; williamsburg: HTTP 503')), 'DEGRADED');
  assert.equal(evaluateMapboxHealth(smokeSnapshot('PARTIAL', 'williamsburg: timeout', ['queensboro'])), 'DEGRADED');
  assert.equal(evaluateMapboxHealth(smokeSnapshot('LIVE', 'eight live probes', PROBE_IDS)), 'PASS');
  assert.throws(() => evaluateMapboxHealth(smokeSnapshot('UNAVAILABLE', 'NoRoute')), /not a temporary/);
  assert.throws(() => evaluateMapboxHealth(smokeSnapshot('UNAVAILABLE', 'timeout; waypoint snap failure')), /route validation failed/);
  assert.throws(() => evaluateMapboxHealth(smokeSnapshot('NOT_CONFIGURED', 'not configured')), /unexpected mapboxState/);
  assert.throws(() => evaluateMapboxHealth(smokeSnapshot('LIVE', 'live', ['queensboro'])), /unavailable despite Mapbox LIVE/);
});

test('production smoke reports safely rejected overlong Queensboro alternate routes as DEGRADED without publishing an ETA',async()=>{
  const { evaluateMapboxHealth, isSafelyRejectedQueensboroDetour } = await import('../scripts/smoke-nyc-crossing-production.mjs');
  const reason = '7 of 8 fixed crossing probes returned usable live-traffic routes. '+
    'queensboro: Mapbox route-distance sanity failure: crossing probe failed sanity checks (distance 9761.855 m; allowed 1350–1850 m) (19 ms, attempt 1); '+
    'williamsburg: LIVE (14 ms, attempt 1); manhattan: LIVE (15 ms, attempt 1); '+
    'rfk: LIVE (13 ms, attempt 1); verrazzano: LIVE (12 ms, attempt 1); '+
    'brooklyn: LIVE (14 ms, attempt 1); queens-midtown: LIVE (12 ms, attempt 1); hugh-carey: LIVE (13 ms, attempt 1)';
  const remaining = PROBE_IDS.filter(id=>id!=='queensboro');
  const data = smokeSnapshot('PARTIAL', reason, remaining);
  const queensboro = data.routes.find(item=>item.id==='queensboro');
  assert.equal(queensboro.etaState,'UNAVAILABLE');
  assert.equal(queensboro.etaMinutes,null);
  assert.match(queensboro.trafficPending,/Mapbox/);
  assert.equal(isSafelyRejectedQueensboroDetour(data),true);
  assert.equal(evaluateMapboxHealth(data),'DEGRADED');
  for(const bad of [
    reason.replace('distance 9761.855','distance 1545'),
    reason.replace('distance 9761.855','distance 25001'),
    reason.replace('queensboro: Mapbox route-distance','williamsburg: Mapbox route-distance'),
    reason.replace('rfk: LIVE','rfk: NoRoute'),
    reason + '; manhattan: Mapbox waypoint snap failure'
  ]) {
    const invalid=smokeSnapshot('PARTIAL',bad,remaining);
    assert.equal(isSafelyRejectedQueensboroDetour(invalid),false);
    assert.throws(()=>evaluateMapboxHealth(invalid),/not a temporary third-party outage/);
  }
  const withFakeEta=smokeSnapshot('PARTIAL',reason,remaining);
  withFakeEta.routes.find(item=>item.id==='queensboro').etaMinutes=9.7;
  assert.equal(isSafelyRejectedQueensboroDetour(withFakeEta),false);
  assert.throws(()=>evaluateMapboxHealth(withFakeEta),/not a temporary third-party outage/);
});

test('production smoke checks each fixed probe distance limit and finite typical baseline', async () => {
  const { evaluateMapboxHealth } = await import('../scripts/smoke-nyc-crossing-production.mjs');
  for (const [id, distance] of [['queensboro', 1851], ['queens-midtown',2151], ['brooklyn',1601], ['hugh-carey',3101], ['williamsburg', 1300], ['manhattan', 3501], ['rfk', 2501], ['verrazzano', 999]]) {
    const data = smokeSnapshot('LIVE', 'live', PROBE_IDS);
    data.routes.find(route => route.id === id).probeDistanceMeters = distance;
    assert.throws(() => evaluateMapboxHealth(data), /probe distance invalid/);
  }
  const data = smokeSnapshot('LIVE', 'live', PROBE_IDS);
  data.routes.find(route => route.id === 'williamsburg').baselineMinutes = null;
  assert.throws(() => evaluateMapboxHealth(data), /baseline invalid/);
});

test('the four repaired routes must follow the correct span or tube in the correct direction', () => {
  for (const id of VERIFIED) {
    const accept = body => traffic.normalizeMapboxResponse(id,body,NOW);
    const valid=routeBody(id);
    for(const waypoint of valid.waypoints) delete waypoint.distance;
    assert.equal(accept(valid).scope, 'CROSSING_ONLY');
    const invalid = [
      body => { body.routes[0].geometry.coordinates.reverse(); },
      body => { body.routes[0].geometry.coordinates.splice(1,0,[-73.93,40.78]); },
      body => { body.routes[0].geometry.coordinates[1]=[NaN,40.745]; },
      body => { body.routes[0].geometry = routeBody(id==='brooklyn'?'queensboro':'brooklyn').routes[0].geometry; },
      body => { body.routes[0].geometry.coordinates.splice(-1,0,[...body.waypoints[0].location]); },
      body => { body.waypoints[1].location = [-73.90,40.70]; },
      body => { body.waypoints[0].distance = 80; },
      body => { body.waypoints = []; },
      body => { body.routes[0].distance = 9761.855; },
      body => { delete body.routes[0].geometry; },
    ];
    for (const mutate of invalid) {
      const body=routeBody(id);
      mutate(body);
      assert.throws(()=>accept(body), /geometry sanity failure|waypoint snap failure|route-distance sanity failure/,id);
    }
  }
});

test('skip metered requests for fresh DOT links, coalesce concurrent lookups and recover on loss',async()=>{
  const h=harness();
  const official=['queens-midtown','hugh-carey','brooklyn'].map(crossingId=>({crossingId}));
  const run=()=>traffic.fetchMapboxTraffic({fetchImpl:h.fetchImpl,env:h.env,now:NOW,official});
  const both=await Promise.all([run(),run()]);
  assert.equal(both[0],both[1]);
  assert.equal(h.requests.length,5);
  assert.ok(!h.requests.some(request=>official.some(o=>o.crossingId===request.id)));
  const full=await h.fetch();
  assert.equal(full.routes.length,8,'subset cache cannot hide a newly missing official reading');
  assert.equal((await run()).state,'LIVE');
  assert.equal(h.requests.length,13);
  const stale=await traffic.fetchMapboxTraffic({fetchImpl:h.fetchImpl,env:h.env,now:new Date(NOW.getTime()+91000)});
  assert.equal(stale.routes.length,8);
  assert.equal(h.requests.length,21,'a warm worker cannot extend the age of a shared cache entry');
});

test('a detour stays isolated and does not turn into an estimate on any other route', async()=>{
  for(const id of VERIFIED){
    traffic._internal.clearMapboxCache();
    const h=harness(key=>{
      const body=routeBody(key);
      if(key===id)body.routes[0].distance=9761.855;
      return response(200,body);
    });
    const result=await h.fetch();
    const snap=buildSnapshot({traffic:traffic.mergeTraffic([],[],result,NOW)});
    const missing=snap.routes.find(route=>route.id===id);
    assert.equal(missing.etaMinutes,null);
    assert.match(missing.trafficPending,/Mapbox/);
    assert.equal(result.routes.length,7);
    assert.equal(snap.fastest,null);
    assertNoCache(h);
  }
});
