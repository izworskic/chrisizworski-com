'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const tw = require(path.join(root, 'lib/towing-calc.cjs'));
const html = fs.readFileSync(path.join(root, 'public/towing-payload-tongue-weight-calculator/index.html'), 'utf8');

test('Towing calculator catches payload overflow before max tow rating is reached', () => {
  const over = tw.calculateTowingSafety({
    maxTowLbs: 9000,
    doorPayloadLbs: 1500,
    passengersLbs: 650,
    cargoLbs: 200,
    hitchLbs: 85,
    loadedTrailerLbs: 6000,
    tonguePct: 13,
  });
  assert.equal(over.tongueWeightLbs, 780);
  assert.equal(over.remainingTowLbs, 3000);
  assert.equal(over.remainingPayloadLbs, -215);
  assert.equal(over.verdict, 'OVER_LIMIT');
});

test('Towing HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/towing-payload-tongue-weight-calculator\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});

test('Towing calculator flags tongue weight above 15% for a bumper-pull trailer', () => {
  const heavyTongue = require(path.join(root, 'lib/towing-calc.cjs')).calculateTowingSafety({
    maxTowLbs: 9000, doorPayloadLbs: 2000, passengersLbs: 300, cargoLbs: 100, hitchLbs: 85, loadedTrailerLbs: 5000, tonguePct: 18,
  });
  assert.equal(heavyTongue.verdict, 'MARGINAL');
  assert.match(heavyTongue.summary, /above 15%/);
});

test('Fifth-wheel and gooseneck pin weight uses the 15 to 25% band', () => {
  const calc = require(path.join(root, 'lib/towing-calc.cjs')).calculateTowingSafety;
  const fifth = calc({ maxTowLbs: 14000, doorPayloadLbs: 4000, passengersLbs: 300, cargoLbs: 100, hitchLbs: 150, loadedTrailerLbs: 8000, tonguePct: 20, trailerType: 'fifth-wheel' });
  assert.equal(fifth.remainingPayloadLbs, 1850);
  assert.equal(fifth.verdict, 'SAFE');
  const heavyPin = calc({ maxTowLbs: 14000, doorPayloadLbs: 4000, passengersLbs: 300, cargoLbs: 100, hitchLbs: 150, loadedTrailerLbs: 8000, tonguePct: 28, trailerType: 'fifth-wheel' });
  assert.equal(heavyPin.verdict, 'MARGINAL');
  assert.match(heavyPin.summary, /above 25%/);
});
