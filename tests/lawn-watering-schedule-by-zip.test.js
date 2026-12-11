'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const lw = require(path.join(root, 'lib/lawn-watering.cjs'));
const handler = require(path.join(root, 'api/lawn-watering-forecast.js'));
const html = fs.readFileSync(path.join(root, 'public/lawn-watering-schedule-by-zip/index.html'), 'utf8');

test('Lawn watering calculator computes fixed spray vs rotor, clay cycle split, rain skip, and cool dormancy', () => {
  const rotor = lw.calculateLawnWatering({
    sprinklerType: 'gear_rotor', soilType: 'loam', grassMode: 'cool_established', forecastRainInches: 0, avgHighF: 75,
  });
  assert.equal(rotor.verdict, 'WATER_NOW');
  assert.equal(rotor.totalWeeklyMinutes, 120);
  assert.equal(rotor.minutesPerSession, 60);

  const claySpray = lw.calculateLawnWatering({
    sprinklerType: 'fixed_spray', soilType: 'clay', grassMode: 'cool_established', forecastRainInches: 0, avgHighF: 75,
  });
  assert.equal(claySpray.verdict, 'WATER_NOW');
  assert.equal(claySpray.minutesPerSession, 20);
  assert.equal(claySpray.cycleAndSoak, true);
  assert.equal(claySpray.cycleMinutes, 10);

  const rainy = lw.calculateLawnWatering({
    sprinklerType: 'gear_rotor', forecastRainInches: 1.25, avgHighF: 75,
  });
  assert.equal(rainy.verdict, 'SKIP_RAIN');
  assert.equal(rainy.minutesPerSession, 0);

  const winter = lw.calculateLawnWatering({
    sprinklerType: 'gear_rotor', forecastRainInches: 0.1, avgHighF: 38, peakHighF: 44,
  });
  assert.equal(winter.verdict, 'DORMANT_COOL');
});

test('NWS grid forecast parser converts mm QPF and Celsius max temps into 7-day inches and Fahrenheit', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  const parsed = lw.parseNwsGridForecast({
    quantitativePrecipitation: {
      uom: 'wmoUnit:mm',
      values: [
        { validTime: '2026-06-02T00:00:00Z/PT6H', value: 12.7 },
        { validTime: '2026-06-03T00:00:00Z/PT6H', value: 12.7 },
      ],
    },
    maxTemperature: {
      uom: 'wmoUnit:degC',
      values: [
        { validTime: '2026-06-02T12:00:00Z/PT8H', value: 25 },
        { validTime: '2026-06-03T12:00:00Z/PT8H', value: 30 },
      ],
    },
  }, now);
  assert.equal(parsed.rain7DayInches, 1);
  assert.equal(parsed.avgHighF, 82);
  assert.equal(parsed.peakHighF, 86);
  assert.equal(parsed.days.length, 2);
});

test('API handler sets X-Robots-Tag: noindex, nofollow and rejects out-of-range coordinates', async () => {
  const headers = {};
  let statusCode = 0;
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { statusCode = c; return this; },
    json(x) { return x; },
  };
  await handler({ method: 'GET', query: { lat: '95', lon: '0' } }, res);
  assert.equal(statusCode, 400);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('Lawn watering HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/lawn-watering-schedule-by-zip\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.doesNotMatch(html, /open-meteo/i);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`));
  }
});
