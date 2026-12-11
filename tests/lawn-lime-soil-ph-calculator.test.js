'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ll = require(path.join(root, 'lib/lawn-lime.cjs'));
const html = fs.readFileSync(path.join(root, 'public/lawn-lime-soil-ph-calculator/index.html'), 'utf8');

test('Lawn lime engine scales by soil buffer texture and enforces 50 lb/1k split warning', () => {
  const clay = ll.calculateSoilPhAmendment({ currentPh: 5.5, targetPh: 6.5, soilTexture: 'clay', lawnSqft: 5000 });
  assert.equal(clay.lbsPer1k, 90);
  assert.equal(clay.totalLbs, 450);
  assert.equal(clay.needsSplit, true);
  assert.equal(clay.applicationsNeeded, 2);

  const okPh = ll.calculateSoilPhAmendment({ currentPh: 6.45, targetPh: 6.5, lawnSqft: 5000 });
  assert.equal(okPh.totalLbs, 0);
});

test('Lawn lime HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/lawn-lime-soil-ph-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
