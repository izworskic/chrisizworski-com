'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const code = read('public/assets/seed-finder.js');

function harness(referrer, sender) {
  const seen = new Set();
  const calls = [];
  const state = { accept: true };
  const button = { getAttribute: attr => attr.endsWith('crop') ? 'tomato' : 'Example personal query' };
  const listing = { href: 'https://retailer.example/private-listing' };
  const outside = {};
  const module = { handlers: {} };
  const app = { contains: node => node === listing, addEventListener: () => {} };
  const window = {
    gtag: sender === undefined ? (...args) => calls.push(args) : sender,
    addEventListener: (type, handler) => { module[type] = handler; }
  };
  const location = { origin: 'https://chrisizworski.com', search: '?q=Example+personal+query' };
  const document = { referrer };
  const results = { addEventListener: (type, handler) => { module.handlers[type] = handler; } };
  const shoppingPanel = { querySelector: () => ({ focus: () => {} }) };
  const shopping = { has: (_, name) => seen.has(name), add: (_, name) => { if (!state.accept) return false; seen.add(name); return true; } };
  const emitter = code.match(/  var journeySource = 'other';[\s\S]+?(?=  function esc\(s\))/)[0];
  const saveListener = code.match(/  if \(shopping\) results.addEventListener\('click',[\s\S]+?\n  \}\);/)[0];
  const retailerListener = code.match(/  window.addEventListener\('click', function \(e\) \{[\s\S]+?\n  \}\);/)[0];
  vm.runInNewContext(emitter + saveListener + retailerListener, { window, document, location, results, shoppingPanel, shopping, app, URL });
  return { calls, state,
    save: () => module.handlers.click({ target: { closest: selector => selector === '[data-save-crop][data-save-name]' ? button : null } }),
    click: (event = {}, outsideFinder = false) => module.click({ isTrusted: true, button: 0, defaultPrevented: false,
      target: { closest: selector => selector === 'a[data-seed-retailer]' ? (outsideFinder ? outside : listing) : null }, ...event }) };
}

test('accepted new saves are counted once; refused and existing saves are not counted', () => {
  const h = harness('https://chrisizworski.com/michigan-frost-dates/?station=PRIVATE&date=2026-05-14');
  h.state.accept = false;
  h.save();
  assert.equal(h.calls.length, 0);
  h.state.accept = true;
  h.save();
  h.save();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][1], 'seed_finder_variety_saved');
  assert.equal(h.calls[0][2].journey_source, 'frost-dates');
  assert.equal(h.calls[0][2].page_referrer, 'https://chrisizworski.com/michigan-frost-dates/');
  assert.equal(h.calls[0][2].page_location, 'https://chrisizworski.com/seed-finder/');
  assert.doesNotMatch(JSON.stringify(h.calls), /PRIVATE|personal|2026-05-14|\?q=/);
});

test('only native listing activations from Seed Finder count, without retailer metadata', () => {
  const h = harness('https://outside.example/path/secret');
  h.click({ defaultPrevented: true });
  h.click({ isTrusted: false });
  h.click({ button: 1 });
  h.click({}, true);
  assert.equal(h.calls.length, 0);
  h.click();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][1], 'seed_finder_retailer_open');
  assert.equal(h.calls[0][2].journey_source, 'other');
  assert.equal(h.calls[0][2].page_referrer, '');
  assert.doesNotMatch(JSON.stringify(h.calls), /retailer\.example|secret|private-listing/);
  assert.match(code, /rel="noopener" target="_blank" data-seed-retailer/);
  const shopping = read('public/assets/seed-shopping.js');
  assert.equal((shopping.match(/setAttribute\('data-seed-retailer',''\)/g) || []).length, 3);
  assert.match(shopping, /node\('a','View packet',li\);link.href=p.href;link.setAttribute\('data-seed-retailer',''\)/);
  assert.doesNotMatch(shopping, /shipping policy',detail\);src.href=[^;]+;src.setAttribute\('data-seed-retailer'/);
});

test('missing or broken analytics never prevents saving or a native retailer link', () => {
  for (const sender of [null, () => { throw new Error('analytics blocked'); }]) {
    const h = harness('', sender);
    assert.doesNotThrow(h.save);
    assert.doesNotThrow(h.click);
  }
});
