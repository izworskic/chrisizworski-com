'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const handoff = require('../public/assets/town-handoff.js');

const root = path.resolve(__dirname, '..');

test('parsePlace normalizes U.S. towns, strips parenthetical notes, flags Michigan, and rejects Your location', () => {
  const mi = handoff.parsePlace('Bay City, MI (from your time zone)');
  assert.deepEqual(mi, { label: 'Bay City, MI', query: 'Bay City, MI', isUS: true, isMI: true, townOnly: 'Bay City' });

  const ny = handoff.parsePlace('Buffalo, NY');
  assert.deepEqual(ny, { label: 'Buffalo, NY', query: 'Buffalo, NY', isUS: true, isMI: false, townOnly: 'Buffalo' });

  const intl = handoff.parsePlace('London (an example; pick your place below)');
  assert.equal(intl.isUS, false);
  assert.equal(intl.isMI, false);

  assert.equal(handoff.parsePlace('Your location'), null);
  assert.equal(handoff.parsePlace(''), null);
});

test('buildHref carries ?q= across U.S. tools, ?town= only for Michigan, and hides U.S. NWS links for international cities', () => {
  const mi = handoff.parsePlace('Marquette, MI');
  assert.equal(handoff.buildHref('black-ice-tonight', mi), '/black-ice-tonight/?q=Marquette%2C%20MI');
  assert.equal(handoff.buildHref('snow-day-calculator', mi), '/snow-day-calculator/?q=Marquette%2C%20MI');
  assert.equal(handoff.buildHref('michigan-snow-totals', mi), '/michigan-snow-totals/?town=Marquette');

  const ny = handoff.parsePlace('Buffalo, NY');
  assert.equal(handoff.buildHref('michigan-snow-totals', ny), null);
  assert.equal(handoff.buildHref('snow-storm-timeline', ny), '/snow-storm-timeline/?q=Buffalo%2C%20NY');

  const london = handoff.parsePlace('London');
  assert.equal(handoff.buildHref('black-ice-tonight', london), null);
  assert.equal(handoff.buildHref('snow-storm-timeline', london), null);
});

test('all five national town tools include town-handoff.js and send no place text to analytics', () => {
  const src = fs.readFileSync(path.join(root, 'public/assets/town-handoff.js'), 'utf8');
  assert.match(src, /gtag\('event', 'tool_open'/);
  assert.doesNotMatch(src, /place\.label[\s\S]{0,80}gtag|gtag[\s\S]{0,120}place\.(label|query)/);

  for (const slug of Object.keys(handoff.PAGES)) {
    const html = fs.readFileSync(path.join(root, 'public', slug, 'index.html'), 'utf8');
    assert.match(html, /\/assets\/town-handoff\.js\?v=20261214/, `${slug} missing town-handoff.js`);
    const cfg = handoff.PAGES[slug];
    assert.ok(html.includes(`id="${cfg.placeId}"`), `${slug} missing #${cfg.placeId}`);
    assert.ok(html.includes(`id="${cfg.metaId}"`), `${slug} missing #${cfg.metaId}`);
  }
});
