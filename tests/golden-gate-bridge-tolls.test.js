'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const tolls = require(path.join(root, 'lib/golden-gate-tolls.cjs'));
const handler = require(path.join(root, 'api/golden-gate-status.js'));
const html = fs.readFileSync(path.join(root, 'public/golden-gate-bridge-tolls/index.html'), 'utf8');

test('Golden Gate toll calculator enforces July 2026 schedule, carpool, and $0 Northbound', () => {
  const ft = tolls.calculateToll({ axles: '2', payment: 'fastrak', direction: 'southbound', crossingsPerMonth: 20 });
  assert.equal(ft.tollDueUsd, 10.25);
  assert.equal(ft.monthlySavingsVsInvoice, 20.00);

  const payg = tolls.calculateToll({ axles: '2', payment: 'payg', direction: 'southbound' });
  assert.equal(payg.tollDueUsd, 10.50);

  const inv = tolls.calculateToll({ axles: '2', payment: 'invoice', direction: 'southbound' });
  assert.equal(inv.tollDueUsd, 11.25);

  const cp = tolls.calculateToll({ axles: '2', payment: 'fastrak', direction: 'southbound', carpool: true });
  assert.equal(cp.tollDueUsd, 8.25);
  assert.equal(cp.carpoolApplied, true);

  const nb = tolls.calculateToll({ axles: '5', payment: 'invoice', direction: 'northbound' });
  assert.equal(nb.tollDueUsd, 0);

  const fiveAxle = tolls.calculateToll({ axles: '5', payment: 'fastrak', direction: 'southbound' });
  assert.equal(fiveAxle.tollDueUsd, 51.25);
});

test('Bay weather classifier flags fog/wind signals and fails closed when unavailable', () => {
  assert.equal(tolls.classifyBayWeather({}).signal, 'UNAVAILABLE');
  assert.equal(tolls.classifyBayWeather({ sfObs: { visibilityMiles: 1.5, windMph: 10 }, alerts: [] }).signal, 'FOG_SIGNAL');
  assert.equal(tolls.classifyBayWeather({ sfObs: { visibilityMiles: 10, windGustMph: 32 }, alerts: [] }).signal, 'WIND_SIGNAL');
  assert.equal(tolls.classifyBayWeather({ sfObs: { visibilityMiles: 10, windMph: 12 }, alerts: [] }).signal, 'CLEAR_BAY');
});

test('API handler sets X-Robots-Tag: noindex, nofollow and rejects POST', async () => {
  const headers = {};
  let statusCode = 0;
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { statusCode = c; return this; },
    json(x) { return x; },
  };
  await handler({ method: 'POST' }, res);
  assert.equal(statusCode, 405);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('Golden Gate HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/golden-gate-bridge-tolls\/">/);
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
