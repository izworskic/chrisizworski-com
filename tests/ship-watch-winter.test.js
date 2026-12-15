'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync('public/assets/ship-watch-winter.js', 'utf8');
// Pages without their own season band get the shared block; pages that already render the
// official season (Seaway generator, Thousand Islands generator, Detroit layout script) carry
// the layup link inside that band instead, so the season is never stated twice.
const PAGES = { soo: ['marquette-ore-dock', 'mackinac-bridge-ship-watch', 'rogers-city-freighter-watch', 'st-clair-river-ships'] };
const BAND_PAGES = ['st-lawrence-seaway', 'eisenhower-lock', 'thousand-islands-ships', 'detroit-river-freighters'];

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

test('pages with their own season band link the layup atlas from that band', () => {
  for (const page of BAND_PAGES) {
    const html = fs.readFileSync(`public/${page}/index.html`, 'utf8');
    assert.match(html, new RegExp(`href="/great-lakes-freighter-winter-layup/" data-track-tool="freighter-winter-layup" data-placement="${page}-winter-handoff"`), page);
    assert.doesNotMatch(html, /data-ship-winter=/, page + ' must not repeat the season');
  }
});

test('Soo-bound status follows the federal Jan 15 to Mar 25 closure without promising the date', () => {
  assert.equal(run('soo', '2026-07-01T16:00:00Z').state, 'open');
  assert.equal(run('soo', '2026-12-20T16:00:00Z').state, 'final');
  assert.match(run('soo', '2027-01-15T16:00:00Z').text, /unless the Corps extends/);
  assert.match(run('soo', '2027-01-20T16:00:00Z').text, /sometimes extends it/);
  assert.match(run('soo', '2027-02-15T16:00:00Z').text, /Winter layup now/);
  assert.match(run('soo', '2027-02-15T16:00:00Z').text, /scheduled for March 25/);
  assert.equal(run('soo', '2027-03-14T16:00:00Z').state, 'winter');
  assert.equal(run('soo', '2027-03-20T16:00:00Z').state, 'reopening');
  assert.match(run('soo', '2027-03-20T16:00:00Z').text, /a few days early/);
  assert.equal(run('soo', '2027-03-25T16:00:00Z').state, 'open');
  // Every state, every year, never states an unhedged reopening day.
  for (let m = 0; m < 12; m++) for (let d = 1; d <= 28; d += 3) {
    const t = run('soo', new Date(Date.UTC(2027, m, d, 16)).toISOString()).text;
    assert.doesNotMatch(t, /until the (Soo )?locks reopen March 25|reopen on March 25/i, t);
  }
  // Evaluated in Michigan time: 03:00 UTC on Jan 16 is still Jan 15 in Detroit.
  assert.equal(run('soo', '2027-01-16T03:00:00Z').state, 'final');
});
