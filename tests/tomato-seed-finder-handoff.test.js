'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the planting answer has one relevant Seed Finder handoff', () => {
  const html = read('public/when-to-plant-tomatoes-michigan/index.html');
  const canonical = new URL('/when-to-plant-tomatoes-michigan/', 'https://chrisizworski.com');
  const link = [...html.matchAll(/<a href="([^"]+)" data-track-tool="seed-finder" data-placement="([^"]+)">/g)];
  assert.equal(link.length, 1);
  assert.ok(html.indexOf("<h2>Variety Timing in Michigan</h2>") < link[0].index);
  const url = new URL(link[0][1], canonical);
  assert.equal(url.href, 'https://chrisizworski.com/seed-finder/?q=tomato');
  assert.equal(link[0][2], 'tomato-timing-varieties');
  assert.ok(html.includes('rel="canonical" href="' + canonical.href + '"'));
  assert.equal((html.match(/src="\/assets\/tool-engagement\.js"/g) || []).length, 1);
  const edges = JSON.parse(read('benchmarks/tool-network-registry.json')).relationships;
  assert.equal(edges.filter(edge => edge.from === 'tomato-planting' && edge.to === 'seed-finder' &&
    edge.type === 'decision-next' && edge.strength === 'optional').length, 1);

  const calls = [];
  let click;
  const document = { body: { dataset: { analyticsPage: 'tomato-planting' } }, addEventListener: (_, fn) => { click = fn; } };
  const window = { gtag: (...args) => calls.push(args), va: () => {} };
  vm.runInNewContext(read('public/assets/tool-engagement.js'), { window, document, URL });
  click({ target: { closest: () => ({ dataset: { trackTool: 'seed-finder', placement: link[0][2] }, href: url.href }) } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], 'tool_open');
  assert.equal(calls[0][2].tool_id, 'seed-finder');
  assert.equal(calls[0][2].placement, 'tomato-timing-varieties');
  assert.doesNotMatch(JSON.stringify(calls), /\?q=|city=|station=/);
});
