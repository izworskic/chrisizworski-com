'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ny = require(path.join(root, 'lib/ny-thruway.cjs'));
const html = fs.readFileSync(path.join(root, 'public/ny-thruway-tolls/index.html'), 'utf8');

test('NY Thruway calculator models NY E-ZPass vs non-NY differential and one-way Cuomo Bridge', () => {
  const full = ny.calculateNyThruway({ routeId: 'buffalo-albany', roundTrip: false });
  assert.equal(full.nyEzPassUsd, 12.85);
  assert.equal(full.nonNyRateUsd, 22.49);

  const bridgeRt = ny.calculateNyThruway({ routeId: 'cuomo-bridge', roundTrip: true });
  assert.equal(bridgeRt.nyEzPassUsd, 6.25);
  assert.equal(bridgeRt.nonNyRateUsd, 10.94);
});

test('NY Thruway HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/ny-thruway-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="ny-thruway-tolls" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
