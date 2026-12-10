const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sd = require('../lib/snow-day.cjs');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/snow-day-calculator/index.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/assets/snow-day-calculator.js'), 'utf8');
const climate = require('../data/snow-day/normal-snow.json');

test('closing threshold rises with local snow normal and stays inside 1.5 to 12 inches', () => {
  let prev = 0;
  for (const n of [0, 2, 10, 25, 45, 60, 95, 140, 200]) {
    const t = sd.closingThresholdInches(n);
    assert.ok(t >= 1.5 && t <= 12, String(t));
    assert.ok(t >= prev);
    prev = t;
  }
  assert.ok(sd.coldThresholdF(200) < sd.coldThresholdF(2), 'snowier places tolerate colder wind chills');
});

test('more snow, ice or cold never lowers the estimate', () => {
  const base = {normalSeasonalIn: 45, date: '2027-01-12'};
  let prev = 0;
  for (const s of [0, 1, 2, 4, 6, 8, 12]) {
    const p = sd.score({...base, overnightSnowIn: s}).percent;
    assert.ok(p >= prev, `snow ${s}`);
    prev = p;
  }
  prev = 0;
  for (const i of [0, 0.02, 0.05, 0.12, 0.3]) {
    const p = sd.score({...base, iceIn: i}).percent;
    assert.ok(p >= prev, `ice ${i}`);
    prev = p;
  }
  prev = 0;
  for (const c of [20, 0, -15, -25, -40]) {
    const p = sd.score({...base, minChillF: c}).percent;
    assert.ok(p >= prev, `chill ${c}`);
    prev = p;
  }
});

test('the same snow means more where snow is rare', () => {
  const south = sd.score({overnightSnowIn: 2, normalSeasonalIn: 2}).percent;
  const north = sd.score({overnightSnowIn: 2, normalSeasonalIn: 95}).percent;
  assert.ok(south > north);
  assert.ok(sd.score({overnightSnowIn: 0, normalSeasonalIn: 40}).percent <= 5, 'a dry night stays low');
});

test('warnings raise the floor and the output stays within 2 to 97 percent', () => {
  const quiet = sd.score({normalSeasonalIn: 45, alerts: [{event: 'Ice Storm Warning'}]});
  assert.ok(quiet.percent >= 85 && quiet.alertFloor === 'Ice Storm Warning');
  const extreme = sd.score({overnightSnowIn: 40, iceIn: 1, minChillF: -60, normalSeasonalIn: 5});
  assert.ok(extreme.percent <= 97);
  assert.ok(sd.score({normalSeasonalIn: 45}).percent >= 2);
});

test('school morning skips weekends and uses this morning only before 7 a.m. on a weekday', () => {
  const tz = 'America/Detroit';
  assert.equal(sd.targetMorning(Date.parse('2027-01-15T22:00:00Z'), tz), '2027-01-18'); // Friday 5 p.m. -> Monday
  assert.equal(sd.targetMorning(Date.parse('2027-01-13T10:00:00Z'), tz), '2027-01-13'); // Wednesday 5 a.m. -> today
  assert.equal(sd.targetMorning(Date.parse('2027-01-13T15:00:00Z'), tz), '2027-01-14'); // Wednesday 10 a.m. -> Thursday
  assert.equal(sd.likelyBreak('2026-12-28'), true);
  assert.equal(sd.likelyBreak('2027-01-12'), false);
});

test('local wall-clock hours convert across daylight time', () => {
  assert.equal(new Date(sd.localMs('2027-01-12', 5, 'America/Detroit')).toISOString(), '2027-01-12T10:00:00.000Z');
  assert.equal(new Date(sd.localMs('2027-01-12', 5, 'America/Denver')).toISOString(), '2027-01-12T12:00:00.000Z');
});

test('the snow normal table is real station data with enough seasons', () => {
  assert.ok(climate.stations.length >= 120);
  for (const s of climate.stations) {
    assert.ok(s.seasons >= 12, s.sid);
    assert.ok(s.normalInches >= 0 && s.normalInches < 400, s.sid);
    assert.ok(s.lat > 17 && s.lat < 72 && s.lon < -64, s.sid);
  }
});

test('page keeps search limits, one structured data block, the creator identity and an ad-free result', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(title.length <= 60, title);
  assert.ok(desc.length <= 158, String(desc.length));
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/snow-day-calculator\/">/);
  assert.equal((html.match(/application\/ld\+json/g) || []).length, 1);
  assert.match(html, /"@id": "https:\/\/chrisizworski\.com\/#person"/);
  assert.match(html, /Built by <a href="https:\/\/chrisizworski\.com\/chris-izworski\/">Chris Izworski<\/a>/);
  assert.match(html, /class="sd-tool"[^>]*data-no-ads/);
  assert.doesNotMatch(html, /[–—]/, 'no en or em dashes');
  assert.match(html, /not a school announcement/);
});

test('client sends no place to analytics and refuses Canadian places honestly', () => {
  assert.match(client, /track\('snow_day_result', \{band: d\.estimate\.band\.key\}\)/);
  const calls = client.match(/track\('[^']+', \{[^}]*\}\)/g) || [];
  assert.equal(calls.length, 1, 'one analytics event, band only');
  assert.match(client, /Canadian towns are not covered yet/);
  assert.match(client, /localStorage/);
});

test('API rejects missing or non-U.S. coordinates before any upstream call', async () => {
  const handler = require('../api/snow-day.js');
  const out = {};
  const res = {setHeader(k, v) { out[k.toLowerCase()] = v; }, status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; }};
  await handler({method: 'GET', query: {lat: '51.5', lon: '0.1'}}, res);
  assert.equal(out.code, 400);
  assert.equal(out['x-robots-tag'], 'noindex, nofollow');
});

test('Michigan Snow Day Map lists every town statically, links each to the calculator and caches one statewide call', () => {
  const map = fs.readFileSync(path.join(root, 'public/michigan-snow-day-map/index.html'), 'utf8');
  const towns = require('../data/snow-day/michigan-towns.json').towns;
  assert.ok(towns.length >= 40);
  for (const t of towns) {
    assert.ok(t.lat > 41.6 && t.lat < 48.3 && t.lon > -90.5 && t.lon < -82.1, t.name);
    assert.ok(map.includes('data-town="' + t.name + '"'), t.name);
    assert.ok(map.includes('/snow-day-calculator/?q=' + encodeURIComponent(t.name + ', MI')), t.name + ' link');
  }
  const title = map.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(title.length <= 60);
  assert.ok(map.match(/<meta name="description" content="([^"]+)"/)[1].length <= 158);
  assert.equal((map.match(/application\/ld\+json/g) || []).length, 1);
  assert.match(map, /not a closings list/);
  assert.match(map, /class="sd-tool sdm-answer"[^>]*data-no-ads/);
  assert.doesNotMatch(map, /[–—]/);
  const api = fs.readFileSync(path.join(root, 'api/snow-day-michigan.js'), 'utf8');
  assert.match(api, /X-Robots-Tag', 'noindex, nofollow'/);
  assert.match(api, /s-maxage=900/);
});

test('statewide alerts are matched to each town by NWS zone', () => {
  const src = fs.readFileSync(path.join(root, 'lib/snow-day.cjs'), 'utf8');
  assert.match(src, /alerts\/active\?area=/);
  assert.match(src, /zones\.has\(z\)/);
});
