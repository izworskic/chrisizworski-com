'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const il = require(path.join(root, 'lib/illinois-ipass.cjs'));
const html = fs.readFileSync(path.join(root, 'public/illinois-ipass-toll-calculator/index.html'), 'utf8');

test('Illinois calculator combines Tollway + $8.10 Chicago Skyway and distinguishes 7d vs 14d grace periods', () => {
  const rt = il.calculateIllinoisTrip({ includeSkyway: true, tollwayPlazas: 4, avgPlazaUsd: 0.95, roundTrip: true, paymentMode: 'ipass_ezpass' });
  assert.equal(rt.tollwayTotal, 7.60);
  assert.equal(rt.skywayTotal, 16.20);
  assert.equal(rt.totalTripUsd, 23.80);
  assert.equal(rt.graceStatus, 'NO_MISSED_TOLL');

  const day10 = il.calculateIllinoisTrip({ includeSkyway: true, paymentMode: 'pay_by_plate', daysSinceTravel: 10 });
  assert.equal(day10.graceStatus, 'SKYWAY_EXPIRED');

  const day16 = il.calculateIllinoisTrip({ includeSkyway: false, paymentMode: 'pay_by_plate', daysSinceTravel: 16 });
  assert.equal(day16.graceStatus, 'BOTH_EXPIRED');
});

test('Illinois I-PASS HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/illinois-ipass-toll-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
