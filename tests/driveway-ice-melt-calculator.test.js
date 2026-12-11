'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const im = require(path.join(root, 'lib/ice-melt.cjs'));
const html = fs.readFileSync(path.join(root, 'public/driveway-ice-melt-calculator/index.html'), 'utf8');

test('Ice melt engine flags rock salt at 5F and computes exact driveway poundage', () => {
  const coldSalt = im.calculateIceMelt({ sqft: 1000, tempF: 5, compoundId: 'rock-salt', severityId: 'light' });
  assert.equal(coldSalt.effective, false);
  assert.equal(coldSalt.recommendedFallback, 'magnesium-chloride');
  assert.equal(coldSalt.totalLbs, 6);

  const cacl = im.calculateIceMelt({ sqft: 1000, tempF: -18, compoundId: 'calcium-chloride', severityId: 'heavy' });
  assert.equal(cacl.effective, true);
  assert.equal(cacl.totalLbs, 9);
});

test('Ice melt HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/driveway-ice-melt-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
