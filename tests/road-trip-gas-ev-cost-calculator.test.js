'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const rt = require(path.join(root, 'lib/road-trip-cost.cjs'));
const html = fs.readFileSync(path.join(root, 'public/road-trip-gas-ev-cost-calculator/index.html'), 'utf8');

test('Road trip calculator computes fuel vs EV blended home/fast-charging cost and winter loss', () => {
  const mild = rt.calculateRoadTripCost({
    oneWayMiles: 300,
    roundTrip: false,
    mpg: 30,
    gasPriceUsd: 3.5,
    evMiPerKwh: 3.0,
    homeChargePct: 100,
    homeRateUsd: 0.15,
    winterPenalty: false,
    oneWayTollsUsd: 10,
    riders: 2,
  });
  assert.equal(mild.gasFuelUsd, 35);
  assert.equal(mild.evChargeUsd, 15);
  assert.equal(mild.tollsTotalUsd, 10);
  assert.equal(mild.evPerPersonUsd, 12.5);

  const winter = rt.calculateRoadTripCost({
    oneWayMiles: 300,
    roundTrip: false,
    evMiPerKwh: 3.0,
    homeChargePct: 100,
    homeRateUsd: 0.15,
    winterPenalty: true,
    oneWayTollsUsd: 0,
  });
  assert.equal(winter.evChargeUsd, 18.75);
});

test('Road trip HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/road-trip-gas-ev-cost-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
