'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const tx = require(path.join(root, 'lib/texas-toll.cjs'));
const html = fs.readFileSync(path.join(root, 'public/texas-toll-tag-calculator/index.html'), 'utf8');

test('Texas toll calculator computes ZipCash surcharges and annual tag savings', () => {
  const dfw = tx.calculateTexasTolls({ regionId: 'dfw-ntta', tripsPerMonth: 40, tagId: 'ntta-tolltag' });
  assert.equal(dfw.perTripTagUsd, 2.40);
  assert.equal(dfw.perTripMailUsd, 4.80);
  assert.equal(dfw.monthlyTagUsd, 96);
  assert.equal(dfw.monthlyMailUsd, 192);
  assert.equal(dfw.annualSavingsUsd, 1152);
  assert.equal(dfw.tagCheck.accepted, true);
});

test('Texas tag interoperability checker distinguishes PIKEPASS/SunPass PRO from E-ZPass/FasTrak', () => {
  assert.equal(tx.evaluateTexasTag({ tagId: 'hctra-eztag' }).accepted, true);
  assert.equal(tx.evaluateTexasTag({ tagId: 'pikepass' }).accepted, true);
  assert.equal(tx.evaluateTexasTag({ tagId: 'sunpass-pro' }).accepted, true);
  assert.equal(tx.evaluateTexasTag({ tagId: 'ezpass' }).accepted, false);
  assert.equal(tx.evaluateTexasTag({ tagId: 'fastrak' }).accepted, false);
});

test('Texas Toll HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/texas-toll-tag-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`));
  }
});
