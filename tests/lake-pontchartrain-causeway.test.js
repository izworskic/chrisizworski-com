'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const tolls = require(path.join(root, 'lib/causeway-tolls.cjs'));
const handler = require(path.join(root, 'api/causeway-status.js'));
const html = fs.readFileSync(path.join(root, 'public/lake-pontchartrain-causeway/index.html'), 'utf8');

test('Causeway toll calculator applies Southbound-only rule, Toll Tag discount, and 3% credit card fee', () => {
  const sbTag = tolls.calculateToll({ tierId: '2-under', payment: 'tag', direction: 'southbound', roundTripsPerMonth: 20 });
  assert.equal(sbTag.tollDueUsd, 3.40);
  assert.equal(sbTag.monthlyTagCost, 68.00);
  assert.equal(sbTag.monthlyCashCost, 120.00);
  assert.equal(sbTag.monthlySavings, 52.00);

  const sbCard = tolls.calculateToll({ tierId: '2-under', payment: 'card', direction: 'southbound' });
  assert.equal(sbCard.tollDueUsd, 6.18);

  const nb = tolls.calculateToll({ tierId: '2-under', payment: 'cash', direction: 'northbound' });
  assert.equal(nb.tollDueUsd, 0);
});

test('Weather classifier flags fog/wind risks and fails closed when stations are missing', () => {
  assert.equal(tolls.classifyCrossingWeather({}).signal, 'UNAVAILABLE');
  assert.equal(
    tolls.classifyCrossingWeather({ northObs: { visibilityMiles: 0.5, windMph: 6 }, southObs: { visibilityMiles: 4, windMph: 8 }, alerts: [] }).signal,
    'FOG_RISK'
  );
  assert.equal(
    tolls.classifyCrossingWeather({ northObs: { visibilityMiles: 10, windMph: 22, windGustMph: 34 }, southObs: { visibilityMiles: 10, windMph: 18 }, alerts: [] }).signal,
    'WIND_RISK'
  );
  assert.equal(
    tolls.classifyCrossingWeather({ northObs: { visibilityMiles: 10, windMph: 8 }, southObs: { visibilityMiles: 10, windMph: 10 }, alerts: [] }).signal,
    'QUIET_WEATHER'
  );
});

test('API handler sets X-Robots-Tag: noindex, nofollow and rejects POST', async () => {
  const headers = {};
  let statusCode = 0;
  let body = null;
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { statusCode = c; return this; },
    json(x) { body = x; return this; },
  };
  await handler({ method: 'POST' }, res);
  assert.equal(statusCode, 405);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
  assert.ok(body.error);
});

test('Causeway HTML page preserves canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/lake-pontchartrain-causeway\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`));
  }
});
