'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const oi = require(path.join(root, 'lib/oh-in-turnpike.cjs'));
const html = fs.readFileSync(path.join(root, 'public/ohio-indiana-turnpike-tolls/index.html'), 'utf8');

test('Ohio/Indiana calculator models directional OH rates, IN through-trip, and Skyway add-on', () => {
  const date = '2026-12-11';
  const wb = oi.calculateOhInTrip({ scope: 'ohio-only', direction: 'westbound', date });
  assert.equal(wb.ezPassUsd, 19);
  assert.equal(wb.cashCardUsd, 27.75);

  const eb = oi.calculateOhInTrip({ scope: 'ohio-only', direction: 'eastbound', date });
  assert.equal(eb.ezPassUsd, 16);

  const combinedSky = oi.calculateOhInTrip({ scope: 'combined', direction: 'westbound', includeSkyway: true, date });
  // Indiana 2026: $16.21 plus the reported 72-cent June 30, 2026 increase
  assert.equal(combinedSky.ezPassUsd, 44.03);
  assert.equal(combinedSky.indianaEstimate, true);

  // Jan 1, 2027: 2.7% step to the quarter dollar; westbound E-ZPass matches the 2027 schedule ($19.50)
  const wb27 = oi.calculateOhInTrip({ scope: 'ohio-only', direction: 'westbound', date: '2027-01-01' });
  assert.equal(wb27.ezPassUsd, 19.5);
  assert.equal(wb27.ohioEstimate, true);

  // Jan 1, 2027: Indiana Toll Road operator's published through-trip rates
  const in27 = oi.calculateOhInTrip({ scope: 'indiana-only', direction: 'westbound', date: '2027-01-01' });
  assert.equal(in27.ezPassUsd, 17.44);
  assert.equal(in27.cashCardUsd, 17.4);
  assert.equal(in27.indianaEstimate, false);
  const inDec31 = oi.calculateOhInTrip({ scope: 'indiana-only', direction: 'westbound', date: '2026-12-31' });
  assert.equal(inDec31.ezPassUsd, 16.93);
});

test('Ohio/Indiana HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/ohio-indiana-turnpike-tolls\/">/);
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
