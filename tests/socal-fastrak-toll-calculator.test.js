'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sc = require(path.join(root, 'lib/socal-fastrak.cjs'));
const html = fs.readFileSync(path.join(root, 'public/socal-fastrak-toll-calculator/index.html'), 'utf8');

test('SoCal FasTrak calculator models SR-73 One-Time gap and 91 Express Flex 50% HOV discount', () => {
  const sr73 = sc.calculateSoCalFastrak({ corridorId: 'oc-sr73', hasFastrak: true });
  assert.equal(sr73.totalUsd, 9.76);
  assert.equal(sr73.savingsUsd, 2.39);

  const flex91 = sc.calculateSoCalFastrak({ corridorId: '91-express-peak', hasFastrak: true, hasFlex3Plus: true });
  assert.equal(flex91.totalUsd, 4.93);
});

test('SoCal FasTrak HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/socal-fastrak-toll-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="socal-fastrak-toll-calculator" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
