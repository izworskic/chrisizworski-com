'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const fp = require(path.join(root, 'lib/frozen-pipe-risk.cjs'));
const handler = require(path.join(root, 'api/frozen-pipe-risk.js'));
const html = fs.readFileSync(path.join(root, 'public/frozen-pipe-risk-by-zip/index.html'), 'utf8');

test('Frozen pipe engine summarizes sub-28F streaks, sample snap, and checklist', () => {
  const sample = Array.from({ length: 12 }, (_, i) => ({
    tempF: i < 6 ? 19 : 34,
    windChillF: i < 6 ? 8 : 28,
  }));
  const sum = fp.summarizeFreezeWindow(sample);
  assert.equal(sum.minTempF, 19);
  assert.equal(sum.hoursAtOrBelow28, 6);
  assert.equal(sum.maxConsecutiveBelow28, 6);
  const verdict = fp.classifyPipeRisk(sum, { exposure: 'exterior-wall', thermostatF: 66 });
  assert.equal(verdict.level, 'SEVERE_FREEZE');
  const items = fp.buildActionChecklist(sum, verdict, { exposure: 'crawlspace', thermostatF: 56 });
  assert.ok(items.some((x) => /crawlspace/i.test(x.text)));
  assert.ok(items.some((x) => /thermostat/i.test(x.text)));
  assert.ok(Array.isArray(fp.SAMPLE_COLD_SNAP_HOURS) && fp.SAMPLE_COLD_SNAP_HOURS.length >= 10);
});

test('Frozen pipe API handler sets X-Robots-Tag and validates coordinates', async () => {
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

  await handler({ method: 'GET', query: { lat: '10', lon: '10' } }, res);
  assert.equal(code, 400);
});

test('Frozen pipe HTML satisfies Experience OS 2.1 UI, Visual Discovery, and SEO/Ads contracts', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/frozen-pipe-risk-by-zip\/">/);
  assert.match(html, /frozen-pipe-risk-social\.jpg/);
  assert.ok(fs.existsSync(path.join(root, 'public/assets/visual-discovery/frozen-pipe-risk-social.jpg')));
  assert.match(html, /id="fpTimelineSvg"/);
  assert.match(html, /data-exp-btn="crawlspace"/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
