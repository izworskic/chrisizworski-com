'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const mg = require(path.join(root, 'lib/mulch-gravel.cjs'));
const html = fs.readFileSync(path.join(root, 'public/mulch-gravel-landscape-calculator/index.html'), 'utf8');

test('Mulch and gravel engine computes exact 1 cubic yard equivalence and rock tonnage', () => {
  const mulch1yd = mg.calculateLandscapeMaterial({ sqft: 108, depthInches: 3, materialId: 'hardwood-mulch', wastePct: 0 });
  assert.equal(mulch1yd.cubicFeet, 27);
  assert.equal(mulch1yd.cubicYards, 1);
  assert.equal(mulch1yd.bagsCount, 14);
  assert.equal(mulch1yd.tons, 0.35);

  const gravel1yd = mg.calculateLandscapeMaterial({ sqft: 108, depthInches: 3, materialId: 'pea-gravel', wastePct: 0 });
  assert.equal(gravel1yd.bagsCount, 54);
  assert.equal(gravel1yd.tons, 1.35);
});

test('Mulch/Gravel HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/mulch-gravel-landscape-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
