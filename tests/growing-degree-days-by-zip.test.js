'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const gdd = require(path.join(root, 'lib/gdd-timing.cjs'));
const handler = require(path.join(root, 'api/gdd-timing.js'));
const html = fs.readFileSync(path.join(root, 'public/growing-degree-days-by-zip/index.html'), 'utf8');

test('Base 50 GDD computation and milestone classification behave accurately', () => {
  assert.equal(gdd.dailyGdd(45, 30, 50), 0);
  assert.equal(gdd.dailyGdd(80, 60, 50), 20);

  const ms = gdd.classifyGddMilestones(500, 540);
  assert.equal(ms.find((m) => m.id === 'crabgrass_germination').status, 'PASSED');
  assert.equal(ms.find((m) => m.id === 'preventative_grub_control').status, 'ACTIVE_WINDOW');
  assert.equal(ms.find((m) => m.id === 'japanese_beetle_adults').status, 'UPCOMING');
});

test('API handler sets X-Robots-Tag: noindex, nofollow and validates U.S. coordinates', async () => {
  const headers = {};
  let statusCode = 0;
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(c) { statusCode = c; return this; },
    json(x) { return x; },
  };
  await handler({ method: 'GET', query: { lat: '95', lon: '0' } }, res);
  assert.equal(statusCode, 400);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('GDD HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/growing-degree-days-by-zip\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.doesNotMatch(html, /open-meteo/i);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
