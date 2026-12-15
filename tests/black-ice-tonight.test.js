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

// ---- Review follow-ups (PR #2274 Codex findings) ----

test('rain during a midday thaw before an evening refreeze is caught, not only the first freeze', () => {
  const rain = {qpfIn: 0.1, wx: {...none, liquid: true}};
  const r = bi.assess({hours: hours([30, 36, 42, 42, 38, 34, 29, 27], {2: rain, 3: rain})});
  assert.equal(level(r), 'high');
  assert.equal(r.ways[0].id, 'refreeze');
  assert.equal(r.refreezeIdx, 6);
  assert.match(r.ways[0].text, /\{refreeze\}/);
});

test('yesterday\'s freezing rain does not make a warm night high risk', () => {
  const obs = {liquidIn: 0, liquidHours: 0, freezingSeen: true, snowSeen: false, highF: 52, latest: {ts: T0, tempF: 50}};
  const warm = bi.assess({hours: hours([50, 50, 50, 50]), obs});
  assert.equal(level(warm), 'very-low');
  assert.ok(!warm.ways.some((w) => w.id === 'freezing-rain-observed'));
  const cold = bi.assess({hours: hours([33, 31, 29, 28]), obs});
  assert.equal(level(cold), 'high');
  assert.ok(cold.ways.some((w) => w.id === 'freezing-rain-observed'));
});

// A routed fake of api.weather.gov for blackIce().
function fakeNws({alertsOk = true, tempC = -3, now}) {
  return async (url) => {
    const u = new URL(url);
    const ok = (body) => ({ok: true, status: 200, json: async () => body});
    if (u.pathname.startsWith('/points/')) return ok({properties: {gridId: 'DTX', timeZone: 'America/Detroit', forecastGridData: 'https://api.weather.gov/gridpoints/DTX/10,20', observationStations: 'https://api.weather.gov/gridpoints/DTX/10,20/stations'}});
    if (u.pathname === '/gridpoints/DTX/10,20') return ok({properties: {updateTime: new Date(now - H).toISOString(), temperature: {uom: 'wmoUnit:degC', values: [{validTime: new Date(now - 2 * H).toISOString().slice(0, 13) + ':00:00+00:00/P2D', value: tempC}]}}});
    if (u.pathname.startsWith('/alerts')) return alertsOk ? ok({features: []}) : {ok: false, status: 503, json: async () => ({})};
    return {ok: false, status: 500, json: async () => ({})};
  };
}

test('a failed alert lookup is reported as unavailable, not as no alerts', async () => {
  const now = Date.parse('2027-01-11T01:00:00Z');
  const down = await bi.blackIce(44.11, -83.51, {now, fetchFn: fakeNws({alertsOk: false, now})});
  assert.equal(down.alertsStatus, 'unavailable');
  assert.deepEqual(down.alerts, []);
  const up = await bi.blackIce(44.12, -83.52, {now, fetchFn: fakeNws({alertsOk: true, now})});
  assert.equal(up.alertsStatus, 'ok');
  assert.match(api, /alertsStatus === 'unavailable' \? 'public, s-maxage=120'/);
});

test('a complete forecast between 8 and 10 a.m. still answers', async () => {
  const now = Date.parse('2027-01-11T13:30:00Z'); // 8:30 a.m. in Detroit
  const d = await bi.blackIce(44.13, -83.53, {now, fetchFn: fakeNws({now})});
  assert.equal(d.window.label, 'this morning');
  assert.ok(d.hours.length >= 1);
  const later = Date.parse('2027-01-11T14:40:00Z'); // 9:40 a.m.
  const d2 = await bi.blackIce(44.14, -83.54, {now: later, fetchFn: fakeNws({now: later})});
  assert.equal(d2.window.label, 'tonight');
  assert.ok(d2.hours.length >= 3);
});

// ---- Client in a small fake browser ----
const vm = require('node:vm');
function el(id) {
  const e = {id, textContent: '', innerHTML: '', hidden: false, value: '', attrs: {}, children: [], listeners: {},
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; }, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }};
  return e;
}
function browser({stored = {}} = {}) {
  const els = {};
  ['biForm', 'biPlace', 'biStatus', 'biResult', 'biPlaceName', 'biVerdict', 'biWindow', 'biTiming', 'biWays', 'biAsk', 'biAskText', 'biHours', 'biFacts', 'biMeta'].forEach((id) => { els[id] = el(id); });
  const snowNo = el('snowNo'); snowNo.attrs['data-snow'] = '0';
  const store = new Map(Object.entries(stored));
  const calls = [];
  const fetch = (url) => new Promise((resolve, reject) => { calls.push({url, resolve, reject}); });
  const ctx = {
    document: {getElementById: (id) => els[id] || null, createElement: () => el(''), querySelectorAll: (q) => (q === '[data-snow]' ? [snowNo] : [])},
    localStorage: {getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v))},
    location: {search: ''}, history: {replaceState() {}}, navigator: {}, window: {}, fetch, URLSearchParams, Date, Math, JSON, isFinite, Promise
  };
  vm.runInNewContext(client, ctx);
  const submit = (q) => { els.biPlace.value = q; els.biForm.listeners.submit[0]({preventDefault() {}}); };
  const respond = (call, body, ok = true) => call.resolve({ok, json: async () => body});
  const flush = () => new Promise((r) => setImmediate(r));
  return {els, calls, store, submit, respond, flush, snowNo};
}
const geo = (place, lat, lon) => ({place, stateCode: 'MI', latitude: lat, longitude: lon});
function apiBody(over = {}) {
  return Object.assign({location: {timeZone: 'America/Detroit'}, window: {label: 'tonight'}, risk: {level: 'low', label: 'Black ice is unlikely', ways: []},
    timing: {freezeStarts: null, coldest: {at: '2027-01-11T10:00:00Z', airF: 30, bridgeF: 29}, thawsBy: null}, hours: [], observed: null,
    alerts: [], alertsStatus: 'ok', snowOnGroundHint: null, forecastUpdated: null, sources: {roads: 'https://highways.dot.gov/traffic-info', forecastPage: 'https://forecast.weather.gov/'}}, over);
}

test('client: an older geocode answer cannot replace a newer search', async () => {
  const b = browser();
  b.submit('Marquette, MI');
  b.submit('Detroit, MI');
  assert.equal(b.calls.length, 2);
  b.respond(b.calls[1], geo('Detroit', 42.33, -83.05));
  await b.flush();
  b.respond(b.calls[0], geo('Marquette', 46.54, -87.4));
  await b.flush();
  const forecasts = b.calls.filter((c) => c.url.startsWith('/api/black-ice?'));
  assert.equal(forecasts.length, 1);
  assert.match(forecasts[0].url, /lat=42\.33/);
  b.respond(forecasts[0], apiBody());
  await b.flush();
  assert.equal(b.els.biPlaceName.textContent, 'Detroit, MI');
});

test('client: an older geocode failure does not clear a newer result', async () => {
  const b = browser();
  b.submit('Nowhere');
  b.submit('Detroit, MI');
  b.respond(b.calls[1], geo('Detroit', 42.33, -83.05));
  await b.flush();
  b.respond(b.calls.find((c) => c.url.startsWith('/api/black-ice?')), apiBody());
  await b.flush();
  b.respond(b.calls[0], {}, false);
  await b.flush();
  assert.equal(b.els.biResult.hidden, false);
  assert.doesNotMatch(b.els.biStatus.textContent, /could not find/);
});

test('client: the snow answer only applies near the place it was given for', async () => {
  const saved = JSON.stringify({value: false, at: Date.now(), lat: 42.33, lon: -83.05});
  const b = browser({stored: {'blackIceTonight.snowOnGround.v2': saved}});
  b.submit('Marquette, MI');
  b.respond(b.calls[0], geo('Marquette', 46.54, -87.4));
  await b.flush();
  assert.doesNotMatch(b.calls[1].url, /snow=/);
  b.respond(b.calls[1], apiBody());
  await b.flush();
  b.submit('Detroit, MI');
  b.respond(b.calls[2], geo('Detroit', 42.36, -83.07));
  await b.flush();
  assert.match(b.calls[3].url, /snow=0/);
  b.respond(b.calls[3], apiBody());
  await b.flush();
  // Answering for Detroit stores Detroit's coordinates.
  b.snowNo.listeners.click[0]();
  const rec = JSON.parse(b.store.get('blackIceTonight.snowOnGround.v2'));
  assert.equal(rec.lat, 42.36);
  assert.equal(rec.value, false);
});

test('client: alerts that could not be checked are never shown as an all-clear', async () => {
  const b = browser();
  b.submit('Detroit, MI');
  b.respond(b.calls[0], geo('Detroit', 42.33, -83.05));
  await b.flush();
  b.respond(b.calls[1], apiBody({alertsStatus: 'unavailable'}));
  await b.flush();
  assert.match(b.els.biFacts.textContent, /could not check National Weather Service alerts/);
  assert.doesNotMatch(b.els.biFacts.textContent, /No winter alerts/);
  const ok = browser();
  ok.submit('Detroit, MI');
  ok.respond(ok.calls[0], geo('Detroit', 42.33, -83.05));
  await ok.flush();
  ok.respond(ok.calls[1], apiBody());
  await ok.flush();
  assert.match(ok.els.biFacts.textContent, /No winter alerts/);
});
