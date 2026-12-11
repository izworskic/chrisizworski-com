'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pa = require(path.join(root, 'lib/pa-turnpike.cjs'));
const html = fs.readFileSync(path.join(root, 'public/pennsylvania-turnpike-tolls/index.html'), 'utf8');

test('PA Turnpike calculator applies the per-mile rate and segment fees, with the Jan 3, 2027 step', () => {
  const date = '2026-12-11';
  // 269 mi x $0.073 + 19 segments x $1.13; Toll By Plate double
  const full = pa.calculatePaTurnpike({ routeId: 'pgh-phl', roundTrip: false, date });
  assert.equal(full.ezPassUsd, 41.11);
  assert.equal(full.tollByPlateUsd, 82.22);
  assert.equal(full.estimate, true);

  const custom = pa.calculatePaTurnpike({ routeId: 'custom', customMiles: 100, roundTrip: true, date });
  assert.equal(custom.segments, 7);
  assert.equal(custom.ezPassUsd, 30.42);
  assert.equal(custom.tollByPlateUsd, 60.84);

  // 2027: $0.075/mi + $1.17 per segment from Jan 3, 2027 (still 2026 rates on Jan 2)
  assert.equal(pa.calculatePaTurnpike({ routeId: 'pgh-phl', date: '2027-01-02' }).ezPassUsd, 41.11);
  assert.equal(pa.calculatePaTurnpike({ routeId: 'pgh-phl', date: '2027-01-03' }).ezPassUsd, 42.41);
});

test('PA Turnpike HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/pennsylvania-turnpike-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
