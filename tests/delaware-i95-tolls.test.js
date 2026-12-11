'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const de = require(path.join(root, 'lib/delaware-tolls.cjs'));
const html = fs.readFileSync(path.join(root, 'public/delaware-i95-tolls/index.html'), 'utf8');

test('Delaware calculator handles directional DMB toll and Route 1 weekend surge', () => {
  const sb = de.calculateDelawareTolls({ routeId: 'i95-plus-dmb', direction: 'southbound', roundTrip: false });
  const nb = de.calculateDelawareTolls({ routeId: 'i95-plus-dmb', direction: 'northbound', roundTrip: false });
  const rt = de.calculateDelawareTolls({ routeId: 'i95-plus-dmb', direction: 'southbound', roundTrip: true });
  assert.equal(sb.totalUsd, 10);
  assert.equal(nb.totalUsd, 4);
  assert.equal(rt.totalUsd, 14);
  assert.equal(de.calculateDelawareTolls({ routeId: 'rt1-weekend' }).totalUsd, 6);
});

test('Delaware HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/delaware-i95-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="delaware-i95-tolls" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
