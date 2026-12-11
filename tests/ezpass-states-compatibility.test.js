'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ez = require(path.join(root, 'lib/ezpass-compatibility.cjs'));
const html = fs.readFileSync(path.join(root, 'public/ezpass-states-compatibility/index.html'), 'utf8');

test('E-ZPass compatibility matrix covers 20 E-ZPass states, SunPass PRO vs Mini, and MI Mackinac caveat', () => {
  assert.equal(ez.EZPASS_20.length, 20);

  const ezFl = ez.checkCompatibility({ transponderId: 'ezpass', stateCode: 'FL' });
  assert.equal(ezFl.status, 'ACCEPTED');
  assert.equal(ezFl.relatedToolHref, '/florida-sunpass-tolls/');

  const ezMi = ez.checkCompatibility({ transponderId: 'ezpass', stateCode: 'MI' });
  assert.equal(ezMi.status, 'PARTIAL');
  assert.match(ezMi.detail, /Mackinac Bridge does NOT accept E-ZPass/);

  const proTx = ez.checkCompatibility({ transponderId: 'sunpass-pro', stateCode: 'TX' });
  assert.equal(proTx.status, 'ACCEPTED');

  const miniNy = ez.checkCompatibility({ transponderId: 'sunpass-mini', stateCode: 'NY' });
  assert.equal(miniNy.status, 'NOT_ACCEPTED');

  const fastrakTx = ez.checkCompatibility({ transponderId: 'fastrak', stateCode: 'TX' });
  assert.equal(fastrakTx.status, 'NOT_ACCEPTED');
});

test('E-ZPass compatibility HTML page satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/ezpass-states-compatibility\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<summary>${q.name}</summary>`));
  }
});
