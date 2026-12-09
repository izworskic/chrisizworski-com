import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { AIRPORT_COORDS } from '../lib/holiday-travel/airport-coords.mjs';
import { LAYERS, WSSI_P, collectStormOdds, contours, coveredDates, latestRun, parseRunTime, pointQuery,
  runQuery, stormCodes, summarizeDays, windowFor } from '../lib/holiday-travel/storm-odds.mjs';
import handler from '../api/holiday-airport-weather.js';

const HOUR = 3600000;
// Attribute shape copied from NOAA's live WSSI-P layer 10 query on Dec 9, 2026:
// {"prob":5.0,"inittime":"12Z 2026/12/09","fcsthr":"024","validstart":"12Z 2026/12/09",
//  "validend":"12Z 2026/12/10","validstartdatetime":1796817600000,"validenddatetime":1796904000000}
const RUN_TEXT = '12Z 2026/12/09';
const RUN = 1796817600000;
const feature = (prob, hoursAfterRun, inittime = RUN_TEXT) => ({ attributes: { prob, inittime, validstartdatetime: RUN + hoursAfterRun * HOUR } });

// A run text for the most recent 6-hour cycle, so API tests do not depend on the calendar.
function currentRun() {
  const t = Math.floor((Date.now() - HOUR) / (6 * HOUR)) * 6 * HOUR;
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return { text: p(d.getUTCHours()) + 'Z ' + d.getUTCFullYear() + '/' + p(d.getUTCMonth() + 1) + '/' + p(d.getUTCDate()), ms: t };
}

function fakeNoaa({ point = () => [], run = [{ attributes: { inittime: RUN_TEXT } }], fail = () => false } = {}) {
  const calls = [];
  const fetcher = async (url) => {
    calls.push(url);
    assert.ok(url.startsWith(WSSI_P + '/'), 'only the NOAA WSSI-P service is called');
    if (fail(url)) return { ok: false, status: 500, json: async () => ({}) };
    const q = new URL(url).searchParams;
    const layer = Number(url.slice(WSSI_P.length + 1).split('/')[0]);
    if (layer === LAYERS.run) return { ok: true, json: async () => ({ features: run }) };
    const [lon, lat] = q.get('geometry').split(',').map(Number);
    return { ok: true, json: async () => ({ features: point(layer, lat, lon) }) };
  };
  return { fetcher, calls };
}

test('NOAA run times and 24-hour windows follow the live product', () => {
  assert.equal(parseRunTime(RUN_TEXT), RUN);
  assert.equal(parseRunTime('12Z 2026/02/30'), null);
  assert.equal(parseRunTime('2026-12-09T12:00:00Z'), null);
  assert.equal(latestRun({ features: [{ attributes: { inittime: '06Z 2026/12/09' } }, { attributes: { inittime: RUN_TEXT } }] }), RUN);
  assert.equal(latestRun({ features: [] }), null);
  // Travel days map to the window starting 06Z, midnight Central.
  assert.equal(new Date(windowFor('2026-12-12', RUN)).toISOString(), '2026-12-12T06:00:00.000Z');
  // The run's own day uses its first window (12Z), which shares 18 hours with that day.
  assert.equal(new Date(windowFor('2026-12-09', RUN)).toISOString(), '2026-12-09T12:00:00.000Z');
  // Windows start every 6 hours up to 144 hours after the run (forecast hour 168).
  assert.equal(new Date(windowFor('2026-12-15', RUN)).toISOString(), '2026-12-15T06:00:00.000Z');
  assert.equal(windowFor('2026-12-16', RUN), null);
  assert.equal(windowFor('2026-12-08', RUN), null);
  assert.deepEqual(coveredDates(RUN), ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
});

test('point odds take the highest contour per window and ignore other runs', () => {
  const mod = contours({ features: [feature(5, 66), feature(20, 66), feature(30, 66), feature(10, 90), feature(60, 66, '06Z 2026/12/09')] }, RUN);
  const maj = contours({ features: [feature(5, 66), feature(10, 66)] }, RUN);
  const days = summarizeDays(mod, maj, RUN);
  const dec12 = days.find((d) => d.date === '2026-12-12');
  assert.equal(dec12.windowStart, '2026-12-12T06:00:00.000Z');
  assert.equal(dec12.windowEnd, '2026-12-13T06:00:00.000Z');
  assert.equal(dec12.moderate, 30, 'older run contour (60) is dropped');
  assert.equal(dec12.major, 10);
  const dec13 = days.find((d) => d.date === '2026-12-13');
  assert.equal(dec13.moderate, 10);
  assert.equal(dec13.major, 0, 'no contour means under 5%');
  assert.throws(() => contours({ features: [{ attributes: { prob: 'x', validstartdatetime: RUN } }] }, RUN));
  assert.throws(() => contours({ features: [{ attributes: { prob: 140, validstartdatetime: RUN } }] }, RUN));
});

test('collection queries only the route airports, flags gaps and never calls outside the lower 48', async () => {
  const now = new Date(RUN + 3 * HOUR);
  const { fetcher, calls } = fakeNoaa({
    point: (layer, lat) => lat > 41 && lat < 42.5 && layer === LAYERS.moderate ? [feature(40, 66), feature(50, 66)] : [],
    fail: (url) => url.includes(encodeURIComponent(AIRPORT_COORDS.DTW[1] + ',' + AIRPORT_COORDS.DTW[0]))
  });
  const result = await collectStormOdds(['DTW', 'HNL', 'ORD'], now, fetcher);
  assert.equal(result.status, 'available');
  assert.equal(result.issuedAt, '2026-12-09T12:00:00.000Z');
  assert.equal(result.source, 'NOAA/NWS Weather Prediction Center');
  const [dtw, hnl, ord] = result.airports;
  assert.deepEqual(dtw.errors, ['WSSI_AIRPORT_UNAVAILABLE']);
  assert.equal(hnl.coverage, false);
  assert.deepEqual(hnl.days, []);
  assert.equal(ord.days.find((d) => d.date === '2026-12-12').moderate, 50);
  assert.equal(calls.filter((u) => u.includes(String(AIRPORT_COORDS.HNL[0]))).length, 0, 'no Honolulu query');
  assert.equal(calls.length, 1 + 2 * 2, 'one run query plus two layers for each lower-48 airport');
  assert.equal(calls[0], runQuery());
  assert.ok(calls.includes(pointQuery(LAYERS.major, AIRPORT_COORDS.ORD[0], AIRPORT_COORDS.ORD[1])));
});

test('a slow run lookup does not blank odds the point answers already carry', async () => {
  const now = new Date(RUN + 3 * HOUR);
  const { fetcher } = fakeNoaa({ point: (layer) => layer === LAYERS.moderate ? [feature(20, 66)] : [], fail: (url) => url === runQuery() });
  const result = await collectStormOdds(['ORD'], now, fetcher);
  assert.equal(result.status, 'available');
  assert.equal(result.issuedAt, '2026-12-09T12:00:00.000Z');
  assert.equal(result.airports[0].days.find((d) => d.date === '2026-12-12').moderate, 20);
  // The one-row run lookup is cut off by design; that is not an error.
  const oneRow = async (url) => url === runQuery()
    ? { ok: true, json: async () => ({ features: [{ attributes: { inittime: RUN_TEXT } }], exceededTransferLimit: true }) }
    : { ok: true, json: async () => ({ features: [] }) };
  const quiet = await collectStormOdds(['ORD'], now, oneRow);
  assert.equal(quiet.status, 'available');
  assert.ok(quiet.airports[0].days.every((d) => d.moderate === 0 && d.major === 0), 'no contour anywhere on the route');
  assert.match(runQuery(), /resultRecordCount=1/);
  assert.match(runQuery(), /orderByFields=idp_filedate\+DESC/);
});

test('an empty, failed, malformed or old NOAA run is never shown as low odds', async () => {
  const now = new Date(RUN + 3 * HOUR);
  assert.equal((await collectStormOdds(['ORD'], now, fakeNoaa({ run: [] }).fetcher)).status, 'unavailable');
  assert.equal((await collectStormOdds(['ORD'], now, fakeNoaa({ fail: () => true }).fetcher)).status, 'unavailable');
  const arcError = async () => ({ ok: true, json: async () => ({ error: { code: 400, message: 'Invalid query' } }) });
  assert.equal((await collectStormOdds(['ORD'], now, arcError)).status, 'unavailable');
  const truncated = fakeNoaa();
  const cut = async (url, init) => url === runQuery() ? truncated.fetcher(url, init) : { ok: true, json: async () => ({ features: [], exceededTransferLimit: true }) };
  assert.deepEqual((await collectStormOdds(['ORD'], now, cut)).airports[0].errors, ['WSSI_AIRPORT_UNAVAILABLE']);
  // NOAA mid-update: the run list already names 18Z, but this airport's layer still holds 12Z contours.
  const behind = fakeNoaa({ run: [{ attributes: { inittime: '18Z 2026/12/09' } }], point: () => [feature(40, 66)] });
  const lagging = await collectStormOdds(['ORD'], now, behind.fetcher);
  assert.equal(lagging.status, 'available');
  assert.deepEqual(lagging.airports[0].errors, ['WSSI_AIRPORT_UNAVAILABLE'], 'older-run contours are not read as under 5%');
  assert.throws(() => contours({ features: [feature(40, 66)] }, RUN + 6 * HOUR), /WSSI_RUN_MISMATCH/);
  const old = await collectStormOdds(['ORD'], new Date(RUN + 40 * HOUR), fakeNoaa().fetcher);
  assert.equal(old.status, 'stale');
  assert.deepEqual(old.airports, []);
});

test('edge API accepts only one canonical route key and caches available odds for an hour', async () => {
  assert.deepEqual(stormCodes('?view=storm&codes=LGA,ORD'), ['LGA', 'ORD']);
  assert.deepEqual(stormCodes('?view=storm&codes=DTW%2CMSP%2cORD'), ['DTW', 'MSP', 'ORD'], 'encoded commas');
  for (const bad of ['?view=storm', '?view=storm&codes=ORD,LGA', '?view=storm&codes=ORD,ORD', '?view=storm&codes=ord',
    '?view=storm&codes=ATL,DTW,LGA,ORD', '?view=storm&codes=ZZZ', '?view=storm&codes=ORD&x=1']) {
    assert.equal(stormCodes(bad), null, bad);
    const response = await handler(new Request('https://example.org/api/holiday-airport-weather' + bad));
    assert.equal(response.status, 400, bad);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  const run = currentRun();
  const original = globalThis.fetch;
  const live = (failPoints) => fakeNoaa({
    run: [{ attributes: { inittime: run.text } }],
    point: () => [{ attributes: { prob: 20, inittime: run.text, validstartdatetime: run.ms + 24 * HOUR } }],
    fail: (url) => failPoints && url !== runQuery()
  }).fetcher;
  try {
    globalThis.fetch = live(false);
    let response = await handler(new Request('https://example.org/api/holiday-airport-weather?view=storm&codes=LGA,ORD'));
    let body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.status, 'available');
    assert.match(response.headers.get('x-robots-tag'), /noindex/);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=0, s-maxage=3600, stale-while-revalidate=1800');
    globalThis.fetch = live(true);
    response = await handler(new Request('https://example.org/api/holiday-airport-weather?view=storm&codes=LGA,ORD'));
    body = await response.json();
    assert.equal(body.status, 'available');
    assert.deepEqual(body.airports.map((a) => a.errors.length), [1, 1]);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=0, s-maxage=120', 'a NOAA blip is not cached for an hour');
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    response = await handler(new Request('https://example.org/api/holiday-airport-weather?view=storm&codes=ORD'));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=0, s-maxage=120');
  } finally { globalThis.fetch = original; }
  const src = fs.readFileSync('api/holiday-airport-weather.js', 'utf8');
  assert.ok(src.includes("search === '?view=faa'"), 'FAA key unchanged');
});

test('committed airport coordinates match the BTS airport list', () => {
  const run = spawnSync(process.execPath, ['scripts/holiday-travel/build-airport-coords.mjs', '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  for (const code of ['HNL', 'ANC', 'SJU', 'STT']) assert.equal(AIRPORT_COORDS[code][2], 0, code);
  for (const code of ['ORD', 'LGA', 'EYW', 'SEA', 'BGR']) assert.equal(AIRPORT_COORDS[code][2], 1, code);
  for (const path of ['lib/holiday-travel/storm-odds.mjs', 'lib/holiday-travel/airport-coords.mjs', 'scripts/holiday-travel/build-airport-coords.mjs']) {
    assert.doesNotMatch(fs.readFileSync(path, 'utf8'), /—/, path);
  }
});
