'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const core = require('../public/assets/snow-totals-core.js');
const { normalize } = require('../api/michigan-snow-totals.js')._test;
const places = require('../public/assets/michigan-places.json').places;
const storm = require('./fixtures/snow-lsr-2025-11-30-storm.json');
const reports = storm.properties.map(normalize).filter(Boolean);
const now = Date.parse(storm.now);
const html = fs.readFileSync(path.join(root, 'public/michigan-snow-totals/index.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'public/assets/michigan-snow-totals.js'), 'utf8');

test('saved towns parse defensively and stay capped, deduplicated and newest first', () => {
  for (const bad of [null, '', 'not json', '{}', '[1,2]', JSON.stringify([{ town: '' }])]) assert.deepEqual(core.parseTowns(bad), []);
  const parsed = core.parseTowns(JSON.stringify([{ town: 'Gaylord', lastCheckedAt: 'nope' }, { town: 'gaylord' }, { town: ' Marquette ', lastCheckedAt: '2025-11-27T00:00:00Z' }]));
  assert.deepEqual(parsed, [{ town: 'Gaylord', lastCheckedAt: null }, { town: 'Marquette', lastCheckedAt: '2025-11-27T00:00:00Z' }]);
  let list = [];
  for (const t of ['A1', 'B2', 'C3', 'D4', 'E5', 'F6']) list = core.addTown(list, t);
  assert.equal(list.length, core.TOWNS_MAX);
  assert.deepEqual(list.map(x => x.town), ['F6', 'E5', 'D4', 'C3', 'B2']);
  list = core.markChecked(list, 'c3', '2025-11-28T00:00:00Z');
  list = core.addTown(list, 'C3');
  assert.deepEqual(list[0], { town: 'C3', lastCheckedAt: '2025-11-28T00:00:00Z' }, 'moving a town to the front keeps its last check');
  assert.deepEqual(core.removeTown(list, 'c3').map(x => x.town), ['F6', 'E5', 'D4', 'B2']);
});

test('a return visit reports new snow near the saved town from dated observations', () => {
  const ch = core.changeSince('Ironwood', reports, places, '2025-11-27T00:00:00Z', now);
  assert.equal(ch.status, 'new');
  assert.ok(ch.count >= 1 && ch.top.inches > 0);
  const line = core.sinceText(ch);
  assert.match(line, /^New since you last checked .+ ET: snow reported at \d+ places near Ironwood, the largest [\d.]+ in\. at .+\.$/);
  const one = core.sinceText(core.changeSince('Gaylord', reports, places, '2025-11-28T12:00:00Z', now));
  assert.match(one, /^New since you last checked .+ ET: [\d.]+ in\. reported at Gaylord\.$/);
  assert.doesNotMatch(line, /forecast|safe|open|passable/i);
});

test('the line is quiet on a quick reload, honest when nothing is new, and says when the archive is too short', () => {
  assert.equal(core.changeSince('Ironwood', reports, places, new Date(now - 20 * 60e3).toISOString(), now), null);
  const none = core.changeSince('Ironwood', reports, places, new Date(now - 90 * 60e3).toISOString(), now);
  assert.equal(none.status, 'none');
  assert.match(core.sinceText(none), /^No new snow reports near Ironwood since you last checked .+ ET\.$/);
  const old = core.changeSince('Ironwood', reports, places, new Date(now - 8 * 24 * 3600e3).toISOString(), now);
  assert.equal(old.status, 'beyond');
  assert.match(core.sinceText(old), /more than 7 days ago/);
  assert.match(core.sinceText(core.changeSince('Gogebic County', reports, places, '2025-11-27T00:00:00Z', now)), / in Gogebic County, /);
  assert.equal(core.changeSince('', reports, places, '2025-11-27T00:00:00Z', now), null);
  assert.equal(core.changeSince('Ironwood', reports, places, 'garbage', now), null);
});

test('the page keeps My towns on the device and degrades cleanly', () => {
  assert.match(html, /<div id="myTowns" class="my-towns" role="group" aria-label="My towns, saved on this device" hidden><\/div>/);
  assert.match(html, /snow-totals-core\.js\?v=20261130-mytowns1/);
  assert.match(html, /michigan-snow-totals\.js\?v=20261202-season-answer1/);
  assert.match(js, /var TOWNS_KEY = 'ciz:michigan-snow-totals:towns:v1';/);
  assert.match(js, /function readTowns\(\) \{[\s\S]*?try \{ list = C\.parseTowns\(localStorage\.getItem\(TOWNS_KEY\)\); \} catch \(_\) \{ list = \[\]; \}/);
  assert.match(js, /function writeTowns\(list\) \{ try \{/);
  assert.match(js, /id="clearTowns">Clear my towns</);
  assert.match(js, /'Snow Towns Return Line'/);
  assert.match(js, /'Snow Towns Switch'/);
  assert.doesNotMatch(js, /Notification|serviceWorker|PushManager/);
});
