'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pa = require(path.join(root, 'lib/pa-turnpike.cjs'));
const html = fs.readFileSync(path.join(root, 'public/pennsylvania-turnpike-tolls/index.html'), 'utf8');

test('PA Turnpike calculator computes Pittsburgh-to-Philly exact 2026 spread and per-mile formula', () => {
  const full = pa.calculatePaTurnpike({ routeId: 'pgh-phl', roundTrip: false });
  assert.equal(full.ezPassUsd, 41.17);
  assert.equal(full.tollByPlateUsd, 82.34);
  assert.equal(full.savingsUsd, 41.17);

  const custom = pa.calculatePaTurnpike({ routeId: 'custom', customMiles: 100, roundTrip: true });
  assert.equal(custom.ezPassUsd, 16.86);
  assert.equal(custom.tollByPlateUsd, 33.72);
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
