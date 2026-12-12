const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bi = require('../lib/black-ice.cjs');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/black-ice-tonight/index.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/assets/black-ice-tonight.js'), 'utf8');
const api = fs.readFileSync(path.join(root, 'api/black-ice.js'), 'utf8');

const H = 3600000, T0 = Date.parse('2027-01-10T23:00:00Z');
const none = {liquid: false, freezing: false, solid: false, freezingWeak: false};
// temps: air by hour; opts per hour override.
function hours(temps, over = {}) {
  return temps.map((tempF, i) => {
    const o = Object.assign({sky: 100, windMph: 10, dewF: tempF - 6, qpfIn: 0, snowIn: 0, iceIn: 0, wx: none}, over[i] || {});
    return Object.assign({t: T0 + i * H, tempF, bridgeF: tempF - bi.bridgeCooling(o.sky, o.windMph)}, o);
  });
}
const level = (r) => bi.LEVELS[r.level];

test('bridges run colder than the air only under clear, calm skies', () => {
  assert.equal(bi.bridgeCooling(0, 0), 4);
  assert.equal(bi.bridgeCooling(100, 0), 0);
  assert.ok(bi.bridgeCooling(0, 20) <= 1);
});

test('freezing rain is high risk', () => {
  const r = bi.assess({hours: hours([33, 32, 31, 31], {1: {wx: {...none, freezing: true}, iceIn: 0.02}})});
  assert.equal(level(r), 'high');
  assert.equal(r.ways[0].id, 'freezing-rain');
});

test('rain before a hard freeze is high; light rain before a marginal freeze is elevated', () => {
  const wet = hours([38, 37, 36, 34, 31, 29, 27], {0: {qpfIn: 0.05, wx: {...none, liquid: true}}, 1: {qpfIn: 0.05, wx: {...none, liquid: true}}});
  assert.equal(level(bi.assess({hours: wet})), 'high');
  const marginal = hours([36, 35, 34, 32, 32, 32], {1: {qpfIn: 0.03, wx: {...none, liquid: true}}});
  assert.equal(level(bi.assess({hours: marginal})), 'elevated');
});

test('rain seen at the station counts as wet roads', () => {
  const obs = {liquidIn: 0.08, liquidHours: 3, freezingSeen: false, snowSeen: false, highF: 40, latest: {ts: T0, tempF: 35}};
  const r = bi.assess({hours: hours([35, 33, 31, 29, 28]), obs});
  assert.equal(level(r), 'high');
  assert.equal(r.ways[0].id, 'refreeze');
});

test('cold and dry is low; mild nights are very low', () => {
  assert.equal(level(bi.assess({hours: hours([30, 28, 26, 25])})), 'low');
  assert.equal(level(bi.assess({hours: hours([45, 43, 41, 40])})), 'very-low');
});

test('clear, calm, humid nights below freezing bring frost on bridges', () => {
  const calm = {sky: 0, windMph: 2};
  const r = bi.assess({hours: hours([34, 33, 32, 31], {0: {...calm, dewF: 32}, 1: {...calm, dewF: 31}, 2: {...calm, dewF: 30}, 3: {...calm, dewF: 29}})});
  assert.equal(level(r), 'elevated');
  assert.ok(r.ways.some((w) => w.id === 'frost'));
});

test('meltwater depends on the visitor saying there is snow on the ground', () => {
  const obs = {liquidIn: 0, liquidHours: 0, freezingSeen: false, snowSeen: false, highF: 44, latest: {ts: T0, tempF: 38}};
  const h = hours([36, 32, 29, 27, 26]);
  const unknown = bi.assess({hours: h, obs});
  assert.equal(level(unknown), 'low');
  assert.match(unknown.hint, /snow beside the roads/);
  assert.equal(level(bi.assess({hours: h, obs, snowOnGround: true})), 'high');
  const no = bi.assess({hours: h, obs, snowOnGround: false});
  assert.equal(level(no), 'low');
  assert.equal(no.hint, null);
});

test('NWS alerts set a floor', () => {
  const r = bi.assess({hours: hours([30, 29, 28]), alerts: [{event: 'Freezing Rain Advisory', headline: '', description: ''}]});
  assert.equal(level(r), 'high');
  const sws = bi.alertFloor([{event: 'Special Weather Statement', headline: 'Patchy black ice tonight', description: ''}]);
  assert.equal(sws.level, 2);
  assert.equal(bi.alertFloor([{event: 'Special Weather Statement', headline: 'Gusty winds', description: ''}]).level, 0);
});

test('page metadata, identity and ads placement', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(title.length <= 60, title);
  assert.ok(desc.length <= 158, String(desc.length));
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/black-ice-tonight\/">/);
  assert.match(html, /href="https:\/\/chrisizworski\.com\/chris-izworski\/"/);
  assert.match(html, /class="bi-tool"[^>]*data-no-ads/);
  assert.ok(!/[–—]/.test(html), 'no en or em dashes');
  assert.ok(!/jobTitle/.test(html));
  assert.ok(!/snow-day-calculator\.(js|css)/.test(html));
  assert.ok((html.match(/<h2[^>]*>[^<]*\?<\/h2>/g) || []).length >= 5);
});

test('client and API contracts', () => {
  assert.match(client, /\/api\/black-ice\?/);
  assert.match(client, /\/api\/national-geocode\?q=/);
  assert.match(client, /track\('black_ice_result', \{level: d\.risk\.level\}\)/);
  assert.match(client, /blackIceTonight\.lastPlace\.v1/);
  assert.match(api, /X-Robots-Tag', 'noindex, nofollow'/);
  assert.match(api, /s-maxage=900/);
});

test('the window is this morning before 9 a.m. and tonight after, never empty', () => {
  const tz = 'America/Detroit';
  const early = bi.windowFor(Date.parse('2027-01-11T13:30:00Z'), tz); // 8:30 a.m.
  assert.equal(early.label, 'this morning');
  assert.ok(early.to - early.from >= 3600000);
  const late = bi.windowFor(Date.parse('2027-01-11T14:05:00Z'), tz); // 9:05 a.m.
  assert.equal(late.label, 'tonight');
  assert.equal(late.morning, '2027-01-12');
  assert.match(client, /d\.window\.label === 'this morning'/);
});
