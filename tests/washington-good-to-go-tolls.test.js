'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const wa = require(path.join(root, 'lib/wa-good-to-go.cjs'));
const html = fs.readFileSync(path.join(root, 'public/washington-good-to-go-tolls/index.html'), 'utf8');

test('Washington Good To Go calculator handles Pay By Mail +$2 and Tacoma Narrows EB-only round trip', () => {
  const pass = wa.calculateWaToll({ corridorId: 'sr520-peak', paymentMethod: 'pass' });
  const mail = wa.calculateWaToll({ corridorId: 'sr520-peak', paymentMethod: 'mail' });
  // WSDOT SR 520 weekday peak with a pass; Pay By Mail adds $2.00
  assert.equal(pass.totalUsd, 4.9);
  assert.equal(mail.totalUsd, 6.9);
  assert.equal(wa.calculateWaToll({ corridorId: 'sr99-peak', paymentMethod: 'plate' }).totalUsd, 3.05);
  assert.equal(wa.calculateWaToll({ corridorId: 'sr99-tunnel' }).corridorId, 'sr99-peak');

  const tacRt = wa.calculateWaToll({ corridorId: 'tacoma-narrows', paymentMethod: 'pass', roundTrip: true });
  assert.equal(tacRt.totalUsd, 4.5);
});

test('Washington HTML satisfies canonical, Person JSON-LD, Auto ads, GA4, and FAQ parity', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/washington-good-to-go-tolls\/">/);
  assert.match(html, /G-Y5D2V2W7HN/);
  assert.equal((html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
  assert.match(html, /data-crossing-bookmarks data-crossing-id="washington-good-to-go-tolls" data-no-ads/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph = schema['@graph'];
  assert.equal(graph.find((n) => n['@type'] === 'Person')['@id'], 'https://chrisizworski.com/#person');
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length, 5);
  for (const q of faq.mainEntity) assert.ok(html.includes(`<summary>${q.name}</summary>`));
});
