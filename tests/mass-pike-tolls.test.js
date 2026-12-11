'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const mp = require(path.join(root, 'lib/mass-pike.cjs'));
const html = fs.readFileSync(path.join(root, 'public/mass-pike-tolls/index.html'), 'utf8');

test('Mass Pike calculator computes 3-tier E-ZPass MA vs out-of-state vs Pay By Plate', () => {
  const full = mp.calculateMassPike({ routeId: 'ny-boston', roundTrip: false });
  assert.equal(full.ezMaUsd, 4.9);
  assert.equal(full.ezOtherUsd, 6.45);
  assert.equal(full.payByPlateUsd, 9.75);

  const rt = mp.calculateMassPike({ routeId: 'boston-tunnels', roundTrip: true });
  assert.equal(rt.ezMaUsd, 4.1);
  assert.equal(rt.payByPlateUsd, 8.7);
});

test('Mass Pike HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/mass-pike-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="mass-pike-tolls" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
