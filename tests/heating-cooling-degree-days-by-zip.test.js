'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const hc = require(path.join(root, 'lib/hdd-cdd.cjs'));
const handler = require(path.join(root, 'api/hdd-cdd-by-zip.js'));
const html = fs.readFileSync(path.join(root, 'public/heating-cooling-degree-days-by-zip/index.html'), 'utf8');

test('HDD/CDD Base 65 engine computes daily heating/cooling degrees and cost per HDD', () => {
  const cold = hc.dailyDegreeDays(35, 15, 65);
  assert.equal(cold.avgF, 25);
  assert.equal(cold.hdd, 40);
  assert.equal(cold.cdd, 0);

  const hot = hc.dailyDegreeDays(90, 70, 65);
  assert.equal(hot.cdd, 15);
  assert.equal(hot.hdd, 0);

  const norm = hc.estimateWeatherNormalizedCost({ monthlyBillUsd: 175, baseloadUsd: 45, actualPeriodHdd: 650, comparePeriodHdd: 800 });
  assert.equal(norm.costPerHddUsd, 0.2);
  assert.equal(norm.projectedUsd, 205);
});

test('HDD/CDD API handler sets X-Robots-Tag and rejects bad coordinates', async () => {
  let code = 0;
  let headers = {};
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(s) { code = s; return this; },
    json() { return this; },
  };
  await handler({ method: 'GET', query: { lat: '40', lon: '15' } }, res);
  assert.equal(code, 400);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('HDD/CDD HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/heating-cooling-degree-days-by-zip\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
