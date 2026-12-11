'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const fl = require(path.join(root, 'lib/florida-sunpass.cjs'));
const html = fs.readFileSync(path.join(root, 'public/florida-sunpass-tolls/index.html'), 'utf8');

test('Florida SunPass calculator computes MCO, Alligator Alley, Skyway, Turnpike, custom +25%, and rental fees', () => {
  assert.equal(fl.CORRIDORS.length, 5);

  const mco = fl.calculateFloridaTolls({ corridorId: 'mco-disney', roundTrip: true, tripDays: 5, rentalDailyFee: 6.95, hasEzPass: false });
  assert.equal(mco.electronicTotal, 4.42);
  assert.equal(mco.tbpTotal, 5.02);
  assert.equal(mco.sunpassMiniTotal, 9.41);
  assert.equal(mco.rentalTotal, 39.77);
  assert.match(mco.bestOption, /MCO Visitor Toll Pass/);

  const skyway = fl.calculateFloridaTolls({ corridorId: 'sunshine-skyway', roundTrip: false, tripDays: 1, rentalDailyFee: 0 });
  assert.equal(skyway.electronicTotal, 1.16);
  assert.equal(skyway.tbpTotal, 1.62);

  const alley = fl.calculateFloridaTolls({ corridorId: 'alligator-alley', roundTrip: false, hasEzPass: true });
  assert.equal(alley.electronicTotal, 3.18);
  assert.equal(alley.tbpTotal, 3.51);
  assert.match(alley.bestOption, /physical E-ZPass/);

  const custom = fl.calculateFloridaTolls({ corridorId: 'custom', customSunpassUsd: 8.00, roundTrip: false });
  assert.equal(custom.electronicTotal, 8.00);
  assert.equal(custom.tbpTotal, 10.00);
});

test('Florida SunPass HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/florida-sunpass-tolls\/">/);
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
