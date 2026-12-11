'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const grass = require(path.join(root, 'lib/grass-seed-timing.cjs'));
const html = fs.readFileSync(path.join(root, 'public/grass-seed-germination-timing/index.html'), 'utf8');

test('Grass seed timing evaluator enforces cool-season and warm-season soil temperature thresholds', () => {
  const coldFescue = grass.evaluateGrassSeedTiming({ grassId: 'tall-fescue', current5DayAvgF: 43.2, projected5DayAvgF: 45.0 });
  assert.equal(coldFescue.status, 'TOO_COLD');

  const primeFescue = grass.evaluateGrassSeedTiming({ grassId: 'tall-fescue', current5DayAvgF: 58.4, projected5DayAvgF: 61.0 });
  assert.equal(primeFescue.status, 'PLANT_NOW');

  const coldBermuda = grass.evaluateGrassSeedTiming({ grassId: 'bermuda', current5DayAvgF: 58.4, projected5DayAvgF: 61.0 });
  assert.equal(coldBermuda.status, 'TOO_COLD');

  const primeBermuda = grass.evaluateGrassSeedTiming({ grassId: 'bermuda', current5DayAvgF: 72.0, projected5DayAvgF: 74.0 });
  assert.equal(primeBermuda.status, 'PLANT_NOW');

  const hotFescue = grass.evaluateGrassSeedTiming({ grassId: 'tall-fescue', current5DayAvgF: 81.0, projected5DayAvgF: 82.0 });
  assert.equal(hotFescue.status, 'TOO_HOT');
});

test('Pre-emergent conflict screener distinguishes prodiamine/dithiopyr blocks from mesotrione', () => {
  const prod = grass.evaluateGrassSeedTiming({ grassId: 'tall-fescue', current5DayAvgF: 60, preEmergentApplied: 'prodiamine_pendimethalin' });
  assert.equal(prod.preEmergentConflict.blocksSeeding, true);
  assert.equal(prod.preEmergentConflict.severity, 'BLOCKED');

  const meso = grass.evaluateGrassSeedTiming({ grassId: 'tall-fescue', current5DayAvgF: 60, preEmergentApplied: 'mesotrione' });
  assert.equal(meso.preEmergentConflict.blocksSeeding, false);
  assert.equal(meso.preEmergentConflict.severity, 'SAFE_WITH_LABEL');
});

test('Grass seed HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/grass-seed-germination-timing\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.doesNotMatch(html, /open-meteo/i);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`));
  }
});
