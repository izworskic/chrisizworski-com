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
