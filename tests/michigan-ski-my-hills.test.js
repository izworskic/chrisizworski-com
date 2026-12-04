'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { RESORTS } = require('../lib/michigan-ski/resorts');
const SnowCore = require('../public/assets/snow-totals-core');
const places = require('../public/assets/michigan-places.json').places;

const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const DEPENDENT = [
  /\bthe (?:table|map|chart|list|tool|forecast|reading|outlook|panel|section|banner) above\b/i,
  /\b(?:above|below) (?:on this page|tell|tells|show|shows)\b/i,
  /\bnear the top of this page\b/i,
  /\bat the top of this page\b/i,
  /\bsee (?:the )?(?:table|list|section) below\b/i,
  /\bas (?:shown|described) above\b/i,
];

test('hub HTML and generator wire My Ski Hills, retention scripts, tracked handoffs, and FAQPage schema', () => {
  const hub = read('public/michigan-ski-hills/index.html');
  const gen = read('scripts/generate-michigan-ski-pages.mjs');

  for (const s of [hub, gen]) {
    assert.ok(s.includes('/assets/ciz-memory.js?v=20261204-myhills1'));
    assert.ok(s.includes('/assets/ciz-delta.js?v=20261204-myhills1'));
    assert.ok(s.includes('id="myHills"'));
    assert.ok(s.includes('role="group"'));
    assert.ok(s.includes('data-track-tool="michigan-snow-totals"'));
    assert.ok(s.includes('data-track-tool="michigan-winter-weekends"'));
    assert.ok(s.includes('data-track-tool="xc-planning"'));
  }

  // Script ordering: ciz-memory and ciz-delta before michigan-ski.js
  assert.ok(hub.indexOf('/assets/ciz-memory.js') < hub.indexOf('/assets/michigan-ski.js'));
  assert.ok(hub.indexOf('/assets/ciz-delta.js') < hub.indexOf('/assets/michigan-ski.js'));

  // Hidden by default on hub before saved hills exist
  assert.match(hub, /<div id="myHills" class="my-hills js-only" role="group" aria-label="My ski hills, saved on this device" hidden><\/div>/);
  assert.ok(hub.indexOf('id="myHills"') < hub.indexOf('id="ski-point-map"'));

  // JSON-LD graph contains Person, WebPage, SoftwareApplication, and FAQPage
  const ldMatch = hub.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'JSON-LD present');
  const ld = JSON.parse(ldMatch[1].replace(/\\u003c/g, '<'));
  const graph = ld['@graph'];
  assert.ok(graph.some(n => n['@type'] === 'Person' && n['@id'] === 'https://chrisizworski.com/#person'));
  assert.ok(graph.some(n => n['@type'] === 'WebPage' && n.dateModified === '2026-12-04'));
  assert.ok(graph.some(n => n['@type'] === 'SoftwareApplication'));
  const faqNode = graph.find(n => n['@type'] === 'FAQPage');
  assert.ok(faqNode, 'FAQPage JSON-LD present');
  assert.equal(faqNode.mainEntity.length, 5);

  for (const item of faqNode.mainEntity) {
    const ans = item.acceptedAnswer.text;
    const words = ans.trim().split(/\s+/).filter(Boolean).length;
    assert.ok(words >= 134 && words <= 167, `FAQ word count ${words} out of [134..167] for ${item.name}`);
    assert.ok(words >= 142 && words <= 160, `FAQ word count ${words} out of [142..160] for ${item.name}`);
    assert.ok(!/[—–]/.test(ans), `No en/em dashes in FAQ answer: ${item.name}`);
    for (const re of DEPENDENT) {
      assert.doesNotMatch(ans, re, `Page-dependent phrase in FAQ: ${item.name}`);
    }
    assert.ok(hub.includes(item.name), `Visible FAQ summary matches JSON-LD: ${item.name}`);
  }
});

test('all 18 resorts resolve to valid Michigan places in SnowCore.findTown and assets pass syntax/guard checks', () => {
  assert.equal(RESORTS.length, 18);
  const mapOverrides = { 'pine-knob': 'Village of Clarkston', 'mt-bohemia': 'Copper Harbor' };
  for (const r of RESORTS) {
    const town = mapOverrides[r.slug] || r.location;
    const res = SnowCore.findTown(town, [], places);
    assert.notEqual(res.kind, 'unknown', `${r.slug} -> ${town} must resolve`);
    assert.notEqual(res.kind, 'choose', `${r.slug} -> ${town} must not be ambiguous`);
  }

  const jsFiles = [
    'public/assets/ciz-memory.js',
    'public/assets/ciz-delta.js',
    'public/assets/michigan-ski.js',
    'public/assets/michigan-ski-decision.js',
    'public/assets/michigan-ski-map.js',
  ];
  for (const f of jsFiles) {
    const src = read(f);
    assert.doesNotThrow(() => new Function(src), f);
  }
  for (const f of jsFiles.filter(p => !p.endsWith('michigan-ski-decision.js'))) {
    const src = read(f);
    assert.doesNotMatch(src, /\b(Notification|serviceWorker|PushManager)\b/, f);
  }

  const config = JSON.parse(read('vercel.json'));
  for (const srcPath of ['/assets/ciz-memory.js', '/assets/ciz-delta.js']) {
    const rule = config.headers.find(h => h.source === srcPath);
    assert.ok(rule, `vercel.json header rule for ${srcPath}`);
    assert.ok(rule.headers.some(h => h.key === 'Cache-Control' && h.value.includes('no-store')), srcPath);
  }

  const skiJs = read('public/assets/michigan-ski.js');
  assert.match(skiJs, /renderMyHills\(item\.id\)/, 'restores focus to selected pill after re-render');
  assert.match(skiJs, /nextPill\.focus\(\{preventScroll:true\}\)/, 'focuses replacement pill without jumping scroll');
  assert.match(skiJs, /hillStore\.recordCheck\(r\.slug,new Date\(\)\.toISOString\(\),base\)/, 'records actual visit timestamp separately from snapshot generatedAt');
});
