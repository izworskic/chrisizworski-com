'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const gn = require(path.join(root, 'lib/ga-nc-tolls.cjs'));
const html = fs.readFileSync(path.join(root, 'public/georgia-nc-toll-calculator/index.html'), 'utf8');

test('GA/NC calculator enforces GA tag requirement and NC Bill-by-Mail savings', () => {
  // NC Quick Pass 2026 (NCDOT): $4.17 + $4.33 for both Triangle Expressway sections; Bill by Mail keeps its estimated ratio.
  const ncPass = gn.calculateGaNcToll({ corridorId: 'nc-triangle', hasTag: true, date: '2026-12-11' });
  const ncMail = gn.calculateGaNcToll({ corridorId: 'nc-triangle', hasTag: false, date: '2026-12-11' });
  assert.equal(ncPass.fareUsd, 8.5);
  assert.equal(ncMail.fareUsd, 11.49);
  assert.equal(gn.calculateGaNcToll({ corridorId: 'nc-monroe', hasTag: true, date: '2026-12-11' }).fareUsd, 2.96);

  const gaNoTag = gn.calculateGaNcToll({ corridorId: 'ga-i85-express', hasTag: false });
  assert.equal(gaNoTag.tagRequiredViolationRisk, true);
});

test('GA/NC HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/georgia-nc-toll-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="georgia-nc-toll-calculator" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
