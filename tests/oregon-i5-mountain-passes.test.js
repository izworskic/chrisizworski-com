'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const or = require(path.join(root, 'lib/oregon-passes.cjs'));
const handler = require(path.join(root, 'api/oregon-passes-status.js'));
const html = fs.readFileSync(path.join(root, 'public/oregon-i5-mountain-passes/index.html'), 'utf8');

test('ODOT evaluator rejects unchained towing and classifies weather cleanly', () => {
  const towFail = or.evaluateOdotCompliance({ odotSign: 'chains-required', driveType: 'awd', tireType: '3pmsf-snow', carryingChains: false, gvwOver10kOrTowing: true });
  assert.equal(towFail.compliant, false);
  const okCarry = or.evaluateOdotCompliance({ odotSign: 'carry-chains', tireType: '3pmsf-snow' });
  assert.equal(okCarry.compliant, true);
  assert.equal(or.classifyOregonWeather({ stations: [], alerts: [], forecasts: [] }).signal, 'UNAVAILABLE');
});

test('Oregon passes API sets X-Robots-Tag and rejects POST', async () => {
  let code = 0;
  let headers = {};
  const res = {
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(s) { code = s; return this; },
    json() { return this; },
  };
  await handler({ method: 'POST', query: {} }, res);
  assert.equal(code, 405);
  assert.equal(headers['x-robots-tag'], 'noindex, nofollow');
});

test('Oregon passes HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/oregon-i5-mountain-passes\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="oregon-i5-mountain-passes" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
