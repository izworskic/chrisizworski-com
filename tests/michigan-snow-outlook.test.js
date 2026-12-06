'use strict';
// Michigan Snow Totals two-week outlook: ECMWF ensemble snowfall, kept apart from reports.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const O = require('../public/assets/snow-outlook-core.js');
const lib = require('../lib/snow-outlook-ecmwf.js');

const ROOT = path.join(__dirname, '..');
const ALPHABET = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter(c => c !== '\\').join('');
const NULL = ALPHABET[ALPHABET.length - 1];
const enc = values => values.map(v => (v == null ? NULL : ALPHABET[v])).join('');
const RUN = '2026-12-06T00:00:00Z';

// 3x3 grid over 46.5..46.0 N, -87.5..-87.0 W; the top-left point is water.
function payload(over = {}) {
  const field = (ge1, ge6, p50) => ({ ge1: enc([null, ge1, ge1, ge1, ge1, ge1, ge1, ge1, ge1]), ge6: enc([null, ge6, ge6, ge6, ge6, ge6, ge6, ge6, ge6]),
    p10: enc([null, 0, 0, 0, 0, 0, 0, 0, 0]), p50: enc([null, p50, p50, p50, p50, p50, p50, p50, p50]), p90: enc([null, 9, 9, 9, 9, 9, 9, 9, 9]) });
  return {
    schema: 'mi-ecmwf-ens-snowfall/1', status: 'ok', run: RUN, members: 50, snow_ratio: 10,
    windows: [{ id: 'd7', step_hours: 168, ends: '2026-12-13T00:00:00Z' }, { id: 'd15', step_hours: 360, ends: '2026-12-21T00:00:00Z' }],
    attribution: 'Contains modified ECMWF open data (IFS ensemble forecast). © European Centre for Medium-Range Weather Forecasts (ECMWF), 2026. Licensed under CC BY 4.0.',
    license: 'CC-BY-4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/',
    encoding: { alphabet: ALPHABET, null: NULL, max: ALPHABET.length - 2 },
    grid: { name: 'test', north: 46.5, south: 46, west: -87.5, east: -87, dlat: 0.25, dlon: 0.25, nlat: 3, nlon: 3 },
    fields: { d7: field(31, 2, 2), d15: field(48, 20, 6) },
    ...over,
  };
}
const gz = p => zlib.gzipSync(Buffer.from(JSON.stringify(p)));
const stations = [{ id: 'A', name: 'Test station', region: 'central-western-up', lat: 46.25, lon: -87.25 }, { id: 'B', name: 'Far away', region: 'southeast', lat: 42.3, lon: -83 }];

test('outlook core decodes the grid and answers the nearest land point, skipping water', () => {
  const grid = O.decodePayload(payload());
  const o = O.at(grid, 46.25, -87.25);
  assert.deepEqual(o.d7, { ge1: 31, ge6: 2, p10: 0, p50: 2, p90: 9 });
  assert.equal(o.d15.ge6, 20);
  const corner = O.at(grid, 46.5, -87.5);
  assert.notDeepEqual([corner.point.lat, corner.point.lon], [46.5, -87.5]);
  assert.equal(O.at(grid, 42.3, -83), null);
  assert.equal(O.windowText(o.d7, 50, 'Sat, Dec 12', 89), '31 of 50 runs bring 1 in. or more by Sat, Dec 12 (most runs 0 to 9 in.), 2 bring 6 in. or more');
});

test('outlook core picks the nearest land point in miles, not the first ring with land', () => {
  // 3 x 5 grid; only a one-cell diagonal (ge1 11) and a two-cell east point (ge1 22) are land.
  const cells = Array(15).fill(null); cells[1] = 11; cells[9] = 22;
  const f = { ge1: enc(cells), ge6: enc(cells.map(v => (v == null ? null : 0))), p10: enc(cells.map(v => (v == null ? null : 0))),
    p50: enc(cells.map(v => (v == null ? null : 1))), p90: enc(cells.map(v => (v == null ? null : 2))) };
  const grid = O.decodePayload(payload({ grid: { name: 't', north: 46.5, south: 46, west: -87.5, east: -86.5, dlat: 0.25, dlon: 0.25, nlat: 3, nlon: 5 },
    windows: [{ id: 'd7', step_hours: 168, ends: '2026-12-13T00:00:00Z' }], fields: { d7: f } }));
  const o = O.at(grid, 46.25, -86.88);
  assert.equal(o.d7.ge1, 22);
  assert.deepEqual([o.point.lat, o.point.lon], [46.25, -86.5]);
});

test('outlook core refuses malformed files', () => {
  assert.throws(() => O.decodePayload(payload({ schema: 'x' })), /schema/);
  const bad = payload(); bad.fields.d7.ge1 = '##';
  assert.throws(() => O.decodePayload(bad), /wrong size/);
});

test('outlook view lists stations, carries ECMWF credit and drops stale or missing runs', () => {
  const loaded = lib.parse(gz(payload()));
  const v = lib.view(loaded, stations, Date.parse(RUN) + 10 * 3600e3);
  assert.equal(v.available, true);
  assert.equal(v.kind, 'forecast');
  assert.deepEqual(v.stations.map(s => s.id), ['A']);
  assert.match(v.attribution, /ECMWF/);
  assert.equal(v.license, 'CC-BY-4.0');
  assert.match(v.notes.outlook, /not a report/);
  assert.equal(lib.view(loaded, stations, Date.parse(RUN) + 43 * 3600e3).reason, 'stale_run');
  assert.equal(lib.view(null, stations, Date.now()).reason, 'not_published');
});

test('?view=outlook serves the outlook through the existing function', async t => {
  lib._reset();
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(RUN) + 10 * 3600e3 });
  const realFetch = global.fetch;
  let calls = 0;
  global.fetch = async url => { if (String(url) === lib.DEFAULT_URL) { calls++; return new Response(gz(payload()), { status: 200 }); } throw new Error('offline test'); };
  t.after(() => { global.fetch = realFetch; lib._reset(); });
  const handler = require('../api/michigan-snow-totals.js');
  let body = null, status = 0; const headers = {};
  await handler({ method: 'GET', query: { view: 'outlook' }, url: '/api/michigan-snow-totals?view=outlook' },
    { setHeader(k, v) { headers[k] = v; }, status(s) { status = s; return this; }, json(b) { body = b; return this; } });
  assert.equal(status, 200);
  assert.equal(calls, 1);
  assert.equal(body.available, true);
  assert.equal(headers['X-Robots-Tag'], 'noindex, nofollow');
  assert.ok(body.outlook && body.outlook.fields.d15);
});

test('?view=outlook says unavailable instead of failing when the file cannot be read', async t => {
  lib._reset();
  const realFetch = global.fetch;
  global.fetch = async () => { throw new Error('offline test'); };
  t.after(() => { global.fetch = realFetch; lib._reset(); });
  const handler = require('../api/michigan-snow-totals.js');
  let body = null, status = 0;
  await handler({ method: 'GET', query: { view: 'outlook' }, url: '/api/michigan-snow-totals?view=outlook' },
    { setHeader() {}, status(s) { status = s; return this; }, json(b) { body = b; return this; } });
  assert.equal(status, 200);
  assert.equal(body.available, false);
});

test('the page labels the outlook as a forecast and credits ECMWF', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/michigan-snow-totals/index.html'), 'utf8');
  const section = html.slice(html.indexOf('id="outlook"'), html.indexOf('</section>', html.indexOf('id="outlook"')));
  assert.match(section, /data-no-ads/);
  assert.match(section, /A forecast, not a report/);
  assert.match(section, /Contains modified ECMWF open data/);
  assert.match(section, /creativecommons\.org\/licenses\/by\/4\.0/);
  assert.match(html, /\/assets\/snow-outlook-core\.js/);
  const js = fs.readFileSync(path.join(ROOT, 'public/assets/michigan-snow-totals.js'), 'utf8');
  assert.match(js, /Snow outlook \(forecast, not a report\)/);
});

test('the page drops a shown outlook once its run passes the age limit', () => {
  const js = fs.readFileSync(path.join(ROOT, 'public/assets/michigan-snow-totals.js'), 'utf8');
  assert.match(js, /outlookShown && state\.outlook && window\.SnowOutlook\) deadlines\.push\(Date\.parse\(state\.outlook\.run\) \+ window\.SnowOutlook\.MAX_RUN_AGE_HOURS/);
  assert.match(js, /if \(outlookShown && !outlookReady\(\)\) \{ outlookShown = false; renderOutlook\(\); renderTown\(true\); \}/);
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/ecmwf-snow-outlook.yml'), 'utf8');
  assert.match(wf, /id: build\n(?:.*\n)*?\s+shell: bash\n/);
});

test('the outlook adds no Vercel function and publishes outside main', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'api/snow-outlook-ecmwf.js')), 'helpers stay out of api/, where every file is a function');
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/ecmwf-snow-outlook.yml'), 'utf8');
  assert.match(wf, /gh release upload/);
  assert.doesNotMatch(wf, /git push/);
  assert.match(wf, /repository: izworskic\/national-white-christmas\n\s+ref: [0-9a-f]{40}\n/);
  assert.match(lib.DEFAULT_URL, /releases\/download\/ecmwf-snow-outlook\/michigan-snow-outlook\.json\.gz$/);
});
