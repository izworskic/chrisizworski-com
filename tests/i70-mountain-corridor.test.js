'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const corridor = require(path.join(root, 'lib/i70-corridor.cjs'));
const handler = require(path.join(root, 'api/i70-corridor-status.js'));
const html = fs.readFileSync(path.join(root, 'public/i70-mountain-corridor/index.html'), 'utf8');

test('Colorado Traction Law checks Code 15 tread/tire rules, chains fallback, and Code 16 AWD requirement', () => {
  const okWinter = corridor.evaluateTractionLaw({ drivetrain: 'awd_4wd', tireType: '3pmsf', treadDepth: 'ge_3_16', activeLaw: 'code15' });
  assert.equal(okWinter.compliant, true);
  // Penalty comes from data/dated-facts/facts.json and cites CDOT's own release.
  const fine = require(path.join(root, 'public/assets/dated-facts-data.js')).facts['co-traction-law-fine'];
  const current = fine.schedule[fine.schedule.length - 1].value;
  assert.equal(okWinter.fineStandard, current.total);
  assert.equal(okWinter.fineBase + okWinter.fineSurcharge, okWinter.fineStandard);
  assert.match(okWinter.fineSource.url, /^https:\/\/www\.codot\.gov\//);
  assert.equal(okWinter.fineBlocking, undefined);

  const badTread = corridor.evaluateTractionLaw({ drivetrain: 'awd_4wd', tireType: 'ms', treadDepth: 'lt_3_16', carryingChainsOrAtd: false, activeLaw: 'code15' });
  assert.equal(badTread.compliant, false);

  const savedByChains = corridor.evaluateTractionLaw({ drivetrain: '2wd', tireType: 'summer_or_other', treadDepth: 'lt_3_16', carryingChainsOrAtd: true, activeLaw: 'code15' });
  assert.equal(savedByChains.compliant, true);

  const awdCode16NoChains = corridor.evaluateTractionLaw({ drivetrain: 'awd_4wd', tireType: '3pmsf', treadDepth: 'ge_3_16', carryingChainsOrAtd: false, activeLaw: 'code16' });
  assert.equal(awdCode16NoChains.compliant, false);

  const awdCode16WithChains = corridor.evaluateTractionLaw({ drivetrain: 'awd_4wd', tireType: '3pmsf', treadDepth: 'ge_3_16', carryingChainsOrAtd: true, activeLaw: 'code16' });
  assert.equal(awdCode16WithChains.compliant, true);
});

test('Eisenhower Tunnel height checker enforces 13 ft 11 in limit and HazMat US-6 Loveland Pass bypass', () => {
  const maxAllowed = corridor.evaluateTunnelClearance({ feet: 13, inches: 11, hazmat: false });
  assert.equal(maxAllowed.allowedInTunnel, true);
  assert.equal(maxAllowed.clearanceMarginInches, 0);

  const overHeight = corridor.evaluateTunnelClearance({ feet: 14, inches: 0, hazmat: false });
  assert.equal(overHeight.allowedInTunnel, false);
  assert.match(overHeight.route, /US-6 Loveland Pass/);

  const hazmatBypass = corridor.evaluateTunnelClearance({ feet: 11, inches: 6, hazmat: true });
  assert.equal(hazmatBypass.allowedInTunnel, false);
});

test('Corridor weather classifier fails closed when unavailable and flags severe alerts', () => {
  assert.equal(corridor.classifyCorridorWeather({}).signal, 'UNAVAILABLE');
  assert.equal(corridor.classifyCorridorWeather({
    stations: [{ visibilityMiles: 0.5, windGustMph: 50 }],
    alerts: [{ event: 'Winter Storm Warning' }],
  }).signal, 'SEVERE_MOUNTAIN_WEATHER');
  assert.equal(corridor.classifyCorridorWeather({
    stations: [{ visibilityMiles: 10, windMph: 8 }],
  }).signal, 'CLEAR_CORRIDOR');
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

test('I-70 HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/i70-mountain-corridor\/">/);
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
