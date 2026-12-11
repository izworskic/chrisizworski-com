'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const va = require(path.join(root, 'lib/virginia-tolls.cjs'));
const html = fs.readFileSync(path.join(root, 'public/virginia-express-lanes-tolls/index.html'), 'utf8');

test('Virginia Express Lanes enforces E-ZPass Flex requirement for free HOV-3+ travel', () => {
  const flexOk = va.calculateVirginiaToll({ corridorId: 'i95-395', occupants: 3, hasFlex: true });
  assert.equal(flexOk.hovFreeApplied, true);
  assert.equal(flexOk.estimatedUsd, 0);

  const noFlex = va.calculateVirginiaToll({ corridorId: 'i95-395', occupants: 3, hasFlex: false, trafficLevel: 'mid' });
  assert.equal(noFlex.hovFreeApplied, false);
  assert.equal(noFlex.estimatedUsd, 16);

  const dullesFlex = va.calculateVirginiaToll({ corridorId: 'dulles-main-ramp', occupants: 3, hasFlex: true });
  assert.equal(dullesFlex.hovFreeApplied, false);
  assert.equal(dullesFlex.estimatedUsd, 6);
});

test('Virginia HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/virginia-express-lanes-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="virginia-express-lanes-tolls" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
