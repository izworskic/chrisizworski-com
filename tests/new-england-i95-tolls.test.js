'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ne = require(path.join(root, 'lib/new-england-tolls.cjs'));
const html = fs.readFileSync(path.join(root, 'public/new-england-i95-tolls/index.html'), 'utf8');

test('New England I-95 calculator compares NH 30% discount vs out-of-state E-ZPass & cash', () => {
  const nhIn = ne.calculateNewEnglandToll({ corridorId: 'nh-i95-hampton', tagType: 'in-state' });
  const nhOut = ne.calculateNewEnglandToll({ corridorId: 'nh-i95-hampton', tagType: 'other-ezpass' });
  assert.equal(nhIn.selectedUsd, 1.4);
  assert.equal(nhOut.selectedUsd, 2.0);
});

test('New England I-95 HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/new-england-i95-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="new-england-i95-tolls" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
