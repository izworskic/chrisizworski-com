'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const nj = require(path.join(root, 'lib/nj-turnpike.cjs'));
const html = fs.readFileSync(path.join(root, 'public/nj-turnpike-parkway-tolls/index.html'), 'utf8');

test('NJ Turnpike calculator distinguishes NJ E-ZPass off-peak vs out-of-state E-ZPass and GSP flat toll', () => {
  const date = '2026-12-11';
  const njOff = nj.calculateNjToll({ routeId: 'njtp-full', tagOrigin: 'nj_ezpass', period: 'off_peak', date });
  assert.equal(njOff.totalUsd, 16.05);

  const outOfState = nj.calculateNjToll({ routeId: 'njtp-full', tagOrigin: 'out_of_state_ezpass', period: 'off_peak', date });
  assert.equal(outOfState.totalUsd, 21.40);

  const gsp = nj.calculateNjToll({ routeId: 'gsp-barrier', tagOrigin: 'nj_ezpass', period: 'off_peak', roundTrip: true, date });
  assert.equal(gsp.totalUsd, 4.46);

  // NJTA's 3% step on Jan 1, 2027
  assert.equal(nj.calculateNjToll({ routeId: 'njtp-full', tagOrigin: 'out_of_state_ezpass', date: '2027-01-01' }).totalUsd, 22.04);
});

test('NJ Turnpike HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/nj-turnpike-parkway-tolls\/">/);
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
