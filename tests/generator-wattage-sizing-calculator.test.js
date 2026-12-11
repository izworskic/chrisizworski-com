'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const gn = require(path.join(root, 'lib/generator-sizing.cjs'));
const html = fs.readFileSync(path.join(root, 'public/generator-wattage-sizing-calculator/index.html'), 'utf8');

test('Generator sizing computes running watts, highest motor surge, and 30A vs 50A inlet', () => {
  const basic = gn.calculateGeneratorSizing(['furnace', 'fridge', 'sump', 'lights-wifi'], { headroomPct: 20 });
  assert.equal(basic.runningWatts, 2800);
  assert.equal(basic.maxAdditionalSurge, 2000);
  assert.equal(basic.totalPeakWatts, 4800);
  assert.match(basic.inletAmps, /^30A/);

  const big = gn.calculateGeneratorSizing(['furnace', 'well-pump', 'sump', 'central-ac', 'microwave'], { headroomPct: 20 });
  assert.match(big.inletAmps, /^50A/);
});

test('Generator HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/generator-wattage-sizing-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
