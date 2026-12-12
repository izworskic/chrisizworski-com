'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ne = require(path.join(root, 'lib/new-england-tolls.cjs'));
const html = fs.readFileSync(path.join(root, 'public/new-england-i95-tolls/index.html'), 'utf8');

test('New England I-95 calculator compares NH 30% discount vs out-of-state E-ZPass & cash', () => {
  const date = '2026-12-11';
  const nhIn = ne.calculateNewEnglandToll({ corridorId: 'nh-i95-hampton', tagType: 'in-state', date });
  const nhOut = ne.calculateNewEnglandToll({ corridorId: 'nh-i95-hampton', tagType: 'other-ezpass', date });
  assert.equal(nhIn.selectedUsd, 1.4);
  assert.equal(nhOut.selectedUsd, 2.0);

  // SB 627: from Jan 1, 2027 drivers without a NH E-ZPass pay double; NH E-ZPass stays $1.40.
  const nhOut27 = ne.calculateNewEnglandToll({ corridorId: 'nh-i95-hampton', tagType: 'other-ezpass', date: '2027-01-01' });
  assert.equal(nhOut27.selectedUsd, 4.0);
  const nhIn27 = ne.calculateNewEnglandToll({ corridorId: 'nh-i95-hampton', tagType: 'in-state', date: '2027-01-01' });
  assert.equal(nhIn27.selectedUsd, 1.4);
  // One tag gets one state's discount: NH E-ZPass pays $1.40 + $3.50 Maine regular rate.
  const combo = ne.calculateNewEnglandToll({ corridorId: 'boston-portland-combo', tagType: 'in-state', date });
  assert.equal(combo.selectedUsd, 4.9);
  assert.match(combo.note, /Maine E-ZPass pays \$4\.80/);
  const combo27 = ne.calculateNewEnglandToll({ corridorId: 'boston-portland-combo', tagType: 'in-state', date: '2027-01-01' });
  assert.equal(combo27.selectedUsd, 4.9);
  assert.match(combo27.note, /Maine E-ZPass pays \$6\.80/);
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
