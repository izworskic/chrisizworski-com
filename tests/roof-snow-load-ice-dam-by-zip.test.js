'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const rs = require(path.join(root, 'lib/roof-snow-risk.cjs'));
const handler = require(path.join(root, 'api/roof-snow-risk.js'));
const html = fs.readFileSync(path.join(root, 'public/roof-snow-load-ice-dam-by-zip/index.html'), 'utf8');

test('Roof snow calculator computes psf, total tonnage, and freeze-thaw risk bands', () => {
  const wet = rs.calculateRoofSnowLoad({ depthInches: 18, densityId: 'wet', roofSqft: 2000, pitch: 'flat' });
  assert.equal(wet.psf, 31.5);
  assert.equal(wet.riskBand, 'HIGH_DAM_RISK');
  assert.equal(wet.totalTons, 31.5);

  const dam = rs.analyzeFreezeThawPeriods([
    { name: 'Today', temperature: 36, shortForecast: 'Light Rain' },
    { name: 'Tonight', temperature: 21, shortForecast: 'Clear' },
    { name: 'Tomorrow', temperature: 35, shortForecast: 'Partly Sunny' },
    { name: 'Tomorrow Night', temperature: 22, shortForecast: 'Clear' },
  ]);
  assert.equal(dam.freezeThawCount, 2);
  assert.equal(dam.rainDays, 1);
  assert.equal(dam.level, 'HIGH_DAM_RISK');
});

test('Roof snow API sets X-Robots-Tag and rejects bad coordinates', async () => {
  let code = 0;
  let headers = {};
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(s) { code = s; return this; },
    json() { return this; },
  };
  await handler({ method: 'GET', query: { lat: '95', lon: '-83' } }, res);
  assert.equal(code, 400);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('Roof snow HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/roof-snow-load-ice-dam-by-zip\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
