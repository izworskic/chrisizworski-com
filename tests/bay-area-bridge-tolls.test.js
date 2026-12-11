'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const bata = require(path.join(root, 'lib/bay-area-tolls.cjs'));
const html = fs.readFileSync(path.join(root, 'public/bay-area-bridge-tolls/index.html'), 'utf8');

test('Bay Area toll calculator covers all 7 BATA bridges, tolled vs $0 reverse direction, and 2026 HOV 3+ rules', () => {
  assert.equal(bata.BRIDGES.length, 7);

  const bayReg = bata.calculateBataToll({ date: '2026-06-01', bridgeId: 'bay-bridge', direction: 'tolled', axles: '2', occupants: 1 });
  assert.equal(bayReg.tollDueUsd, 8.50);
  assert.equal(bayReg.carpoolApplied, false);

  const bayFree = bata.calculateBataToll({ date: '2026-06-01', bridgeId: 'bay-bridge', direction: 'free', axles: '5' });
  assert.equal(bayFree.tollDueUsd, 0);

  const hov3 = bata.calculateBataToll({ date: '2026-06-01', bridgeId: 'bay-bridge', direction: 'tolled', axles: '2', occupants: 3, commuteHours: true, hasFlexTag: true, payment: 'fastrak', crossingsPerMonth: 20 });
  assert.equal(hov3.tollDueUsd, 4.25);
  assert.equal(hov3.carpoolApplied, true);
  assert.equal(hov3.monthlyCarpoolSavings, 85);

  const dumbartonHov2 = bata.calculateBataToll({ date: '2026-06-01', bridgeId: 'dumbarton', direction: 'tolled', axles: '2', occupants: 2, commuteHours: true, hasFlexTag: true, payment: 'fastrak' });
  assert.equal(dumbartonHov2.tollDueUsd, 8.50);
  assert.equal(dumbartonHov2.carpoolApplied, false);
  assert.equal(dumbartonHov2.hov2Warning, true);

  const fiveAxle = bata.calculateBataToll({ date: '2026-06-01', bridgeId: 'benicia', direction: 'tolled', axles: '5' });
  assert.equal(fiveAxle.tollDueUsd, 30.50);
});

test('Bay Area tolls follow BATA\'s dated schedule: 2027 split by payment method, HOV at half FasTrak', () => {
  const on = (date, extra = {}) => bata.calculateBataToll({ date, bridgeId: 'bay-bridge', direction: 'tolled', axles: '2', occupants: 1, ...extra });
  assert.equal(on('2026-12-31', { payment: 'invoice' }).tollDueUsd, 8.50);
  assert.equal(on('2027-01-01', { payment: 'fastrak' }).tollDueUsd, 9.00);
  assert.equal(on('2027-01-01', { payment: 'plate' }).tollDueUsd, 9.25);
  assert.equal(on('2027-01-01', { payment: 'invoice' }).tollDueUsd, 10.00);
  assert.equal(on('2027-03-02', { occupants: 3, commuteHours: true, hasFlexTag: true }).tollDueUsd, 4.50);
  assert.equal(on('2030-07-01').tollDueUsd, 10.50);
  const multi = (payment) => bata.calculateBataToll({ date: '2027-01-01', bridgeId: 'carquinez', direction: 'tolled', axles: '5', payment }).tollDueUsd;
  assert.equal(multi('fastrak'), 33.00);
  assert.equal(multi('plate'), 33.25);
  assert.equal(multi('invoice'), 34.00);
  assert.doesNotMatch(on('2027-01-01').note, /8\.50/);
});

test('Bay Area HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/bay-area-bridge-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`));
  }
});
