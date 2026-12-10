'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync('public/assets/ship-watch-winter.js', 'utf8');
const PAGES = {
  soo: ['marquette-ore-dock', 'mackinac-bridge-ship-watch', 'rogers-city-freighter-watch', 'detroit-river-freighters', 'st-clair-river-ships'],
  seaway: ['st-lawrence-seaway', 'thousand-islands-ships']
};

function run(kind, iso) {
  const line = { textContent: '' };
  const block = { attrs: { 'data-ship-winter': kind }, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, querySelector() { return line; } };
  const RealDate = Date;
  class FixedDate extends RealDate { constructor(...a) { super(...(a.length ? a : [iso])); } }
  vm.runInNewContext(src, { Date: FixedDate, Intl, Number, document: { querySelectorAll: () => [block] } });
  return { state: block.attrs['data-season-state'], text: line.textContent };
}

test('every upper-lakes and Seaway watch carries the static handoff and the shared script', () => {
  for (const [kind, pages] of Object.entries(PAGES)) {
    for (const page of pages) {
      const html = fs.readFileSync(`public/${page}/index.html`, 'utf8');
      assert.match(html, new RegExp(`data-ship-winter="${kind}"`), page);
      assert.match(html, /href="\/great-lakes-freighter-winter-layup\/"[^>]*data-placement="[a-z-]+-winter-handoff"/, page);
      assert.match(html, /<script src="\/assets\/ship-watch-winter\.js" defer><\/script>/, page);
    }
  }
});

test('Soo-bound status follows the federal Jan 15 to Mar 25 closure without promising the date', () => {
  assert.equal(run('soo', '2026-07-01T16:00:00Z').state, 'open');
  assert.equal(run('soo', '2026-12-20T16:00:00Z').state, 'final');
  assert.match(run('soo', '2027-01-15T16:00:00Z').text, /unless the Corps extends/);
  assert.match(run('soo', '2027-01-20T16:00:00Z').text, /sometimes extends it/);
  assert.match(run('soo', '2027-02-15T16:00:00Z').text, /Winter layup now/);
  assert.equal(run('soo', '2027-03-25T16:00:00Z').state, 'open');
  // Evaluated in Michigan time: 03:00 UTC on Jan 16 is still Jan 15 in Detroit.
  assert.equal(run('soo', '2027-01-16T03:00:00Z').state, 'final');
});

test('Seaway status never states an exact closing or opening day', () => {
  for (const iso of ['2026-06-01T16:00:00Z', '2026-12-10T16:00:00Z', '2027-01-05T16:00:00Z', '2027-02-10T16:00:00Z', '2027-03-28T16:00:00Z']) {
    const r = run('seaway', iso);
    assert.ok(r.text.length > 20, iso);
    assert.doesNotMatch(r.text, /(December|March|January) \d/, iso);
  }
  assert.equal(run('seaway', '2027-02-10T16:00:00Z').state, 'winter');
});
