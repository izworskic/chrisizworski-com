'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const gov = require('../lib/gov-weather.cjs');
const fx = require('./helpers/gov-weather-fixtures.cjs');
const H = 3600000;

test('no hub tool calls the Open-Meteo API any more', () => {
  const root = path.join(__dirname, '..');
  const files = ['api/beaches.js', 'api/michigan-rockhounding.js', 'api/shed-antlers.js', 'lib/shed-snow-retreat.cjs',
    'lib/detroit-outdoors/regional-discovery.js', 'lib/fall-color/data.js', 'lib/gov-weather.cjs'];
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /api\.open-meteo\.com/, f);
});

test('only NWS and NOAA ACIS hosts can be fetched, with a generic User-Agent', async () => {
  await assert.rejects(gov.getJson('https://api.open-meteo.com/v1/forecast', {fetchFn: async () => fx.json({})}), /UNTRUSTED_SOURCE/);
  let headers = null;
  await gov.getJson('https://api.weather.gov/alerts/active', {fetchFn: async (u, o) => { headers = o.headers; return fx.json({}); }});
  assert.match(headers['User-Agent'], /^ChrisIzworski outdoor tools \(https:\/\/chrisizworski\.com\/\)$/);
  assert.doesNotMatch(headers['User-Agent'], /@/);
  await assert.rejects(gov.getJson('https://api.weather.gov/x', {fetchFn: async () => fx.json({}, 503)}), /UPSTREAM_503/);
});

test('grid layers expand to hours, convert units and never count an accumulation twice', () => {
  const start = Date.parse('2026-12-06T12:00:00Z');
  const temp = gov.expand({uom: 'wmoUnit:degC', values: [{validTime: '2026-12-06T12:00:00+00:00/PT3H', value: 0}]}, (v, u) => (u.includes('degc') ? v * 9 / 5 + 32 : null));
  assert.deepEqual([...temp.keys()], [start, start + H, start + 2 * H]);
  assert.equal(temp.get(start + H), 32);
  const props = fx.gridPayload({startMs: start, hours: 12, tempC: 10, windKmh: 16.09344, gustKmh: 32.18688}).properties;
  props.quantitativePrecipitation = {uom: 'wmoUnit:mm', values: [{validTime: '2026-12-06T12:00:00+00:00/PT6H', value: 25.4}]};
  const hours = gov.hourlyFromGrid(props, start, start + 11 * H);
  assert.equal(hours.length, 12);
  assert.equal(hours[0].tempF, 50);
  assert.equal(hours[0].windMph, 10);
  assert.equal(hours[0].gustMph, 20);
  const rain = hours.slice(0, 6).reduce((a, h) => a + h.precipIn, 0);
  assert.ok(Math.abs(rain - 1) < 0.01, 'a 6-hour inch stays an inch');
  props.temperature.uom = 'wmoUnit:K';
  assert.equal(gov.hourlyFromGrid(props, start, start + 2 * H).length, 0, 'unknown units are dropped, not guessed');
});

test('weather codes follow the NWS weather grid, ignore slight chances and fall back to sky cover', () => {
  assert.equal(gov.codeFromWeather([{coverage: 'slight_chance', weather: 'thunderstorms'}]), null);
  assert.equal(gov.codeFromWeather([{coverage: 'chance', weather: 'rain_showers', intensity: 'light'}]), 80);
  assert.equal(gov.codeFromWeather([{coverage: 'likely', weather: 'snow', intensity: 'heavy'}, {coverage: 'chance', weather: 'rain'}]), 75);
  assert.equal(gov.codeFromWeather([{coverage: 'areas', weather: 'fog'}]), 45);
  assert.equal(gov.codeFromWeather([{coverage: 'chance', weather: 'thunderstorms'}]), 95);
  assert.deepEqual([5, 30, 50, 90].map(gov.codeFromSky), [0, 1, 2, 3]);
  assert.equal(gov.codeFromSky(null), null);
});

test('daily rows use NWS high and low periods, and leave a partial afternoon empty', () => {
  const start = Date.parse('2026-12-06T05:00:00Z'); // midnight in Detroit
  const props = fx.gridPayload({startMs: start, hours: 72, tempC: (i) => (i % 24 < 12 ? 0 : 5), pop: (i) => (i < 24 ? 40 : 10)}).properties;
  props.maxTemperature.values = [{validTime: '2026-12-07T12:00:00+00:00/PT13H', value: 7}];
  props.minTemperature.values = [{validTime: '2026-12-07T00:00:00+00:00/PT14H', value: -3}];
  const hours = gov.hourlyFromGrid(props, start, start + 71 * H);
  const [d6, d7] = gov.dailyFromGrid(props, hours, ['2026-12-06', '2026-12-07'], {lat: 43.6, lon: -83.9});
  assert.equal(Math.round(d7.hi * 10) / 10, 44.6);
  assert.equal(Math.round(d7.lo * 10) / 10, 26.6);
  assert.equal(d6.popMax, 40);
  assert.ok(Number.isFinite(d6.hi), 'a fully covered afternoon gives a high');
  const late = hours.filter((h) => h.t >= Date.parse('2026-12-06T23:00:00Z'));
  const [partial] = gov.dailyFromGrid({...props, maxTemperature: {uom: 'wmoUnit:degC', values: []}}, late, ['2026-12-06'], {lat: 43.6, lon: -83.9});
  assert.equal(partial.hi, null, 'evening-only hours never pretend to be the day\'s high');
});

test('sunrise and sunset come from the NOAA solar equations', () => {
  const s = gov.sunTimes('2026-12-06', 43.5945, -83.8889); // Bay City
  assert.equal(gov.localStamp(s.sunrise), '2026-12-06T07:54');
  assert.equal(gov.localStamp(s.sunset), '2026-12-06T16:59');
  const polar = gov.sunTimes('2026-12-21', 78, 15);
  assert.equal(polar.sunrise, null);
});

test('observations bin to the hour, keep the reading nearest the mark and drop failed QC', () => {
  const rows = gov.binObservations([
    {properties: {timestamp: '2026-12-06T11:53:00+00:00', windSpeed: {unitCode: 'wmoUnit:km_h-1', value: 16.09344, qualityControl: 'V'}, windDirection: {unitCode: 'wmoUnit:degree_(angle)', value: 300, qualityControl: 'V'}, temperature: {unitCode: 'wmoUnit:degC', value: 0, qualityControl: 'V'}}},
    {properties: {timestamp: '2026-12-06T12:20:00+00:00', windSpeed: {unitCode: 'wmoUnit:km_h-1', value: 80, qualityControl: 'V'}}},
    {properties: {timestamp: '2026-12-06T12:53:00+00:00', windSpeed: {unitCode: 'wmoUnit:km_h-1', value: 999, qualityControl: 'X'}, temperature: {unitCode: 'wmoUnit:degC', value: 1, qualityControl: 'V'}}}
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].t, Date.parse('2026-12-06T12:00:00Z'));
  assert.equal(rows[0].windMph, 10);
  assert.equal(rows[0].dirDeg, 300);
  assert.equal(rows[0].tempF, 32);
  assert.equal(rows[1].windMph, null, 'rejected QC is missing, not 999');
});

test('observed wind comes from the nearest station with enough hours, never a distant one', async () => {
  gov._caches.pointCache.clear(); gov._caches.stationCache.clear();
  const now = Date.parse('2026-12-06T18:00:00Z');
  const fetchFn = async (url) => {
    url = String(url);
    if (url.includes('/points/')) return fx.json(fx.pointPayload(45, -84));
    if (url.endsWith('/stations')) return fx.json(fx.stationsPayload(45, -84, ['KGAP', 'KOK1']));
    if (url.includes('/stations/KGAP/')) return fx.json(fx.observationsPayload({endMs: now, hours: 20}));
    if (url.includes('/stations/KOK1/')) return fx.json(fx.observationsPayload({endMs: now, hours: 74}));
    throw new Error('unexpected ' + url);
  };
  const obs = await gov.observedHourly(45, -84, {hours: 72, minHours: 54, fetchFn, now});
  assert.equal(obs.station.id, 'KOK1');
  assert.ok(obs.rows.length >= 72);
  gov._caches.pointCache.clear(); gov._caches.stationCache.clear();
  const none = await gov.observedHourly(45, -84, {hours: 72, minHours: 54, maxKm: 1, fetchFn, now});
  assert.equal(none, null);
});

test('a stale or incomplete forecast grid is refused', async () => {
  gov._caches.pointCache.clear();
  const now = Date.parse('2026-12-06T18:00:00Z');
  const old = fx.gridPayload({startMs: now - 30 * H, updateMs: now - 30 * H});
  const fetchFn = async (url) => (String(url).includes('/points/') ? fx.json(fx.pointPayload(45, -84)) : fx.json(old));
  await assert.rejects(gov.grid(45, -84, {fetchFn, now}), /GRID_STALE/);
  await assert.rejects(gov.grid(45, -84, {fetchFn: async (url) => (String(url).includes('/points/') ? fx.json(fx.pointPayload(45, -84)) : fx.json({properties: {}})), now}), /GRID_INCOMPLETE/);
});

test('ACIS gridded temperatures parse per date and drop the missing-value code', async () => {
  let asked = null;
  const fetchFn = async (url) => { asked = new URL(String(url)); return fx.json({data: [['2026-12-01', 30, 18], ['2026-12-02', -999, 'M']]}); };
  const out = await gov.gridDailyTemps(44.5, -84.7, '2026-12-01', '2026-12-02', {fetchFn});
  assert.equal(asked.hostname, 'data.rcc-acis.org');
  const p = JSON.parse(asked.searchParams.get('params'));
  assert.equal(p.grid, '1');
  assert.deepEqual(out.get('2026-12-01'), {hi: 30, lo: 18});
  assert.deepEqual(out.get('2026-12-02'), {hi: null, lo: null});
});

test('fall color weather: 14 ACIS days, today from station plus forecast, then six forecast days', async (t) => {
  gov._caches.pointCache.clear(); gov._caches.stationCache.clear();
  const now = Date.parse('2026-10-08T18:00:00Z'); // 2 PM in Detroit
  const days = Array.from({length: 14}, (_, i) => gov.addDays('2026-10-08', i - 14));
  t.mock.method(globalThis, 'fetch', async (url) => {
    url = String(url);
    if (url.includes('rcc-acis')) return new Response(JSON.stringify({data: days.map((d) => [d, 62, 40])}));
    if (url.includes('/points/')) { const [la, lo] = url.split('/points/')[1].split(',').map(Number); return new Response(JSON.stringify(fx.pointPayload(la, lo, 'APX', Math.round(la * 100), Math.round(-lo * 100)))); }
    if (url.endsWith('/stations')) { const [x, y] = url.split('/APX/')[1].split('/')[0].split(',').map(Number); return new Response(JSON.stringify(fx.stationsPayload(x / 100, -y / 100, ['KTVC']))); }
    if (url.includes('/observations')) return new Response(JSON.stringify(fx.observationsPayload({endMs: now, hours: 26, tempC: (i) => (i > 8 ? 1 : 10)})));
    if (url.includes('/gridpoints/')) return new Response(JSON.stringify(fx.gridPayload({startMs: now - 6 * H, hours: 200, tempC: 12, updateMs: now})));
    throw new Error('unexpected ' + url);
  });
  const {getWeatherAll} = require('../lib/fall-color/data.js');
  const rows = await getWeatherAll(now);
  const withSummary = rows.filter((r) => r.summary);
  assert.equal(withSummary.length, 8, 'every region gets a summary');
  const s = withSummary[0].summary;
  assert.equal(s.coolNights, 15, 'fourteen 40 F nights plus this morning\'s observed low');
  assert.equal(s.frostRecent, false);
  assert.equal(withSummary[0].forecast.length, 7);
});

test('Detroit regional discovery reads today from the NWS point forecast', async () => {
  gov._caches.pointCache.clear();
  const src = fs.readFileSync(path.join(__dirname, '../lib/detroit-outdoors/regional-discovery.js'), 'utf8');
  assert.match(src, /gov\.grid\(/);
  assert.match(src, /sourceUrl:"https:\/\/www\.weather\.gov\/documentation\/services-web-api"/);
});

test('a strong current wind with no direction never reaches the rockhounding engine', async () => {
  gov._caches.pointCache.clear(); gov._caches.stationCache.clear();
  const now = Date.parse('2026-12-06T18:00:00Z');
  const fetchFn = async (url) => {
    url = String(url);
    if (url.includes('/points/')) return fx.json(fx.pointPayload(45, -84));
    if (url.endsWith('/stations')) return fx.json(fx.stationsPayload(45, -84, ['KDIR']));
    // The newest 4 hours (NWS lists newest first) report 50 km/h with the direction rejected by QC.
    const payload = fx.observationsPayload({endMs: now, hours: 74, windKmh: (i) => (i < 4 ? 50 : 10)});
    for (const f of payload.features.slice(0, 4)) f.properties.windDirection = {unitCode: 'wmoUnit:degree_(angle)', value: 999, qualityControl: 'X'};
    return fx.json(payload);
  };
  const obs = await gov.observedHourly(45, -84, {hours: 72, minHours: 54, requireVector: true, fetchFn, now});
  assert.equal(obs, null, 'latest usable vector is over two hours old, so the station is refused');
  gov._caches.pointCache.clear(); gov._caches.stationCache.clear();
  const loose = await gov.observedHourly(45, -84, {hours: 72, minHours: 54, fetchFn, now});
  assert.ok(loose, 'temperature-only callers can still use the station');
});

test('a slow upstream cannot run past the batch budget, and finished rows are kept', async () => {
  const started = Date.now();
  const rows = await gov.mapLimit([1, 2, 3], 3, (n) => (n === 2 ? new Promise(() => {}) : Promise.resolve(n * 10)), {deadlineMs: 50});
  assert.ok(Date.now() - started < 1000);
  assert.deepEqual(rows.map((r) => r.status), ['fulfilled', 'rejected', 'fulfilled']);
  assert.equal(rows[2].value, 30);
  assert.match(rows[1].reason.message, /DEADLINE/);
});

test('fall color leaves today\'s low empty when the station missed the overnight hours', async (t) => {
  gov._caches.pointCache.clear(); gov._caches.stationCache.clear();
  const now = Date.parse('2026-10-08T18:00:00Z'); // 2 PM in Detroit
  const days = Array.from({length: 14}, (_, i) => gov.addDays('2026-10-08', i - 14));
  t.mock.method(globalThis, 'fetch', async (url) => {
    url = String(url);
    if (url.includes('rcc-acis')) return new Response(JSON.stringify({data: days.map((d) => [d, 62, 40])}));
    if (url.includes('/points/')) { const [la, lo] = url.split('/points/')[1].split(',').map(Number); return new Response(JSON.stringify(fx.pointPayload(la, lo, 'APX', Math.round(la * 100), Math.round(-lo * 100)))); }
    if (url.endsWith('/stations')) { const [x, y] = url.split('/APX/')[1].split('/')[0].split(',').map(Number); return new Response(JSON.stringify(fx.stationsPayload(x / 100, -y / 100, ['KGAP']))); }
    if (url.includes('/observations')) {
      // Reports only from 10 AM to 2 PM local (14:00 to 18:00 UTC).
      const p = fx.observationsPayload({endMs: now, hours: 4, tempC: 12});
      return new Response(JSON.stringify(p));
    }
    if (url.includes('/gridpoints/')) return new Response(JSON.stringify(fx.gridPayload({startMs: now - 6 * H, hours: 200, tempC: 12, updateMs: now})));
    throw new Error('unexpected ' + url);
  });
  const {getWeatherAll} = require('../lib/fall-color/data.js');
  const rows = await getWeatherAll(now);
  assert.ok(rows.every((r) => r.summary === null), 'no overnight evidence, no 15-day summary');
  assert.ok(rows.every((r) => Array.isArray(r.forecast) && r.forecast.length === 7), 'the forecast still shows');
});
