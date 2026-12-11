'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const lc = require(path.join(root, 'lib/lawn-calc.cjs'));
const html = fs.readFileSync(path.join(root, 'public/lawn-fertilizer-seed-calculator/index.html'), 'utf8');

test('Lawn calculator computes N-P-K bags, burn risk, seed rates, and topsoil cubic yards', () => {
  const f = lc.calculateFertilizer({ sqFt: 5000, targetNitrogenPer1k: 0.75, npkN: 24, npkP: 0, npkK: 10, bagWeightLb: 15 });
  assert.equal(f.totalProductLb, 15.63);
  assert.equal(f.bagsNeeded, 2);
  assert.equal(f.burnRisk, false);

  const highN = lc.calculateFertilizer({ sqFt: 5000, targetNitrogenPer1k: 1.5, npkN: 30, bagWeightLb: 15 });
  assert.equal(highN.burnRisk, true);

  const s = lc.calculateSeed({ sqFt: 5000, grassId: 'tall-fescue', mode: 'overseed', bagWeightLb: 10 });
  assert.equal(s.totalSeedLb, 20);
  assert.equal(s.bagsNeeded, 2);

  const top = lc.calculateTopsoil({ sqFt: 5000, depthInches: 0.5 });
  assert.equal(top.cubicYards, 7.72);
});

test('Lawn calc HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/lawn-fertilizer-seed-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
