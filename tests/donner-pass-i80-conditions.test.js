'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dp = require(path.join(root, 'lib/donner-pass.cjs'));
const handler = require(path.join(root, 'api/donner-pass-status.js'));
const html = fs.readFileSync(path.join(root, 'public/donner-pass-i80-conditions/index.html'), 'utf8');

test('Caltrans R1/R2/R3 evaluator enforces snow-tire, AWD, trailer, and mandatory trunk-carry law', () => {
  const awdR2Pass = dp.evaluateCaltransChainControl({
    level: 'R2', drivetrain: 'awd_4wd', snowTires: 'all_4', treadDepth: 'ge_6_32', carryingChains: true,
  });
  assert.equal(awdR2Pass.status, 'PASS_CARRY_CHAINS');
  assert.equal(awdR2Pass.mustInstallChains, false);

  const awdR2NoTrunkChains = dp.evaluateCaltransChainControl({
    level: 'R2', drivetrain: 'awd_4wd', snowTires: 'all_4', treadDepth: 'ge_6_32', carryingChains: false,
  });
  assert.equal(awdR2NoTrunkChains.status, 'TURN_BACK_NO_CHAINS');
  assert.equal(awdR2NoTrunkChains.allowedPastCheckpoint, false);

  const twoWdR2 = dp.evaluateCaltransChainControl({
    level: 'R2', drivetrain: '2wd', snowTires: 'all_4', treadDepth: 'ge_6_32', carryingChains: true,
  });
  assert.equal(twoWdR2.status, 'INSTALL_CHAINS');
  assert.equal(twoWdR2.mustInstallChains, true);

  const trailerR1 = dp.evaluateCaltransChainControl({
    level: 'R1', drivetrain: 'awd_4wd', snowTires: 'all_4', treadDepth: 'ge_6_32', towingTrailer: true, carryingChains: true,
  });
  assert.equal(trailerR1.status, 'INSTALL_CHAINS');

  const r3All = dp.evaluateCaltransChainControl({
    level: 'R3', drivetrain: 'awd_4wd', snowTires: 'all_4', treadDepth: 'ge_6_32', carryingChains: true,
  });
  assert.equal(r3All.status, 'INSTALL_CHAINS');
  assert.equal(r3All.mustInstallChains, true);
});

test('Sierra weather classifier fails closed when unavailable and flags severe alerts', () => {
  assert.equal(dp.classifySierraWeather({}).signal, 'UNAVAILABLE');
  assert.equal(dp.classifySierraWeather({
    stations: [{ visibilityMiles: 0.4, windGustMph: 52 }],
    alerts: [{ event: 'Winter Storm Warning' }],
  }).signal, 'SEVERE_SIERRA_WEATHER');
  assert.equal(dp.classifySierraWeather({
    stations: [{ visibilityMiles: 10, windMph: 8 }],
  }).signal, 'CLEAR_SIERRA');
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

test('Donner Pass HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/donner-pass-i80-conditions\/">/);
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
