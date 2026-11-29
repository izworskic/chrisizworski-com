'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/frozen-michigan/index.html'), 'utf8');
const registry = JSON.parse(fs.readFileSync(path.join(root, 'benchmarks/tool-network-registry.json'), 'utf8'));
const section = html.slice(html.indexOf('Where they sit across the state'), html.indexOf('<h2', html.indexOf('Where they sit across the state') + 40));
const cards = section.match(/<article class="wf-story"[\s\S]*?<\/article>/g) || [];
const GENERIC = new Set(['/michigan-ice-caves/', '/upper-peninsula-waterfalls/', '/great-lakes-lighthouses/']);
const decode = s => s.replace(/&amp;/g, '&');

function toolFor(href) {
  const p = href.split('?')[0];
  return registry.tools
    .map(t => ({ id: t.id, c: t.canonical.replace('https://chrisizworski.com', '') }))
    .filter(t => p.startsWith(t.c))
    .sort((a, b) => b.c.length - a.c.length)[0];
}

test('every place card leads with an owned, place-specific next step', () => {
  assert.equal(cards.length, 11);
  for (const card of cards) {
    const name = card.match(/<h3>(.*?)<\/h3>/)[1];
    const links = card.match(/<div class="wf-links">([\s\S]*?)<\/div>/)[1];
    const first = links.match(/<a class="(wf-tool)" href="([^"]+)">([^<]+)<\/a>/);
    assert.ok(first && links.indexOf(first[0]) === 0, name + ': the owned tool link comes first');
    const href = decode(first[2]);
    assert.ok(!GENERIC.has(href), name + ': links a specific page, not a hub list');
    assert.ok(!/↗/.test(first[3]), name + ': owned links do not wear the external arrow');
    const file = path.join(root, 'public', href.split('?')[0], 'index.html');
    assert.ok(fs.existsSync(file), name + ': ' + href + ' exists');
  }
});

test('each handoff is backed by the tool network registry', () => {
  const from = registry.relationships.filter(r => r.from === 'frozen-michigan').map(r => r.to);
  for (const m of section.matchAll(/<a class="wf-tool[^"]*" href="([^"]+)"/g)) {
    const t = toolFor(decode(m[1]));
    assert.ok(t, m[1] + ' maps to a registry tool');
    assert.ok(from.includes(t.id), 'registry has frozen-michigan -> ' + t.id);
  }
});

test('context carried in the URL is something the receiving tool reads', () => {
  const lights = fs.readFileSync(path.join(root, 'lib/frozen-lighthouse.mjs'), 'utf8');
  const desk = fs.readFileSync(path.join(root, 'public/assets/frozen-lighthouse-desk.js'), 'utf8');
  assert.match(desk, /params\.get\('light'\)/);
  for (const id of ['grand-haven', 'st-joseph-outer']) {
    assert.ok(section.includes('/frozen-lighthouses-michigan/?light=' + id), id + ' handoff present');
    assert.ok(lights.includes("site('" + id + "'"), id + ' is a real lighthouse id');
  }
  const snow = fs.readFileSync(path.join(root, 'public/assets/snow-totals-core.js'), 'utf8');
  assert.match(snow, /p\.get\('region'\)/);
  assert.ok(fs.readFileSync(path.join(root, 'data/michigan-snow-climatology.json'), 'utf8').includes('"northeast-lower"'));
  assert.ok(section.includes('/michigan-snow-totals/?region=northeast-lower'));
});
