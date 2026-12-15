'use strict';
// Every surface outside /mackinac-bridge-live/ that shows the bridge status follows the same
// /api/mackinac verification contract (#2184): only a verified Bridge Authority check inside its
// 6-minute window is shown as the current status. A reference-only report from an unconfirmed answer,
// an expired check, or nearby wind never stands in for it. Fixtures only, never real conditions.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NOW = Date.parse('2026-12-07T22:40:00Z');
const MIN = 60_000;
const report = { available: true, level: 'escort', title: 'Wind Escort', message: 'Escorts required for high-profile vehicles.', updated_text: 'Monday, Dec 07 - 5:40 PM', traffic_notes: [] };
const wind = { station_name: 'Mackinaw City', wind_mph: 41.2, gust_mph: 52, stale: false, observed_at: new Date(NOW - 5 * MIN).toISOString() };
const response = official => ({ fetched_at: new Date(NOW).toISOString(), official, current_wind: wind, thresholds: [] });
const CASES = {
  verified: response({ ...report, retrieval: 'authority-scheduled', verification: { state: 'verified', source: 'scheduled', checked_at: new Date(NOW - MIN).toISOString(), fresh_until: new Date(NOW + 5 * MIN).toISOString() } }),
  reference: response({ ...report, title: 'All Clear', level: 'open', retrieval: 'authority-last-good', read_at: new Date(NOW - 12 * MIN).toISOString(), verification: { state: 'unconfirmed', reason: 'latest-check-failed', last_attempt_at: new Date(NOW - MIN).toISOString(), last_attempt_ok: false } }),
  expired: response({ ...report, retrieval: 'authority-scheduled', verification: { state: 'verified', source: 'scheduled', checked_at: new Date(NOW - 7 * MIN).toISOString(), fresh_until: new Date(NOW - MIN).toISOString() } }),
  noContract: response({ ...report }),
  unavailable: response({ available: false, level: 'unknown', title: 'Official bridge status unavailable', verification: { state: 'unconfirmed', reason: 'store-unavailable' } }),
};
class FixedDate extends Date {
  constructor(...a) { super(...(a.length ? a : [NOW])); }
  static now() { return NOW; }
}

test('home page card: shown only for a verified check, dated by the check, never from wind', () => {
  const { RULES } = require('../public/assets/home-front.js');
  const card = RULES.mackinac(CASES.verified, NOW);
  assert.equal(card.value, 'Wind Escort');
  assert.equal(card.at, new Date(NOW - MIN).toISOString());
  for (const name of ['reference', 'expired', 'noContract', 'unavailable']) {
    assert.equal(RULES.mackinac(CASES[name], NOW), null, name);
  }
});

test('I-75 Winter Drive: a verified check only, with the Authority report time and our check time', () => {
  const { readBridge } = require('../public/assets/michigan-i75-winter-drive.js');
  const b = readBridge(CASES.verified, NOW);
  assert.equal(b.title, 'Wind Escort');
  assert.equal(b.checked, NOW - MIN);
  for (const name of ['reference', 'expired', 'noContract', 'unavailable']) assert.equal(readBridge(CASES[name], NOW), null, name);
  assert.match(read('public/assets/michigan-i75-winter-drive.js'), /Authority report time: ' \+ b\.issued \+ ' · verified with the Authority at '/);
});

function upNorthHarness(bridge, clock) {
  const elements = {};
  const timers = [];
  const listeners = {};
  const el = id => (elements[id] ||= { attrs: {}, textContent: '', setAttribute(k, v) { this.attrs[k] = v; } });
  class ClockDate extends Date {
    constructor(...a) { super(...(a.length ? a : [clock.now])); }
    static now() { return clock.now; }
  }
  const context = {
    Date: ClockDate, Math, isFinite, String, Number, Promise, Error, Intl,
    setTimeout: (fn, ms) => { timers.push({ fn, at: clock.now + ms }); return timers.length; },
    clearTimeout: id => { if (timers[id - 1]) timers[id - 1].fn = null; },
    document: {
      visibilityState: 'visible',
      getElementById: el, querySelector: () => null, querySelectorAll: () => [],
      addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    },
    fetch: async url => ({ ok: true, json: async () => (String(url).startsWith('/api/mackinac') ? bridge : {}) }),
    console: { log() {}, warn() {}, error() {} },
  };
  context.window = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); } };
  vm.runInNewContext(read('public/assets/up-north.js'), context);
  const view = () => ({ state: el('v-bridge').attrs['data-state'], text: el('v-bridge').textContent, detail: el('d-bridge').textContent });
  const runDueTimers = () => { for (const t of timers) if (t.fn && t.at <= clock.now) { const fn = t.fn; t.fn = null; fn(); } };
  return { view, runDueTimers, listeners, settle: () => new Promise(r => setTimeout(r, 20)) };
}
async function runUpNorth(bridge) {
  const h = upNorthHarness(bridge, { now: NOW });
  await h.settle();
  return h.view();
}

test('Up North: verified status only; nearby wind is labelled off-bridge and never becomes the status', async () => {
  const ok = await runUpNorth(CASES.verified);
  assert.equal(ok.state, 'watch');
  assert.equal(ok.text, 'wind escort');
  assert.match(ok.detail, /Verified with the Bridge Authority at 5:39 PM\./);
  assert.match(ok.detail, /Nearby wind at Mackinaw City, not on the bridge, is about 41 mph/, 'names the station the reading came from');
  for (const name of ['reference', 'expired', 'noContract', 'unavailable']) {
    const out = await runUpNorth(CASES[name]);
    assert.equal(out.text, 'unconfirmed', name);
    assert.match(out.detail, /Current bridge status unconfirmed/, name);
    assert.doesNotMatch(out.detail, /All Clear|no advisory|No restriction posted/i, name);
  }
  const src = read('public/assets/up-north.js');
  assert.doesNotMatch(src, /no advisory|No restriction posted|high wind"/, 'no status inferred from wind');
});

function extractBlock(src, startMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, 'marker missing: ' + startMarker);
  let depth = 0, i = src.indexOf('{', start);
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(start, j + 1);
  }
  throw new Error('unbalanced block');
}

test('publisher widget: the status label is the verified title or "unconfirmed", never a reference report', () => {
  const src = read('public/publisher-widget.js');
  const fnSrc = extractBlock(src.slice(src.indexOf('ORIGIN + "/api/mackinac"')), 'liveLabel: function (data, now)').replace(/^liveLabel: /, '');
  // The helpers the label uses, taken from the same file.
  const helpers = extractBlock(src, 'function bridgeCheck(o, now)') + '\n' + extractBlock(src, 'function detroitTime(ms)');
  const label = vm.runInNewContext(helpers + '\n(' + fnSrc + ')', { Date: FixedDate, Math, isFinite, Number, String, Intl });
  assert.equal(label(CASES.verified, NOW + 5 * MIN + 1), 'Bridge status unconfirmed · Nearby wind 41 mph, gust 52 (not on the bridge)', 'label and timer share one instant');
  assert.match(label(CASES.verified), /^Wind Escort \(verified 5:39 PM E[SD]T\) · Nearby wind 41 mph, gust 52 \(not on the bridge\)$/);
  const gustOnly = { ...CASES.verified, current_wind: { wind_mph: null, gust_mph: 30 } };
  assert.doesNotMatch(label(gustOnly), /0 mph/, 'a missing wind reading never becomes 0 mph');
  for (const name of ['reference', 'expired', 'noContract', 'unavailable']) {
    assert.match(label(CASES[name]), /^Bridge status unconfirmed/, name);
    assert.doesNotMatch(label(CASES[name]), /All Clear/, name);
  }
});

test('Circle Tour gateway: the verified title or "unconfirmed"; the live state follows verification', () => {
  const src = read('public/assets/lake-superior-circle-tour-map.js');
  const start = src.indexOf('    const official = data?.official;');
  const end = src.indexOf('    const strong = document.createElement("strong");', start);
  assert.ok(start > 0 && end > start);
  const inner = vm.runInNewContext('(function (data) {\n' + src.slice(start, end) + '\nreturn { title, verified };\n})', { Date: FixedDate, Math, Number, String });
  const decide = data => JSON.parse(JSON.stringify(inner(data))); // plain object from the other VM context
  assert.deepEqual(decide(CASES.verified), { title: 'Wind Escort', verified: true });
  for (const name of ['reference', 'expired', 'noContract', 'unavailable']) {
    assert.deepEqual(decide(CASES[name]), { title: 'Current bridge status unconfirmed', verified: false }, name);
  }
  assert.match(src, /live\.dataset\.state = verified \? "live" : "degraded";/);
});

test('edge cases match the bridge page rule on every surface', () => {
  const { RULES } = require('../public/assets/home-front.js');
  const { readBridge } = require('../public/assets/michigan-i75-winter-drive.js');
  const at = (checkedAgo, freshUntil) => response({ ...report, retrieval: 'authority-scheduled', verification: {
    state: 'verified', checked_at: new Date(NOW - checkedAgo).toISOString(),
    ...(freshUntil === undefined ? {} : { fresh_until: freshUntil === null ? 'not a date' : new Date(freshUntil).toISOString() }) } });
  const homeShown = d => RULES.mackinac(d, NOW) !== null;
  // Missing or invalid fresh_until: the page falls back to the check + 6 minutes; so does the home card.
  assert.equal(homeShown(at(MIN)), true);
  assert.equal(homeShown(at(MIN, null)), true);
  // fresh_until later than the check + 6 minutes is capped at 6 minutes.
  assert.equal(homeShown(at(6 * MIN + 1000, NOW + 60 * MIN)), false);
  assert.equal(homeShown(at(6 * MIN, NOW + 60 * MIN)), true, 'the exact boundary is still inside');
  // A check more than 60 s in the future is not trusted.
  assert.equal(homeShown(at(-61_000, NOW + 10 * MIN)), false);
  assert.equal(homeShown(at(-30_000, NOW + 10 * MIN)), true);
  assert.equal(RULES.mackinac(at(MIN), NOW).until, NOW + 5 * MIN, 'the card carries its expiry');
  // I-75 applies the same rule, including the fallback and the cap.
  assert.equal(readBridge(at(MIN), NOW).until, NOW + 5 * MIN);
  assert.equal(readBridge(at(MIN, null), NOW).until, NOW + 5 * MIN);
  assert.equal(readBridge(at(6 * MIN + 1000, NOW + 60 * MIN), NOW), null);
});

test('Up North: a verified status turns "unconfirmed" by itself when its window ends, and on return to the tab', async () => {
  const clock = { now: NOW };
  const h = upNorthHarness(CASES.verified, clock);
  await h.settle();
  assert.equal(h.view().text, 'wind escort');
  clock.now = NOW + 5 * MIN + 1000; // past fresh_until (NOW + 5 min)
  h.runDueTimers();
  assert.equal(h.view().text, 'unconfirmed');
  assert.match(h.view().detail, /Current bridge status unconfirmed/);
  // A throttled background tab: no timer fired, but showing the tab re-checks.
  const clock2 = { now: NOW };
  const h2 = upNorthHarness(CASES.verified, clock2);
  await h2.settle();
  clock2.now = NOW + 30 * MIN;
  for (const fn of h2.listeners.visibilitychange || []) fn();
  assert.equal(h2.view().text, 'unconfirmed');
});
