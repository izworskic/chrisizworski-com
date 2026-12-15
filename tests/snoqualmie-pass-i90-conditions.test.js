'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sq = require(path.join(root, 'lib/snoqualmie-pass.cjs'));
const handler = require(path.join(root, 'api/snoqualmie-pass-status.js'));
const html = fs.readFileSync(path.join(root, 'public/snoqualmie-pass-i90-conditions/index.html'), 'utf8');

test('WSDOT Cascade evaluator enforces AWD chain-carry law, trailer rules, and Chains All', () => {
  const awdPass = sq.evaluateWsdotTraction({
    level: 'chains_except_awd', drivetrain: 'awd_4wd', approvedTractionTires: true, carryingChains: true,
  });
  assert.equal(awdPass.status, 'PASS_CARRY_CHAINS');
  assert.equal(awdPass.mustInstallChains, false);

  const awdNoChains = sq.evaluateWsdotTraction({
    level: 'chains_except_awd', drivetrain: 'awd_4wd', approvedTractionTires: true, carryingChains: false,
  });
  assert.equal(awdNoChains.status, 'TURN_BACK_NO_CHAINS');

  const trailer = sq.evaluateWsdotTraction({
    level: 'chains_except_awd', drivetrain: 'awd_4wd', approvedTractionTires: true, towingTrailer: true, carryingChains: true,
  });
  assert.equal(trailer.status, 'INSTALL_CHAINS');

  const allChains = sq.evaluateWsdotTraction({
    level: 'chains_all', drivetrain: 'awd_4wd', approvedTractionTires: true, carryingChains: true,
  });
  assert.equal(allChains.mustInstallChains, true);
});

test('Cascade weather classifier fails closed when unavailable and flags severe alerts', () => {
  assert.equal(sq.classifyCascadeWeather({}).signal, 'UNAVAILABLE');
  assert.equal(sq.classifyCascadeWeather({
    stations: [{ visibilityMiles: 0.25, windMph: 20 }],
    alerts: [{ event: 'Winter Storm Warning' }],
  }).signal, 'SEVERE_CASCADE_WEATHER');
});

test('API handler sets X-Robots-Tag: noindex, nofollow and rejects POST', async () => {
  const headers = {};
  let statusCode = 0;
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { statusCode = c; return this; },
    json(x) { return x; },
  };
  await handler({ method: 'POST' }, res);
  assert.equal(statusCode, 405);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('Snoqualmie HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/snoqualmie-pass-i90-conditions\/">/);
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
