const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// The Au Sable map is a separately deployed static page. Its weather must come from
// free government sources (Open-Meteo's free tier is non-commercial and the page carries ads).
const html = readFileSync(path.join(__dirname, '../tool-sources/ausable-river-map/index.html'), 'utf8');

function loadHelper({ fetchImpl, now }) {
  const block = html.match(/<script>\n\/\/ Weather from the National Weather Service[\s\S]*?<\/script>/);
  assert.ok(block, 'NWS weather helper block present');
  const code = block[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const sandbox = { window: {}, fetch: fetchImpl, Date: FixedDate, Intl, Math, String, Number, isFinite, Error, Promise };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.window.AUSWX;
}

function hourlyFixture(startMs, periods) {
  return {
    properties: {
      periods: periods.map((p, i) => ({
        startTime: new Date(startMs + i * 3600000).toISOString(),
        endTime: new Date(startMs + (i + 1) * 3600000).toISOString(),
        temperatureUnit: 'F',
        ...p,
      })),
    },
  };
}

test('Au Sable map calls no Open-Meteo endpoint and reads weather only from api.weather.gov', () => {
  assert.doesNotMatch(html, /open-meteo/i);
  const hosts = new Set([...html.matchAll(/https:\/\/([a-z0-9.-]+)\/[^"'\s]*(?:forecast|points|weather)/gi)].map(m => m[1]));
  assert.ok(hosts.has('api.weather.gov'));
  assert.match(html, /<link rel="dns-prefetch" href="https:\/\/api\.weather\.gov">/);
});

test('NWS helper returns the hourly period that holds now, with label and wind', async () => {
  const now = Date.parse('2026-12-09T18:20:00Z');
  const calls = [];
  const fetchImpl = async url => {
    calls.push(url);
    if (url.startsWith('https://api.weather.gov/points/')) {
      return { ok: true, json: async () => ({ properties: { forecastHourly: 'https://api.weather.gov/gridpoints/APX/101,52/forecast/hourly' } }) };
    }
    return { ok: true, json: async () => hourlyFixture(Date.parse('2026-12-09T17:00:00Z'), [
      { temperature: 20, shortForecast: 'Cloudy', windSpeed: '5 mph' },
      { temperature: 23, shortForecast: 'Chance Light Snow', windSpeed: '5 to 10 mph' },
      { temperature: 25, shortForecast: 'Snow Showers Likely', windSpeed: '12 mph' },
    ]) };
  };
  const wx = loadHelper({ fetchImpl, now });
  const c = await wx.now(44.6614, -84.7148);
  assert.deepEqual({ ...c }, { tempF: 23, text: 'Chance of snow', windMph: 10 });
  assert.equal(calls[0], 'https://api.weather.gov/points/44.6614,-84.7148');
  // A second card in the same place reuses both requests.
  await wx.now(44.6614, -84.7148);
  assert.equal(calls.length, 2);
});

test('NWS helper rejects stale forecasts and untrusted forecast URLs so the card shows its fallback', async () => {
  const now = Date.parse('2026-12-09T18:20:00Z');
  const stale = loadHelper({ now, fetchImpl: async url => url.includes('/points/')
    ? { ok: true, json: async () => ({ properties: { forecastHourly: 'https://api.weather.gov/gridpoints/APX/1,2/forecast/hourly' } }) }
    : { ok: true, json: async () => hourlyFixture(Date.parse('2026-12-08T00:00:00Z'), [{ temperature: 30, shortForecast: 'Sunny', windSpeed: '0 mph' }]) } });
  await assert.rejects(stale.now(44.5, -84.2), /stale/);
  const hostile = loadHelper({ now, fetchImpl: async () => ({ ok: true, json: async () => ({ properties: { forecastHourly: 'https://evil.example/hourly' } }) }) });
  await assert.rejects(hostile.now(44.5, -84.2), /point/);
  const down = loadHelper({ now, fetchImpl: async () => ({ ok: false, status: 503 }) });
  await assert.rejects(down.now(44.5, -84.2), /503/);
});

test('NWS short forecasts map to the short labels the chips already used', () => {
  const wx = loadHelper({ now: Date.now(), fetchImpl: async () => ({ ok: false }) });
  const cases = {
    'Sunny': 'Clear', 'Mostly Clear': 'Partly cloudy', 'Partly Sunny': 'Partly cloudy', 'Mostly Cloudy': 'Cloudy',
    'Light Snow': 'Snow', 'Snow Showers Likely': 'Snow showers', 'Slight Chance Rain Showers': 'Chance of showers',
    'Freezing Drizzle': 'Wintry mix', 'Chance Showers And Thunderstorms': 'Chance of storms', 'Patchy Fog': 'Fog', '': '--',
  };
  for (const [input, expected] of Object.entries(cases)) assert.equal(wx.label(input), expected, input);
});

test('day length at Grayling is computed locally and moves the right way through the year', () => {
  const wx = loadHelper({ now: Date.now(), fetchImpl: async () => ({ ok: false }) });
  const dec = wx.daylight(44.6614, -84.7148, Date.parse('2026-12-09T17:00:00Z'));
  assert.ok(dec.today / 3600 > 8.8 && dec.today / 3600 < 9.1, String(dec.today / 3600));
  assert.ok(dec.deltaMin <= 0 && dec.deltaMin >= -2);
  const jun = wx.daylight(44.6614, -84.7148, Date.parse('2026-06-20T17:00:00Z'));
  assert.ok(jun.today / 3600 > 15.3 && jun.today / 3600 < 15.7, String(jun.today / 3600));
  const mar = wx.daylight(44.6614, -84.7148, Date.parse('2026-03-20T17:00:00Z'));
  assert.ok(mar.deltaMin >= 2 && mar.deltaMin <= 4);
});

test('access point weather chip is written only to the card it was requested for', () => {
  assert.match(html, /id="lwx" data-pt="'\+p\._id\+'"/);
  assert.match(html, /e\.dataset\.pt===String\(id\)/);
});

test('Au Sable map carries exactly one shared network ads loader that the ad audit accepts', () => {
  const { classify } = require('../lib/adsense-audit.js');
  assert.equal(classify(html, 'https://ausable.chrisizworski.com/').state, 'network-code');
  assert.equal(html.split('https://chrisizworski.com/assets/network-ads-v1.js').length - 1, 1);
  assert.doesNotMatch(html, /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/);
  const hosts = JSON.parse(readFileSync(path.join(__dirname, '../config/network-ads-hosts.json'), 'utf8'));
  assert.ok(hosts.includes('ausable.chrisizworski.com'));
});
