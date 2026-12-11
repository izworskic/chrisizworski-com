'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pl = require(path.join(root, 'lib/plains-tolls.cjs'));
const html = fs.readFileSync(path.join(root, 'public/kansas-oklahoma-colorado-tolls/index.html'), 'utf8');

test('Plains/Colorado calculator models K-TAG vs DriveKS and OK PlatePay 2x gap', () => {
  const ks = pl.calculatePlainsToll({ corridorId: 'ks-kc-ok', roundTrip: false });
  assert.equal(ks.tagUsd, 13.75);
  assert.equal(ks.plateUsd, 27.5);

  // Turner Turnpike PIKEPASS (OTA): $5.40 in 2026, $5.75 from Jan 5, 2027; PlatePay kept at 2x as an estimate.
  const okRt = pl.calculatePlainsToll({ corridorId: 'ok-turner', roundTrip: true, date: '2026-12-11' });
  assert.equal(okRt.tagUsd, 10.8);
  assert.equal(okRt.plateUsd, 21.6);
  assert.equal(pl.calculatePlainsToll({ corridorId: 'ok-turner', date: '2027-01-05' }).tagUsd, 5.75);

  // E-470 full length passes plazas A to E: $13.95 ExpressToll, $22.25 License Plate Toll.
  const e470 = pl.calculatePlainsToll({ corridorId: 'co-e470-full', date: '2026-12-11' });
  assert.equal(e470.tagUsd, 13.95);
  assert.equal(e470.plateUsd, 22.25);
});

test('Plains/Colorado HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/kansas-oklahoma-colorado-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="kansas-oklahoma-colorado-tolls" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
