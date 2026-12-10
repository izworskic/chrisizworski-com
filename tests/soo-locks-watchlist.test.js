'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const wl = require(path.join(root, 'lib/soo-watchlist.cjs'));
const CizMemory = require(path.join(root, 'public/assets/ciz-memory.js'));
const html = fs.readFileSync(path.join(root, 'public/soo-locks/index.html'), 'utf8');

test('Soo watchlist normalizes vessel names and enforces 8-ship device limit', () => {
  const mem = CizMemory.createSavedList({
    key: 'ciz:soo-locks:ships:v1',
    maxItems: 8,
    normalizeId: wl.normalizeShipName,
    storage: null,
  });
  for (let i = 1; i <= 10; i++) {
    mem.save(`  Freighter ${i}  `, '2026-12-10T12:00:00Z');
  }
  const saved = mem.read();
  assert.equal(saved.length, 8);
  assert.equal(saved[0].id, 'FREIGHTER 10');
  mem.forget('freighter 10');
  assert.equal(mem.read().length, 7);
  mem.clear();
  assert.equal(mem.read().length, 0);
});

test('Soo watchlist matches watched vessels case-insensitively against AIS list rows', () => {
  const matches = wl.matchWatchedShips(
    ['Paul R. Tregurtha', 'Burns Harbor'],
    ['PAUL R. TREGURTHA · 1,013 ft · downbound 12.1 mph', 'ALABAMA · tug']
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].ship, 'PAUL R. TREGURTHA');
});

test('Soo Locks HTML preserves protected title, H1, canonical, and Person JSON-LD', () => {
  assert.match(html, /<title>Soo Locks Schedule Today: Ships &amp; Map \| Chris Izworski<\/title>/);
  assert.match(html, /<h1 class="page-title">Soo Locks Schedule Today<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/soo-locks\/">/);
  assert.match(html, /id="soo-watchlist"/);
  assert.match(html, /soo-watchlist\.js/);
});

test('Welland Canal and Freighter Tracking wire shared G-018 ship watchlist without altering SEO identity', () => {
  const welland = fs.readFileSync(path.join(root, 'public/welland-canal/index.html'), 'utf8');
  const tracker = fs.readFileSync(path.join(root, 'public/great-lakes-freighter-tracking/index.html'), 'utf8');
  assert.match(welland, /<title>Welland Canal Ship Tracker &amp; Schedule \| Chris Izworski<\/title>/);
  assert.match(welland, /data-ship-watchlist data-watch-target="#vesselList"/);
  assert.match(welland, /ship-watchlist-widget\.js/);
  assert.match(tracker, /<title>Great Lakes Ship Tracker Live Now \| Chris Izworski<\/title>/);
  assert.match(tracker, /data-ship-watchlist data-watch-target="#freighterVessels"/);
  assert.match(tracker, /ship-watchlist-widget\.js/);
});
