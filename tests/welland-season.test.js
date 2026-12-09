'use strict';
// Welland Canal winter closing and reopening band (evergreen, official dates win).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { seasonState } = require('../public/assets/seaway-season.js');

const html = fs.readFileSync('public/welland-canal/index.html', 'utf8');
const block = html.match(/<script type="application\/json" id="seawaySeasonData">([\s\S]*?)<\/script>/);
const welland = JSON.parse(block[1]);
const mlo = JSON.parse(fs.readFileSync('data/seaway/season.json', 'utf8'));
const at = (iso, d = welland) => seasonState(d, new Date(iso));
const NOTICE_9 = /^https:\/\/greatlakes-seaway\.com\/wp-content\/uploads\/2026\/10\/notice20261022_en\.pdf$/;

test('Welland season data carries the official 2026 closing and 2027 target from Seaway Notice #9', () => {
  assert.equal(welland.section, 'Welland Canal');
  const s = welland.seasons['2026'];
  assert.equal(s.regularEntryEnds, '2026-12-26T23:59:00-05:00');
  assert.equal(s.allClearBy, '2027-01-10T12:00:00-05:00');
  assert.equal(s.opening, '2026-03-22T08:00:00-04:00');
  assert.equal(welland.seasons['2027'].opening, '2027-03-22T08:00:00-04:00');
  assert.match(s.source.url, NOTICE_9);
  assert.match(welland.seasons['2027'].source.url, NOTICE_9);
  assert.deepEqual(
    [welland.typical.openingMonthDay, welland.typical.regularEntryEndsMonthDay, welland.typical.allClearMonthDay],
    ['03-22', '12-26', '01-10'],
  );
});

test('Welland seasons stay in step with the Montreal–Lake Ontario season file (same notices)', () => {
  assert.deepEqual(Object.keys(welland.seasons).sort(), Object.keys(mlo.seasons).sort());
  for (const [year, s] of Object.entries(mlo.seasons)) {
    const w = welland.seasons[year];
    for (const key of ['opening', 'regularEntryEnds', 'allClearBy']) {
      assert.equal(Boolean(w[key]), Boolean(s[key]), `${year}.${key} present in one file only`);
    }
    assert.equal(w.source.url, s.source.url, `${year} source differs`);
  }
});

test('Welland band counts down to December 26 and names the canal, not the St. Lambert harbour note', () => {
  const r = at('2026-12-09T09:00:00-05:00');
  assert.equal(r.state, 'final-weeks');
  assert.equal(r.daysLeft, 18);
  assert.equal(r.headline, '18 days left of regular Welland Canal transits this season.');
  assert.match(r.detail, /11:59 p\.m\. on December 26/);
  assert.match(r.detail, /noon on January 10, 2027/);
  assert.match(r.source.url, NOTICE_9);
  assert.equal(at('2026-12-26T12:00:00-05:00').state, 'last-day');
  assert.match(at('2026-12-26T12:00:00-05:00').detail, /^Ships can start a regular transit until 11:59 p\.m\. tonight\./);
  assert.doesNotMatch(at('2026-12-26T12:00:00-05:00').detail, /undefined/);
});

test('Welland closing boundaries use Eastern time and the target reopening is labelled', () => {
  assert.equal(at('2026-12-26T23:58:00-05:00').state, 'last-day');
  assert.equal(at('2026-12-27T00:01:00-05:00').state, 'clearing');
  assert.equal(at('2026-12-27T00:01:00-05:00').headline, 'Final ships are clearing the Welland Canal.');
  assert.equal(at('2027-01-10T11:59:00-05:00').state, 'clearing');
  const closed = at('2027-01-10T12:01:00-05:00');
  assert.equal(closed.state, 'closed');
  assert.equal(closed.headline, 'The Welland Canal locks are closed for winter.');
  assert.match(closed.detail, /^Target reopening: March 22, 2027 \(71 days away\)/);
  assert.match(closed.detail, /not passing through the locks\.$/);
  assert.doesNotMatch(closed.detail, /St\. Lambert/);
  assert.equal(at('2027-03-22T09:00:00-04:00').state, 'opening-week');
});

test('Without a loaded season the Welland band falls back to typical dates and says so', () => {
  const r = at('2028-12-01T09:00:00-05:00');
  assert.equal(r.official, false);
  assert.match(r.headline, /^About \d+ days left of regular Welland Canal transits/);
  assert.match(r.detail, /around December 26/);
  assert.match(r.detail, /typical dates from recent seasons/);
  assert.equal(r.source.url, welland.noticesIndex);
  const winter = at('2029-02-01T09:00:00-05:00');
  assert.equal(winter.state, 'closed');
  assert.match(winter.detail, /usually open around March 22/);
});

test('Welland page wires the season band, FAQ answer and engine without new requests', () => {
  assert.match(html, /<aside class="welland-season-panel" id="wellandSeason" data-seaway-season/);
  assert.match(html, /<div class="welland-season-strip" data-seaway-season>[\s\S]*?data-season-badge[\s\S]*?href="#wellandSeason"/);
  assert.ok(html.indexOf('class="welland-season-strip"') < html.indexOf('<main id="main">'));
  for (const attr of ['data-season-icon', 'data-season-progress', 'data-season-badge', 'data-season-kicker', 'data-season-headline', 'data-season-detail', 'data-season-source', 'data-season-source-label']) {
    assert.ok(html.includes(attr), attr);
  }
  // Static fallback (no JS, crawlers) states the dated official facts.
  assert.match(html, /noon on January 10, 2027\. It targets March 22, 2027 for reopening\./);
  assert.match(html, /<summary>When does the Welland Canal close for winter and reopen\?<\/summary>/);
  assert.match(html, /<script defer src="\/assets\/seaway-season\.js\?v=[^"]+"><\/script>/);
  assert.ok(html.indexOf('id="seawaySeasonData"') < html.indexOf('/assets/seaway-season.js'));
  assert.ok(html.indexOf('id="wellandSeason"') > html.indexOf('id="welland-ship-schedule-title"'));
});

test('Soo-style strip badge, icon and progress follow the season state', () => {
  const open = at('2026-12-09T09:00:00-05:00');
  assert.equal(open.badge, 'OPEN · 18 days of regular transits left');
  assert.ok(open.progress > 90 && open.progress < 100, String(open.progress));
  assert.equal(at('2026-03-22T09:00:00-04:00').progress, 0);
  assert.equal(at('2026-12-26T12:00:00-05:00').badge, 'OPEN · last day of regular transits');
  const clearing = at('2026-12-28T09:00:00-05:00');
  assert.equal(clearing.badge, 'CLEARING · all ships out by noon on January 10, 2027');
  assert.equal(clearing.progress, 100);
  const closed = at('2027-02-01T09:00:00-05:00');
  assert.equal(closed.badge, 'CLOSED · reopens in 49 days');
  assert.equal(closed.progress, 0);
  assert.match(at('2029-02-01T09:00:00-05:00').badge, /^CLOSED · reopens in about \d+ days$/);
  assert.match(at('2028-12-01T09:00:00-05:00').badge, /^OPEN · about \d+ days of regular transits left$/);
});

test('mount fills the strip and panel parts on the shipped markup', () => {
  const { mount } = require('../public/assets/seaway-season.js');
  const fake = () => ({ textContent: '', style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
  const host = (selectors) => {
    const kids = Object.fromEntries(selectors.map((a) => [a, fake()]));
    return { kids, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, querySelector: (sel) => kids[sel.slice(1, -1)] || null };
  };
  const strip = host(['data-season-badge']);
  const panel = host(['data-season-icon', 'data-season-kicker', 'data-season-headline', 'data-season-detail', 'data-season-progress', 'data-season-source', 'data-season-source-label']);
  const doc = { getElementById: (id) => (id === 'seawaySeasonData' ? { textContent: block[1] } : null), querySelectorAll: () => [strip, panel] };
  mount(doc, new Date('2027-02-01T09:00:00-05:00'));
  assert.equal(strip.attrs['data-season-state'], 'closed');
  assert.equal(strip.kids['data-season-badge'].textContent, 'CLOSED · reopens in 49 days');
  assert.equal(panel.kids['data-season-icon'].textContent, '\u2744\ufe0f');
  assert.equal(panel.kids['data-season-progress'].style.width, '0%');
  mount(doc, new Date('2026-12-09T09:00:00-05:00'));
  assert.equal(panel.kids['data-season-icon'].textContent, '\ud83d\udea2');
  assert.match(panel.kids['data-season-progress'].style.width, /^9\d%$/);
  assert.match(panel.kids['data-season-source'].href, NOTICE_9);
});
