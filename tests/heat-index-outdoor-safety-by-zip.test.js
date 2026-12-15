'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const hi = require(path.join(root, 'lib/heat-index-safety.cjs'));
const handler = require(path.join(root, 'api/heat-index-safety.js'));
const html = fs.readFileSync(path.join(root, 'public/heat-index-outdoor-safety-by-zip/index.html'), 'utf8');

test('NOAA Heat Index, NWS Wind Chill, and sunny asphalt estimator calculate accurately', () => {
  assert.ok(hi.computeHeatIndexF(92, 65) >= 103);
  assert.ok(hi.computeWindChillF(20, 20) <= 5);
  assert.ok(hi.estimateAsphaltTempF(86, true) >= 135);

  const hot = hi.classifyOutdoorSafety({ tempF: 94, rh: 60, windMph: 4, sunny: true });
  assert.equal(hot.mode, 'HEAT_INDEX');
  assert.equal(hot.level, 'DANGER');
  assert.match(hot.dogPawNote, /60 seconds/);

  const cold = hi.classifyOutdoorSafety({ tempF: 10, rh: 70, windMph: 20, sunny: false });
  assert.equal(cold.mode, 'WIND_CHILL');
  assert.equal(cold.level, 'DANGER');
});

test('API handler sets X-Robots-Tag: noindex, nofollow and validates U.S. coordinates', async () => {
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

test('Heat Safety HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/heat-index-outdoor-safety-by-zip\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.doesNotMatch(html, /open-meteo/i);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
