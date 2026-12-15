'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const model = require(path.join(root, 'lib/soil-temp-timing.cjs'));
const handler = require(path.join(root, 'api/soil-temp-timing.js'));
const html = fs.readFileSync(path.join(root, 'public/soil-temperature-crabgrass-timing/index.html'), 'utf8');

test('Thermal-lag soil estimator smooths air swings and bounds frozen soils at 32F', () => {
  const cold = model.estimateDailySoilSeries([
    { date: '2026-12-01', hi: 28, lo: 12 },
    { date: '2026-12-02', hi: 30, lo: 14 },
  ]);
  assert.equal(cold[0].soilEstF, 32);
  assert.equal(cold[1].soilEstF, 32);

  const spring = model.estimateDailySoilSeries([
    { date: '2026-04-01', hi: 60, lo: 40 },
    { date: '2026-04-02', hi: 68, lo: 48 },
    { date: '2026-04-03', hi: 70, lo: 50 },
  ]);
  assert.equal(spring[0].soilEstF, 50);
  assert.ok(spring[1].soilEstF > 50 && spring[1].soilEstF < 58);
  assert.ok(spring[2].soilEstF > spring[1].soilEstF);
});

test('Threshold classifier distinguishes Wait, Apply Now (50-55F), Closing, and Past windows', () => {
  assert.equal(model.classifyThresholds({ current5DayAvgF: 44, projected5DayAvgF: 46 }).crabgrass.status, 'WAIT');
  assert.equal(model.classifyThresholds({ current5DayAvgF: 52.3, projected5DayAvgF: 55.1 }).crabgrass.status, 'APPLY_NOW');
  assert.equal(model.classifyThresholds({ current5DayAvgF: 57.8, projected5DayAvgF: 60.0 }).crabgrass.status, 'CLOSING');
  assert.equal(model.classifyThresholds({ current5DayAvgF: 64.5, projected5DayAvgF: 66.0 }).crabgrass.status, 'PAST');
  assert.equal(model.classifyThresholds({ current5DayAvgF: 61.0, projected5DayAvgF: 62.0 }).warmVeg.status, 'READY');
});

test('API handler sets X-Robots-Tag: noindex, nofollow and validates U.S. coordinates', async () => {
  const headers = {};
  let statusCode = 0;
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { statusCode = c; return this; },
    json(x) { return x; },
  };
  await handler({ method: 'GET', query: { lat: '90', lon: '0' } }, res);
  assert.equal(statusCode, 400);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('Soil temp HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/soil-temperature-crabgrass-timing\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.doesNotMatch(html, /open-meteo/i);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 6);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`));
  }
});
