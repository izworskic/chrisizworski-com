const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const st = require('../lib/snow-timeline.cjs');
const wpc = require('../lib/wpc-winter.cjs');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/snow-storm-timeline/index.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/assets/snow-storm-timeline.js'), 'utf8');
const api = fs.readFileSync(path.join(root, 'api/snow-timeline.js'), 'utf8');

const T0 = Date.parse('2027-01-10T18:00:00Z'); // 1 p.m. Eastern
const iso = (h) => new Date(T0 + h * 3600000).toISOString().replace('.000Z', '+00:00');
// Grid with 6-hour snow blocks (mm) and hourly PoP and weather.
function grid({snowMm, popByHour = {}, snowHours = []}) {
  const hours = 48;
  return {
    temperature: {uom: 'wmoUnit:degC', values: [{validTime: iso(0) + '/PT48H', value: -3}]},
    probabilityOfPrecipitation: {uom: 'wmoUnit:percent', values: Array.from({length: hours}, (_, h) => ({validTime: iso(h) + '/PT1H', value: popByHour[h] ?? 5}))},
    windGust: {uom: 'wmoUnit:km_h-1', values: [{validTime: iso(0) + '/PT48H', value: 20}]},
    weather: {values: Array.from({length: hours}, (_, h) => ({validTime: iso(h) + '/PT1H', value: snowHours.includes(h) ? [{coverage: 'likely', weather: 'snow', intensity: 'moderate'}] : [{coverage: null, weather: null}]}))},
    snowfallAmount: {uom: 'wmoUnit:mm', values: snowMm.map((v, i) => ({validTime: iso(i * 6) + '/PT6H', value: v}))}
  };
}

test('6-hour snow is spread to the hours where snow is in the hourly forecast', () => {
  const props = grid({snowMm: [0, 50.8], popByHour: {9: 80, 10: 80, 11: 80}, snowHours: [9, 10, 11]});
  const rows = st.hourlyRows(props, T0, 24);
  const snowy = rows.filter((r) => r.snowIn > 0.1).map((r) => (r.t - T0) / 3600000);
  assert.deepEqual(snowy, [9, 10, 11]);
  const total = rows.reduce((a, r) => a + r.snowIn, 0);
  assert.ok(Math.abs(total - 2) < 0.01, String(total));
});

test('storms group nearby snow hours and report start, heaviest, end and commutes', () => {
  const snowHours = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
  const pop = Object.fromEntries(snowHours.map((h) => [h, 90]));
  const props = grid({snowMm: [0, 76.2, 76.2, 25.4, 0, 0], popByHour: pop, snowHours});
  const rows = st.hourlyRows(props, T0, 36);
  const storms = st.findStorms(rows);
  assert.equal(storms.length, 1);
  const d = st.describeStorm(storms[0], 'America/Detroit');
  assert.equal(d.start, new Date(T0 + 6 * 3600000).toISOString()); // 7 p.m.
  assert.equal(d.end, new Date(T0 + 20 * 3600000).toISOString()); // 9 a.m. next day
  assert.ok(d.totalIn > 6.9 && d.totalIn < 7.1, String(d.totalIn));
  assert.ok(d.by7am && d.by7am.inches > 5, JSON.stringify(d.by7am));
  assert.ok(d.commutes.some((c) => c.name === 'morning'));
  assert.match(st.shovelPlan(d, 'America/Detroit', (x) => x), /two passes/);
});

test('no snow gives no storm', () => {
  const rows = st.hourlyRows(grid({snowMm: [0, 0, 0, 0]}), T0, 24);
  assert.equal(st.findStorms(rows).length, 0);
  assert.equal(st.amountWords(0.2), 'less than half an inch');
  assert.equal(st.amountWords(3.4), 'about 3 inches');
});

test('WPC contours: a point gets the highest zone it is inside, holes excluded', () => {
  const ring = (x0, y0, x1, y1) => `${x0},${y0},0 ${x1},${y0},0 ${x1},${y1},0 ${x0},${y1},0 ${x0},${y0},0`;
  const kml = `<kml><Document><snippet>Valid 12Z 01/10/2027 - 12Z 01/11/2027</snippet>
    <Placemark><styleUrl>#poly_slight</styleUrl><MultiGeometry><Polygon><outerBoundaryIs><LinearRing><coordinates>${ring(-90, 40, -80, 46)}</coordinates></LinearRing></outerBoundaryIs></Polygon></MultiGeometry></Placemark>
    <Placemark><styleUrl>#poly_high</styleUrl><MultiGeometry><Polygon><outerBoundaryIs><LinearRing><coordinates>${ring(-86, 42, -82, 45)}</coordinates></LinearRing></outerBoundaryIs><innerBoundaryIs><LinearRing><coordinates>${ring(-85, 43, -84, 44)}</coordinates></LinearRing></innerBoundaryIs></Polygon></MultiGeometry></Placemark>
  </Document></kml>`;
  const p = wpc.parseKml(kml);
  assert.deepEqual(p.valid, {from: '2027-01-10T12:00:00.000Z', to: '2027-01-11T12:00:00.000Z'});
  assert.equal(wpc.levelAt(p, 43.6, -83.9), 70);
  assert.equal(wpc.levelAt(p, 43.5, -84.5), 10); // in the hole of the 70 zone, inside the 10 zone
  assert.equal(wpc.levelAt(p, 41, -88), 10);
  assert.equal(wpc.levelAt(p, 35, -100), 0);
});

test('page metadata, identity and ads placement', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(title.length <= 60, title);
  assert.ok(desc.length <= 158, String(desc.length));
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/snow-storm-timeline\/">/);
  assert.match(html, /href="https:\/\/chrisizworski\.com\/chris-izworski\/"/);
  assert.match(html, /class="st-tool"[^>]*data-no-ads/);
  assert.ok(!/[–—]/.test(html), 'no en or em dashes');
  assert.ok(!/jobTitle/.test(html));
  assert.ok(!/black-ice-tonight\.(js|css)/.test(html));
  assert.ok((html.match(/<h2[^>]*>[^<]*\?<\/h2>/g) || []).length >= 5);
});

test('client and API contracts', () => {
  assert.match(client, /\/api\/snow-timeline\?/);
  assert.match(client, /\/api\/national-geocode\?q=/);
  assert.match(client, /track\('snow_timeline_result', \{state: state\}\)/);
  assert.match(client, /snowStormTimeline\.lastPlace\.v1/);
  assert.match(api, /X-Robots-Tag', 'noindex, nofollow'/);
  assert.match(api, /s-maxage=900/);
});

test('the headline never claims snow is falling without a station report, and flags storms that run past the forecast', () => {
  const src = fs.readFileSync(path.join(root, 'lib/snow-timeline.cjs'), 'utf8');
  assert.match(src, /obs && obs\.snowing \? 'It is snowing now' : 'Snow should be falling now or starting within the hour'/);
  assert.match(src, /continuesPastForecast/);
  assert.match(src, /the end of the detailed forecast/);
});

// ---- Review findings from #2277 ----
const H = 3600000;
const allHours = (a, b) => Array.from({length: b - a}, (_, i) => a + i);

test('a 6-hour block already under way keeps only its share for the hours left', () => {
  // 6 inches over hours 0 to 5 with even chances: 1 inch an hour.
  const hrs = allHours(0, 6);
  const props = grid({snowMm: [152.4], popByHour: Object.fromEntries(hrs.map((h) => [h, 80])), snowHours: hrs});
  const left = st.hourlyRows(props, T0 + 5 * H, 24).reduce((a, r) => a + r.snowIn, 0);
  assert.ok(Math.abs(left - 1) < 0.01, 'final hour should hold 1 inch, got ' + left);
  // A block that runs past the window also keeps its own share.
  const firstThree = st.hourlyRows(props, T0, 3).reduce((a, r) => a + r.snowIn, 0);
  assert.ok(Math.abs(firstThree - 3) < 0.01, String(firstThree));
});

function stormAtEdge({snowHours, windowH = 24, tempHours = 48}) {
  const props = grid({snowMm: Array(8).fill(25.4), popByHour: Object.fromEntries(snowHours.map((h) => [h, 90])), snowHours});
  props.snowfallAmount.values = props.snowfallAmount.values.map((v, i) => ({...v, value: allHours(i * 6, i * 6 + 6).some((h) => snowHours.includes(h)) ? 25.4 : 0}));
  props.temperature.values = [{validTime: iso(0) + '/PT' + tempHours + 'H', value: -3}];
  const rows = st.hourlyRows(props, T0, windowH);
  const lastT = rows[rows.length - 1].t;
  const storms = st.findStorms(rows);
  return {storm: storms[storms.length - 1], ran: st.runsPastWindow(storms[storms.length - 1], lastT, st.hourlyRows(props, lastT + H, 4))};
}

test('a storm cut off by the window is marked as still going, not as ending', () => {
  assert.equal(stormAtEdge({snowHours: allHours(12, 36)}).ran, true);
  // Snow that pauses 2 hours before the window ends and resumes just after it.
  assert.equal(stormAtEdge({snowHours: [...allHours(12, 22), 25, 26]}).ran, true);
  // Forecast temperatures that stop early cut the window short too.
  assert.equal(stormAtEdge({snowHours: allHours(12, 40), windowH: 30, tempHours: 20}).ran, true);
  // Snow that really ends at the last hour, with dry hours after, does end.
  assert.equal(stormAtEdge({snowHours: allHours(12, 24)}).ran, false);
  assert.equal(stormAtEdge({snowHours: allHours(6, 14)}).ran, false);
});

test('shovel advice never promises an end the forecast does not show', () => {
  const fmt = (x) => x;
  const base = {start: new Date(T0).toISOString(), end: new Date(T0 + 24 * H).toISOString(), halfway: new Date(T0 + 10 * H).toISOString()};
  const big = st.shovelPlan({...base, totalIn: 8, continuesPastForecast: true}, 'America/Detroit', fmt);
  assert.doesNotMatch(big, /after it ends around/);
  assert.match(big, /still shows snow/);
  const small = st.shovelPlan({...base, totalIn: 3, continuesPastForecast: true}, 'America/Detroit', fmt);
  assert.doesNotMatch(small, /should do it/);
  assert.match(st.shovelPlan({...base, totalIn: 3}, 'America/Detroit', fmt), /One clearing after it ends/);
});

test('the first clearing comes when half the snow is down, not halfway through the clock', () => {
  // Codex example: 0.1 in an hour for 9 hours, then 3 in an hour for 3 hours.
  const rows = allHours(0, 12).map((h) => ({t: T0 + h * H, snowIn: h < 9 ? 0.1 : 3, pop: 90, tempF: 25, gustMph: null, w: {snow: true, likely: true, heavy: false, mix: []}}));
  const d = st.describeStorm({rows}, 'America/Detroit');
  assert.equal(d.halfway, new Date(T0 + 11 * H).toISOString());
  const plan = st.shovelPlan(d, 'America/Detroit', (x) => x);
  assert.match(plan, new RegExp('around ' + d.halfway.replace(/[.]/g, '\\.')));
});

// ---- Client in a small fake browser ----
const vm = require('node:vm');
function el(id) {
  return {id, textContent: '', innerHTML: '', hidden: false, value: '', title: '', className: '', style: {}, attrs: {}, children: [], listeners: {},
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; }, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }};
}
function browser() {
  const els = {};
  ['stForm', 'stPlace', 'stStatus', 'stResult', 'stPlaceName', 'stHeadline', 'stNow', 'stFacts', 'stStorm', 'stShovel', 'stOdds', 'stOddsWrap', 'stBars', 'stAlerts', 'stAlertsWrap', 'stLater', 'stMeta'].forEach((id) => { els[id] = el(id); });
  const calls = [];
  const fetch = (url) => new Promise((resolve, reject) => { calls.push({url, resolve, reject}); });
  const store = new Map();
  const ctx = {
    document: {getElementById: (id) => els[id] || null, createElement: () => el('')},
    localStorage: {getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v))},
    location: {search: ''}, history: {replaceState() {}}, navigator: {}, window: {}, fetch, URLSearchParams, Date, Math, JSON, isFinite, Number, Promise
  };
  vm.runInNewContext(client, ctx);
  const submit = (q) => { els.stPlace.value = q; els.stForm.listeners.submit[0]({preventDefault() {}}); };
  const respond = (call, body, ok = true) => call.resolve({ok, json: async () => body});
  const flush = () => new Promise((r) => setImmediate(r));
  return {els, calls, submit, respond, flush};
}
const geo = (place, lat, lon) => ({place, stateCode: 'MI', latitude: lat, longitude: lon});
function apiBody(storm = null) {
  return {location: {timeZone: 'America/Detroit'}, headline: 'x', storm, storms: storm ? [storm] : [], shovel: null, observed: null, wpcOdds: null,
    alerts: [], hours: [], forecastUpdated: null, sources: {forecastPage: 'https://forecast.weather.gov/', wpc: 'https://www.wpc.ncep.noaa.gov/'}};
}

test('client: an older geocode answer or failure cannot replace a newer search', async () => {
  const b = browser();
  b.submit('Buffalo, NY');
  b.submit('Detroit, MI');
  b.submit('Nowhere');
  b.submit('Marquette, MI');
  b.respond(b.calls[3], geo('Marquette', 46.54, -87.4));
  await b.flush();
  b.respond(b.calls[0], geo('Buffalo', 42.89, -78.88));
  b.respond(b.calls[1], geo('Detroit', 42.33, -83.05));
  b.respond(b.calls[2], {}, false);
  await b.flush();
  const forecasts = b.calls.filter((c) => c.url.startsWith('/api/snow-timeline?'));
  assert.equal(forecasts.length, 1);
  assert.match(forecasts[0].url, /lat=46\.54/);
  b.respond(forecasts[0], apiBody());
  await b.flush();
  assert.equal(b.els.stPlaceName.textContent, 'Marquette, MI');
  assert.equal(b.els.stResult.hidden, false);
  assert.doesNotMatch(b.els.stStatus.textContent, /could not find/);
});

test('client: a storm that runs past the forecast is not shown with an end time', async () => {
  const b = browser();
  b.submit('Marquette, MI');
  b.respond(b.calls[0], geo('Marquette', 46.54, -87.4));
  await b.flush();
  const start = new Date(Date.now() + 6 * H).toISOString(), end = new Date(Date.now() + 72 * H).toISOString();
  b.respond(b.calls[1], apiBody({start, end, halfway: end, totalIn: 14, heaviest: {from: start, to: end, inches: 3}, heavy: false, by7am: null, commutes: [], mix: [], blowing: false, continuesPastForecast: true}));
  await b.flush();
  const facts = b.els.stFacts.children.map((li) => li.children.map((c) => c.textContent).join(': '));
  assert.ok(facts.some((f) => /^Ends: Still snowing at .*end of the detailed forecast/.test(f)), facts.join(' | '));
  assert.ok(facts.some((f) => /^Total by /.test(f)), facts.join(' | '));
});

test('end to end: mid-storm, snow still to come matches the forecast and a cut-off storm is not given an end', async () => {
  // Snow all 96 hours at 1 inch an hour (6-inch blocks), queried in the last hour of the first block.
  const now = T0 + 5 * H + 10 * 60000;
  const props = grid({snowMm: Array(16).fill(152.4), popByHour: {}, snowHours: []});
  props.temperature.values = [{validTime: iso(0) + '/P4D', value: -3}];
  props.probabilityOfPrecipitation.values = [{validTime: iso(0) + '/P4D', value: 90}];
  props.weather.values = [{validTime: iso(0) + '/P4D', value: [{coverage: 'likely', weather: 'snow', intensity: 'moderate'}]}];
  props.updateTime = new Date(T0).toISOString();
  const fetchFn = async (url) => {
    const u = new URL(url);
    const ok = (body) => ({ok: true, status: 200, json: async () => body});
    if (u.pathname.startsWith('/points/')) return ok({properties: {gridId: 'MQT', timeZone: 'America/Detroit', forecastGridData: 'https://api.weather.gov/gridpoints/MQT/10,20', observationStations: 'https://api.weather.gov/gridpoints/MQT/10,20/stations'}});
    if (u.pathname === '/gridpoints/MQT/10,20') return ok({properties: props});
    if (u.pathname.startsWith('/alerts')) return ok({features: []});
    return {ok: false, status: 500, json: async () => ({})};
  };
  const d = await st.snowTimeline(46.54, -87.4, {now, fetchFn});
  assert.equal(d.storm.continuesPastForecast, true);
  // 72 hours shown at 1 inch an hour.
  assert.ok(Math.abs(d.storm.totalIn - 72) < 0.5, String(d.storm.totalIn));
  assert.equal(d.hours[0].snowIn, 1);
  assert.match(d.headline, /keeps going past .* by then\.$/);
  assert.doesNotMatch(d.shovel, /after it ends around/);
});

test('a storm that pauses just before the cutoff is shown up to the cutoff, not its last snow hour', async () => {
  // Snow hours 10 to 69, dry 70 to 72 (the window ends after hour 71), snow again from 73.
  const now = T0;
  const snowy = (h) => (h >= 10 && h < 70) || (h >= 73 && h < 80);
  const span = Array.from({length: 96}, (_, h) => h);
  const props = {
    temperature: {uom: 'wmoUnit:degC', values: [{validTime: iso(0) + '/P4D', value: -3}]},
    probabilityOfPrecipitation: {uom: 'wmoUnit:percent', values: span.map((h) => ({validTime: iso(h) + '/PT1H', value: snowy(h) ? 90 : 5}))},
    windGust: {uom: 'wmoUnit:km_h-1', values: [{validTime: iso(0) + '/P4D', value: 20}]},
    weather: {values: span.map((h) => ({validTime: iso(h) + '/PT1H', value: snowy(h) ? [{coverage: 'likely', weather: 'snow', intensity: 'moderate'}] : [{coverage: null, weather: null}]}))},
    snowfallAmount: {uom: 'wmoUnit:mm', values: Array.from({length: 16}, (_, i) => ({validTime: iso(i * 6) + '/PT6H', value: allHours(i * 6, i * 6 + 6).some(snowy) ? 25.4 : 0}))},
    updateTime: new Date(T0).toISOString()
  };
  const fetchFn = async (url) => {
    const u = new URL(url);
    const ok = (body) => ({ok: true, status: 200, json: async () => body});
    if (u.pathname.startsWith('/points/')) return ok({properties: {gridId: 'MQT', timeZone: 'America/Detroit', forecastGridData: 'https://api.weather.gov/gridpoints/MQT/10,20', observationStations: 'https://api.weather.gov/gridpoints/MQT/10,20/stations'}});
    if (u.pathname === '/gridpoints/MQT/10,20') return ok({properties: props});
    if (u.pathname.startsWith('/alerts')) return ok({features: []});
    return {ok: false, status: 500, json: async () => ({})};
  };
  const d = await st.snowTimeline(46.54, -87.4, {now, fetchFn});
  assert.equal(d.storm.continuesPastForecast, true);
  assert.equal(d.storm.end, new Date(T0 + 72 * H).toISOString());
  assert.equal(d.storm.hours, 62);
});
