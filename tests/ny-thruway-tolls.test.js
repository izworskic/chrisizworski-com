'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ny = require(path.join(root, 'lib/ny-thruway.cjs'));
const html = fs.readFileSync(path.join(root, 'public/ny-thruway-tolls/index.html'), 'utf8');

test('NY Thruway calculator models dated-facts rates, one-way Cuomo Bridge, Jan 2027 step, and annual savings', () => {
  const date = '2026-12-11';
  const full = ny.calculateNyThruway({ routeId: 'buffalo-albany', roundTrip: false, date });
  assert.equal(full.nyEzPassUsd, 12.85);
  assert.equal(full.nonNyRateUsd, 22.49);
  assert.deepEqual(full.seg, [0, 3]);

  // Thruway GMMCB chart: $7.25 / $12.69 in 2026, $7.75 / $13.56 from Jan 1, 2027; one way only
  const bridgeRt = ny.calculateNyThruway({ routeId: 'cuomo-bridge', roundTrip: true, date });
  assert.equal(bridgeRt.nyEzPassUsd, 7.25);
  assert.equal(bridgeRt.nonNyRateUsd, 12.69);
  assert.equal(ny.calculateNyThruway({ routeId: 'cuomo-bridge', date: '2027-01-01' }).nyEzPassUsd, 7.75);

  // I-87 southbound into NYC crosses the bridge; round trip pays it once
  const woodbury = ny.calculateNyThruway({ routeId: 'woodbury-nyc', date });
  assert.equal(woodbury.nyEzPassUsd, 9.75);
  assert.equal(ny.calculateNyThruway({ routeId: 'woodbury-nyc', roundTrip: true, date }).nyEzPassUsd, 12.25);
  assert.equal(ny.calculateNyThruway({ routeId: 'albany-nyc', date }).nyEzPassUsd, 13.68);
  // System-wide 5% step on Jan 1, 2027
  assert.equal(ny.calculateNyThruway({ routeId: 'buffalo-albany', date: '2027-01-02' }).nyEzPassUsd, 13.49);

  const ann = ny.calculateAnnualTagSavings({ routeId: 'buffalo-albany', roundTrip: false, tripsPerYear: 10, date });
  assert.equal(ann.annualSavingsUsd, 96.4);
});

test('NY Thruway HTML satisfies dated-facts, Experience OS 2.1 UI, Visual Discovery, bookmarks, and SEO/Ads contracts', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/ny-thruway-tolls\/">/);
  assert.match(html, /dated-facts\.js/);
  assert.match(html, /data-fact="ny-cuomo-bridge"/);
  assert.match(html, /ny-thruway-experience\.css/);
  assert.match(html, /ny-thruway-tolls-social\.jpg/);
  assert.ok(fs.existsSync(path.join(root, 'public/assets/visual-discovery/ny-thruway-tolls-social.jpg')));
  assert.ok(fs.existsSync(path.join(root, 'public/assets/visual-discovery/ny-thruway-tolls-discover.jpg')));
  assert.match(html, /id="nytSvgStrip"/);
  assert.match(html, /data-route-pill="cuomo-bridge"/);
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
