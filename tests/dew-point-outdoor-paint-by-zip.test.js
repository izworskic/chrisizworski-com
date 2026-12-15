'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dp = require(path.join(root, 'lib/dew-point-window.cjs'));
const handler = require(path.join(root, 'api/dew-point-window.js'));
const html = fs.readFileSync(path.join(root, 'public/dew-point-outdoor-paint-by-zip/index.html'), 'utf8');

test('Dew point engine computes Magnus dew point and enforces 5F paint spread rule', () => {
  const go = dp.evaluatePaintHour({ tempF: 72, rh: 50, precipChancePct: 10 });
  assert.equal(go.paintStatus, 'GO');
  assert.ok(go.spreadF >= 5);

  const noGo = dp.evaluatePaintHour({ tempF: 60, rh: 92, precipChancePct: 10 });
  assert.equal(noGo.paintStatus, 'NO_GO');
  assert.equal(dp.classifyComfortBand(73).band, 'OPPRESSIVE');
});

test('Dew point API handler sets X-Robots-Tag and validates U.S. coordinates', async () => {
  let code = 0;
  let headers = {};
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(s) { code = s; return this; },
    json() { return this; },
  };
  await handler({ method: 'GET', query: { lat: '0', lon: '0' } }, res);
  assert.equal(code, 400);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('Dew point HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/dew-point-outdoor-paint-by-zip\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
