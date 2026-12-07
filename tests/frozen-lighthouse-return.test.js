'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const CizMemory = require('../public/assets/ciz-memory.js');
const CizDelta = require('../public/assets/ciz-delta.js');
const FLR = require('../public/assets/frozen-lighthouse-return.js');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function makePier(id, { available = true, scores = [0, 0, 0], alertStatus = 'complete', alertEvents = [], alertUpdatedAt, windows } = {}) {
  const hours = scores.map((score, i) => ({
    startTime: new Date(Date.UTC(2026, 11, 6, 12 + i)).toISOString(),
    score,
  }));
  const derivedWindows = windows ?? (scores.some((s) => s != null && s > 0) ? [{ hours: scores.filter((s) => s != null && s > 0).length }] : []);
  return {
    id,
    available,
    hours,
    windows: derivedWindows,
    alerts: {
      status: alertStatus,
      events: alertEvents,
      updatedAt: alertUpdatedAt,
    },
  };
}

function makePacket(generatedAt, piers) {
  return { generatedAt, piers };
}

test('VALID_IDS, LIGHT_LABELS, and lightUrl validate known Lake Michigan lights', () => {
  assert.deepEqual(FLR.VALID_IDS, [
    'st-joseph-outer',
    'st-joseph-inner',
    'south-haven',
    'holland',
    'grand-haven',
    'muskegon',
    'ludington',
    'manistee',
    'frankfort',
  ]);
  for (const id of FLR.VALID_IDS) {
    assert.ok(typeof FLR.LIGHT_LABELS[id] === 'string' && FLR.LIGHT_LABELS[id].length > 0);
    assert.equal(FLR.lightUrl(id), `https://chrisizworski.com/frozen-lighthouses-michigan/?light=${id}#forecast-desk`);
  }
  assert.equal(FLR.lightUrl('unknown-light'), null);
  assert.equal(FLR.lightUrl(''), null);
  assert.equal(FLR.lightUrl(null), null);
});

test('extractPierBaseline and mergePierBaseline enforce 90m freshness and complete-hour / complete-alert gates', () => {
  const now = Date.parse('2026-12-06T18:00:00Z');
  const freshIso = new Date(now - 30 * 60000).toISOString();
  const boundaryOkIso = new Date(now - 90 * 60000).toISOString();
  const expiredIso = new Date(now - (90 * 60000 + 1)).toISOString();
  const futureBadIso = new Date(now + 60001).toISOString();

  // Complete forecast + complete alerts
  const pkt = makePacket(freshIso, [
    makePier('holland', {
      scores: [0, 35, 65, 40],
      alertStatus: 'complete',
      alertEvents: [
        { name: 'Heavy Freezing Spray Warning', endsAt: '2026-12-07T06:00:00Z', uri: 'https://api.weather.gov/alerts/1', headline: 'Heavy spray tonight' },
        { name: 'Gale Warning', endsAt: '2026-12-07T03:00:00Z', uri: 'https://api.weather.gov/alerts/2', headline: 'Gales tonight' },
      ],
      alertUpdatedAt: freshIso,
      windows: [{ hours: 3 }],
    }),
  ]);
  const b = FLR.extractPierBaseline(pkt, 'holland', now);
  assert.equal(Object.keys(b).length, 9);
  assert.equal(b.fcCheckedAt, freshIso);
  assert.equal(b.sprayState, 'spray');
  assert.equal(b.windowCount, 1);
  assert.equal(b.sprayHours, 3);
  assert.equal(b.peakScore, 65);
  assert.equal(b.alertCheckedAt, freshIso);
  assert.equal(b.alertCount, 2);
  assert.equal(b.alertLabel, 'Gale Warning, Heavy Freezing Spray Warning');
  assert.match(b.alertSig, /2026-12-07T06:00:00Z/);

  // Exact 90m boundary accepted; 90m+1ms and future >60s rejected
  const pktBoundary = makePacket(boundaryOkIso, [
    makePier('holland', { scores: [0, 0], alertStatus: 'complete', alertEvents: [], alertUpdatedAt: boundaryOkIso }),
  ]);
  const bBoundary = FLR.extractPierBaseline(pktBoundary, 'holland', now);
  assert.equal(bBoundary.fcCheckedAt, boundaryOkIso);
  assert.equal(bBoundary.sprayState, 'none');
  assert.equal(bBoundary.alertCheckedAt, boundaryOkIso);
  assert.equal(bBoundary.alertSig, '');

  const bExpired = FLR.extractPierBaseline(
    makePacket(expiredIso, [makePier('holland', { scores: [50], alertUpdatedAt: expiredIso })]),
    'holland',
    now
  );
  assert.equal(bExpired.fcCheckedAt, null);
  assert.equal(bExpired.sprayState, null);
  assert.equal(bExpired.alertCheckedAt, null);
  assert.equal(bExpired.alertSig, null);

  const bFuture = FLR.extractPierBaseline(
    makePacket(futureBadIso, [makePier('holland', { scores: [50], alertUpdatedAt: freshIso })]),
    'holland',
    now
  );
  assert.equal(bFuture.fcCheckedAt, null);
  assert.equal(bFuture.alertCheckedAt, null);

  // Partial hours (any score: null) MUST reject verified forecast baseline even if other hours > 0
  const bPartialHours = FLR.extractPierBaseline(
    makePacket(freshIso, [
      makePier('holland', {
        scores: [0, 75, null, 40],
        alertStatus: 'complete',
        alertEvents: [],
        alertUpdatedAt: freshIso,
      }),
    ]),
    'holland',
    now
  );
  assert.equal(bPartialHours.fcCheckedAt, null);
  assert.equal(bPartialHours.sprayState, null);
  assert.equal(bPartialHours.windowCount, null);
  assert.equal(bPartialHours.sprayHours, null);
  assert.equal(bPartialHours.peakScore, null);
  assert.equal(bPartialHours.alertCheckedAt, freshIso);
  assert.equal(bPartialHours.alertCount, 0);
  assert.equal(bPartialHours.alertSig, '');

  // Incomplete alerts MUST reject verified alert baseline while keeping complete forecast
  const bIncompleteAlerts = FLR.extractPierBaseline(
    makePacket(freshIso, [
      makePier('holland', {
        scores: [0, 20],
        alertStatus: 'unavailable',
        alertEvents: [{ name: 'Gale Warning' }],
        alertUpdatedAt: freshIso,
      }),
    ]),
    'holland',
    now
  );
  assert.equal(bIncompleteAlerts.fcCheckedAt, freshIso);
  assert.equal(bIncompleteAlerts.sprayState, 'spray');
  assert.equal(bIncompleteAlerts.alertCheckedAt, null);
  assert.equal(bIncompleteAlerts.alertCount, null);
  assert.equal(bIncompleteAlerts.alertSig, null);

  // mergePierBaseline preserves prior forecast and alert groups independently
  const prev = {
    fcCheckedAt: '2026-12-06T12:00:00Z',
    sprayState: 'spray',
    windowCount: 1,
    sprayHours: 4,
    peakScore: 80,
    alertCheckedAt: '2026-12-06T12:00:00Z',
    alertCount: 1,
    alertSig: 'Freezing Spray Advisory',
  };
  const merged = FLR.mergePierBaseline(prev, bPartialHours);
  assert.equal(merged.fcCheckedAt, '2026-12-06T12:00:00Z');
  assert.equal(merged.sprayState, 'spray');
  assert.equal(merged.sprayHours, 4);
  assert.equal(merged.peakScore, 80);
  assert.equal(merged.alertCheckedAt, freshIso);
  assert.equal(merged.alertCount, 0);
  assert.equal(merged.alertSig, '');
});

test('comparePierDelta handles quiet/beyond, spray/alert changes, and fail-closed partial coverage', () => {
  const t0 = Date.parse('2026-12-06T12:00:00Z');
  const iso0 = new Date(t0).toISOString();
  const savedNone = {
    id: 'st-joseph-outer',
    savedAt: iso0,
    lastCheckedAt: iso0,
    baseline: {
      fcCheckedAt: iso0,
      sprayState: 'none',
      windowCount: 0,
      sprayHours: 0,
      peakScore: 0,
      alertCheckedAt: iso0,
      alertCount: 0,
      alertSig: '',
    },
  };

  // < 30m quiet -> null; > 7d -> beyond
  assert.equal(FLR.comparePierDelta(savedNone, null, 'st-joseph-outer', t0 + 20 * 60000, CizDelta), null);
  const beyond = FLR.comparePierDelta(savedNone, null, 'st-joseph-outer', t0 + 8 * 86400000, CizDelta);
  assert.equal(beyond.status, 'beyond');
  assert.match(beyond.text, /more than 7 days ago/);

  const t1 = t0 + 2 * 3600000;
  const iso1 = new Date(t1).toISOString();

  // Both forecast and alerts missing/failed -> unverified
  const bothMissing = FLR.comparePierDelta(savedNone, null, 'st-joseph-outer', t1, CizDelta);
  assert.equal(bothMissing.status, 'unverified');
  assert.match(bothMissing.text, /incomplete, unavailable, or older/);

  // Spray window opened + marine alert issued
  const opened = FLR.comparePierDelta(
    savedNone,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [0, 45, 70],
        alertStatus: 'complete',
        alertEvents: [{ name: 'Heavy Freezing Spray Warning' }],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(opened.status, 'changed');
  assert.match(opened.text, /72-hour freezing-spray window opened \(2 hour\(s\), peak signal 70\/100\)/);
  assert.match(opened.text, /NWS issued marine alert: Heavy Freezing Spray Warning/);
  assert.match(opened.text, /Weather signals do not confirm ice on the tower\./);

  // Saved spray baseline: hours shift >= 2 and peak score shift >= 15
  const savedSpray = {
    id: 'st-joseph-outer',
    savedAt: iso0,
    lastCheckedAt: iso0,
    baseline: {
      fcCheckedAt: iso0,
      sprayState: 'spray',
      windowCount: 1,
      sprayHours: 3,
      peakScore: 50,
      alertCheckedAt: iso0,
      alertCount: 1,
      alertLabel: 'Freezing Spray Advisory',
      alertSig: 'Freezing Spray Advisory:2026-12-06T18:00:00Z:https://api.weather.gov/alerts/a1:Advisory until 6 PM',
    },
  };
  const shifted = FLR.comparePierDelta(
    savedSpray,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [20, 40, 60, 75, 55],
        alertStatus: 'complete',
        alertEvents: [{ name: 'Heavy Freezing Spray Warning', endsAt: '2026-12-07T12:00:00Z', uri: 'https://api.weather.gov/alerts/a2', headline: 'Heavy spray warning' }],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(shifted.status, 'changed');
  assert.match(shifted.text, /forecast spray hours shifted from 3 to 5/);
  assert.match(shifted.text, /peak spray signal moved from 50\/100 to 75\/100/);
  assert.match(shifted.text, /NWS marine alerts updated to Heavy Freezing Spray Warning/);

  // Codex P2 #2: Extending an active warning of the same type (new endsAt/uri/headline) is surfaced as changed
  const extendedSameAlert = FLR.comparePierDelta(
    savedSpray,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [20, 40, 50],
        alertStatus: 'complete',
        alertEvents: [{ name: 'Freezing Spray Advisory', endsAt: '2026-12-07T18:00:00Z', uri: 'https://api.weather.gov/alerts/a3', headline: 'Extended 24 hours' }],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(extendedSameAlert.status, 'changed');
  assert.match(extendedSameAlert.text, /NWS marine alert updated \(Freezing Spray Advisory\)/);

  // Separate spray stretches (windowCount) change is surfaced even when sprayHours stays within 1h
  const stretchSplit = FLR.comparePierDelta(
    savedSpray,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [40, 50, 0, 52],
        windows: [{ hours: 2 }, { hours: 1 }],
        alertStatus: 'complete',
        alertEvents: [{ name: 'Freezing Spray Advisory', endsAt: '2026-12-06T18:00:00Z', uri: 'https://api.weather.gov/alerts/a1', headline: 'Advisory until 6 PM' }],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(stretchSplit.status, 'changed');
  assert.match(stretchSplit.text, /separate spray stretches changed from 1 to 2/);

  // Sub-threshold shift (< 2h, same windowCount, and < 15 pt) + identical alert signature -> status: 'none'
  const minorSame = FLR.comparePierDelta(
    savedSpray,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [20, 40, 60, 55],
        alertStatus: 'complete',
        alertEvents: [{ name: 'Freezing Spray Advisory', endsAt: '2026-12-06T18:00:00Z', uri: 'https://api.weather.gov/alerts/a1', headline: 'Advisory until 6 PM' }],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(minorSame.status, 'none');
  assert.match(minorSame.text, /No change in 72-hour spray-weather or marine-alert status/);

  // Codex P2 #1: Saved when forecast was unavailable (sprayState: null) while alerts succeeded -> returning with spray forecast MUST NOT claim "No change"
  const savedMissingFcBaseline = {
    id: 'st-joseph-outer',
    savedAt: iso0,
    lastCheckedAt: iso0,
    baseline: {
      fcCheckedAt: null,
      sprayState: null,
      windowCount: null,
      sprayHours: null,
      peakScore: null,
      alertCheckedAt: iso0,
      alertCount: 0,
      alertLabel: '',
      alertSig: '',
    },
  };
  const noPriorFc = FLR.comparePierDelta(
    savedMissingFcBaseline,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [0, 45, 70],
        alertStatus: 'complete',
        alertEvents: [],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(noPriorFc.status, 'unverified');
  assert.doesNotMatch(noPriorFc.text, /^No change/);
  assert.match(noPriorFc.text, /72-hour forecast shows 2 possible spray hour\(s\) \(peak signal 70\/100\)/);
  assert.match(noPriorFc.text, /prior 72-hour forecast baseline was unavailable/);

  // Spray closed + alert cleared
  const closed = FLR.comparePierDelta(
    savedSpray,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [0, 0, 0],
        alertStatus: 'complete',
        alertEvents: [],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(closed.status, 'changed');
  assert.match(closed.text, /earlier 72-hour freezing-spray window is no longer in the forecast/);
  assert.match(closed.text, /earlier NWS marine alert is no longer listed/);

  // Fail-closed: partial forecast hours (score: null) while alerts unchanged MUST return unverified, never 'none' or false closure
  const partialForecastMask = FLR.comparePierDelta(
    savedSpray,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [0, null, 0],
        alertStatus: 'complete',
        alertEvents: [{ name: 'Freezing Spray Advisory', endsAt: '2026-12-06T18:00:00Z', uri: 'https://api.weather.gov/alerts/a1', headline: 'Advisory until 6 PM' }],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(partialForecastMask.status, 'unverified');
  assert.match(partialForecastMask.text, /NWS marine alert status is unchanged, but 72-hour forecast has missing hourly readings/);
  assert.doesNotMatch(partialForecastMask.text, /no longer in the forecast/);

  // Fail-closed: incomplete alerts while forecast unchanged MUST return unverified, never 'none'
  const incompleteAlertMask = FLR.comparePierDelta(
    savedSpray,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [20, 40, 55],
        alertStatus: 'incomplete',
        alertEvents: [],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(incompleteAlertMask.status, 'unverified');
  assert.match(incompleteAlertMask.text, /72-hour spray signal is unchanged, but NWS marine warning coverage is incomplete/);

  // Older marine-alert observation in a newer packet MUST NOT overwrite saved warning or report false alert clearance
  const olderAlertIso = new Date(t0 - 10 * 60000).toISOString();
  const now35m = t0 + 35 * 60000;
  const newerPktIso = new Date(now35m).toISOString();
  const olderAlertPacket = makePacket(newerPktIso, [
    makePier('st-joseph-outer', {
      scores: [20, 40, 50],
      alertStatus: 'complete',
      alertEvents: [],
      alertUpdatedAt: olderAlertIso,
    }),
  ]);
  const olderAlertDelta = FLR.comparePierDelta(savedSpray, olderAlertPacket, 'st-joseph-outer', now35m, CizDelta);
  assert.equal(olderAlertDelta.status, 'unverified');
  assert.doesNotMatch(olderAlertDelta.text, /no longer listed/);
  assert.match(olderAlertDelta.text, /marine alert observation predates your saved check/);

  const mergedWithOlderAlert = FLR.mergePierBaseline(
    savedSpray.baseline,
    FLR.extractPierBaseline(olderAlertPacket, 'st-joseph-outer', now35m)
  );
  assert.equal(mergedWithOlderAlert.fcCheckedAt, newerPktIso);
  assert.equal(mergedWithOlderAlert.alertCheckedAt, iso0);
  assert.equal(mergedWithOlderAlert.alertLabel, 'Freezing Spray Advisory');

  // >7-day-old alert baseline retained across a recent forecast-only check MUST report expired comparison, never false clearance
  const stale16dIso = new Date(t1 - 16 * 86400000).toISOString();
  const savedWithStaleAlert = {
    ...savedSpray,
    lastCheckedAt: iso0,
    baseline: {
      ...savedSpray.baseline,
      fcCheckedAt: iso0,
      alertCheckedAt: stale16dIso,
    },
  };
  const staleAlertResult = FLR.comparePierDelta(
    savedWithStaleAlert,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [20, 40, 50],
        alertStatus: 'complete',
        alertEvents: [],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(staleAlertResult.status, 'unverified');
  assert.doesNotMatch(staleAlertResult.text, /no longer listed/);
  assert.match(staleAlertResult.text, /prior marine-alert baseline is more than 7 days old/);

  // 2-day-old alert baseline retained across a 2-hour-ago forecast check attributes alert clearance to the 2-day-old alert timestamp
  const twoDaysAgoIso = new Date(t1 - 2 * 86400000).toISOString();
  const expectedAlSince = CizDelta.windowCheck(twoDaysAgoIso, t1).sinceLabel;
  const savedSplitAges = {
    ...savedSpray,
    lastCheckedAt: iso0,
    baseline: {
      ...savedSpray.baseline,
      fcCheckedAt: iso0,
      alertCheckedAt: twoDaysAgoIso,
    },
  };
  const splitAgeCleared = FLR.comparePierDelta(
    savedSplitAges,
    makePacket(iso1, [
      makePier('st-joseph-outer', {
        scores: [20, 40, 50],
        alertStatus: 'complete',
        alertEvents: [],
        alertUpdatedAt: iso1,
      }),
    ]),
    'st-joseph-outer',
    t1,
    CizDelta
  );
  assert.equal(splitAgeCleared.status, 'changed');
  assert.ok(splitAgeCleared.text.includes(expectedAlSince), `expected ${expectedAlSince} in ${splitAgeCleared.text}`);
});

test('browser runtime auto-selects saved light once, gates lastCheckedAt on fresh complete evidence, and merges baselines', () => {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const baseNow = Date.now();
  const savedIso = new Date(baseNow - 2 * 3600000).toISOString();
  localStorage.setItem(
    FLR.STORAGE_KEY,
    JSON.stringify([
      {
        id: 'grand-haven',
        savedAt: savedIso,
        lastCheckedAt: savedIso,
        baseline: {
          fcCheckedAt: savedIso,
          sprayState: 'spray',
          windowCount: 1,
          sprayHours: 2,
          peakScore: 55,
          alertCheckedAt: null,
          alertCount: null,
          alertSig: null,
        },
      },
    ])
  );

  const makeEl = (tag, elId) => ({
    tagName: tag,
    id: elId || '',
    className: '',
    textContent: '',
    hidden: false,
    disabled: false,
    attrs: {},
    children: [],
    listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(t, fn) { this.listeners[t] = fn; },
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = [...nodes]; },
    contains() { return false; },
    querySelector() { return null; },
  });
  const els = {
    'forecast-desk': makeEl('section', 'forecast-desk'),
    myHarborLights: makeEl('section', 'myHarborLights'),
    'desk-save-light': makeEl('button', 'desk-save-light'),
  };
  let currentState = {
    data: null,
    id: null,
    failed: false,
    hasUrlLight: false,
  };
  const selectCalls = [];
  const vaEvents = [];
  const listeners = {};
  const win = {
    localStorage,
    location: { search: '' },
    va: (_, payload) => vaEvents.push(payload),
    FrozenLighthouseDeskBridge: {
      getState: () => currentState,
      selectLight: (id, updateUrl) => {
        selectCalls.push({ id, updateUrl });
        currentState = { ...currentState, id };
        listeners['frozen-lighthouse:state']?.();
        return true;
      },
    },
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  win.document = {
    activeElement: null,
    getElementById: (k) => els[k] || null,
    createElement: (tag) => makeEl(tag),
  };
  win.window = win;
  win.self = win;
  const ctx = vm.createContext({
    self: win,
    window: win,
    document: win.document,
    location: win.location,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    JSON,
  });
  vm.runInContext(read('public/assets/ciz-memory.js'), ctx);
  vm.runInContext(read('public/assets/ciz-delta.js'), ctx);
  vm.runInContext(read('public/assets/frozen-lighthouse-return.js'), ctx);

  // Ready arrives with partial hours (score: null) and incomplete alerts -> auto-selects grand-haven once, but MUST NOT advance lastCheckedAt
  const tPartial = new Date(baseNow - 60000).toISOString();
  currentState = {
    data: makePacket(tPartial, [
      makePier('st-joseph-outer', { scores: [0, 0], alertStatus: 'complete', alertUpdatedAt: tPartial }),
      makePier('grand-haven', { scores: [20, null], alertStatus: 'incomplete', alertUpdatedAt: tPartial }),
    ]),
    id: 'st-joseph-outer',
    failed: false,
    hasUrlLight: false,
  };
  listeners['frozen-lighthouse:state']();
  assert.deepEqual(selectCalls, [{ id: 'grand-haven', updateUrl: false }]);
  assert.equal(currentState.id, 'grand-haven');
  assert.equal(els['desk-save-light'].hidden, false);
  assert.equal(els['desk-save-light'].disabled, false);
  assert.equal(els['desk-save-light'].getAttribute('aria-pressed'), 'true');
  assert.equal(els['desk-save-light'].textContent, 'Saved in My lights');
  const afterPartial = JSON.parse(localStorage.getItem(FLR.STORAGE_KEY));
  assert.equal(afterPartial[0].lastCheckedAt, savedIso);
  const deltaNode = els.myHarborLights.children.find((c) => c.id === 'myLightDelta');
  assert.ok(deltaNode);
  assert.equal(deltaNode.getAttribute('data-delta-status'), 'unverified');

  // Fresh complete forecast (30s ago) arrives -> lastCheckedAt advances to freshFcIso while alerts stay null
  const freshFcIso = new Date(baseNow - 30000).toISOString();
  currentState = {
    ...currentState,
    data: makePacket(freshFcIso, [
      makePier('grand-haven', { scores: [0, 45, 75, 60], alertStatus: 'incomplete', alertUpdatedAt: freshFcIso }),
    ]),
  };
  listeners['frozen-lighthouse:state']();
  const afterFc = JSON.parse(localStorage.getItem(FLR.STORAGE_KEY));
  assert.equal(afterFc[0].lastCheckedAt, freshFcIso);
  assert.equal(afterFc[0].baseline.sprayHours, 3);
  assert.equal(afterFc[0].baseline.peakScore, 75);
  assert.equal(afterFc[0].baseline.alertCheckedAt, null);

  // Subsequent complete alert check (2m ago, older than freshFcIso) merges alerts without regressing lastCheckedAt
  const olderAlertIso = new Date(baseNow - 120000).toISOString();
  currentState = {
    ...currentState,
    data: makePacket(freshFcIso, [
      makePier('grand-haven', {
        scores: [0, 45, 75, 60],
        alertStatus: 'complete',
        alertEvents: [{ name: 'Heavy Freezing Spray Warning' }],
        alertUpdatedAt: olderAlertIso,
      }),
    ]),
  };
  listeners['frozen-lighthouse:state']();
  const afterAlerts = JSON.parse(localStorage.getItem(FLR.STORAGE_KEY));
  assert.equal(afterAlerts[0].lastCheckedAt, freshFcIso);
  assert.equal(afterAlerts[0].baseline.alertCheckedAt, olderAlertIso);
  assert.equal(afterAlerts[0].baseline.alertLabel, 'Heavy Freezing Spray Warning');
  assert.match(afterAlerts[0].baseline.alertSig, /^Heavy Freezing Spray Warning:/);
  assert.ok(vaEvents.some((e) => e.name === 'Lighthouse Watch Return Line'));
});

test('frozen-lighthouses HTML, FAQPage, CSS, vercel headers, module budget, and 5 inbound links hold invariants', () => {
  const html = read('public/frozen-lighthouses-michigan/index.html');
  const css = read('public/assets/frozen-lighthouse-field-guide.css');
  const deskSrc = read('public/assets/frozen-lighthouse-desk.js');
  const retSrc = read('public/assets/frozen-lighthouse-return.js');
  const vercel = JSON.parse(read('vercel.json'));

  // Zero em/en dashes in return JS, desk JS, and FAQ answers
  assert.doesNotMatch(retSrc, /[\u2013\u2014]/);
  assert.doesNotMatch(deskSrc, /[\u2013\u2014]/);

  // Return JS syntax, <= 5.5 KB gzip, <= 12 KB raw, no forbidden APIs
  assert.doesNotThrow(() => new Function(retSrc));
  assert.ok(zlib.gzipSync(retSrc).length <= 5632, `return module gzip ${zlib.gzipSync(retSrc).length}B exceeds 5.5KB`);
  assert.ok(Buffer.byteLength(retSrc, 'utf8') <= 12288, `return module ${Buffer.byteLength(retSrc, 'utf8')}B exceeds 12KB`);
  assert.doesNotMatch(retSrc, /\b(Notification|serviceWorker|PushManager|document\.cookie)\b/);

  // Desk bridge hooks
  assert.match(deskSrc, /FrozenLighthouseDeskBridge/);
  assert.match(deskSrc, /frozen-lighthouse:state/);

  // Required mounts, analytics, deferred scripts, and related winter shore links
  for (const needle of [
    '/_vercel/insights/script.js',
    '/assets/ciz-memory.js?v=20261206-fl1',
    '/assets/ciz-delta.js?v=20261206-fl1',
    '/assets/frozen-lighthouse-return.js?v=20261206-fl1',
    'id="myHarborLights"',
    'id="desk-save-light"',
    'id="related-winter-shore"',
    'data-track-tool="michigan-ice" data-placement="frozen-lighthouses-related"',
    'data-track-tool="great-lakes-buoys" data-placement="frozen-lighthouses-related"',
    'data-track-tool="great-lakes-lighthouses" data-placement="frozen-lighthouses-related"',
    'data-track-tool="michigan-ice-caves" data-placement="frozen-lighthouses-related"',
    'data-track-tool="frozen-michigan" data-placement="frozen-lighthouses-related"',
    'None of these tools can confirm safe pier access.',
  ]) {
    assert.ok(html.includes(needle), 'missing: ' + needle);
  }
  assert.ok(html.indexOf('id="myHarborLights"') < html.indexOf('id="forecast-desk"'));

  // JSON-LD graph + BreadcrumbList + 4 self-contained 142-160 word FAQs
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch);
  const graph = JSON.parse(ldMatch[1])['@graph'];
  assert.ok(graph.some((n) => n['@id'] === 'https://chrisizworski.com/#person'));
  assert.ok(graph.some((n) => n['@id'] === 'https://chrisizworski.com/frozen-lighthouses-michigan/#webpage' && n.dateModified === '2026-12-06'));
  assert.ok(graph.some((n) => n['@type'] === 'BreadcrumbList' && n['@id'] === 'https://chrisizworski.com/frozen-lighthouses-michigan/#breadcrumbs'));
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage' && n['@id'] === 'https://chrisizworski.com/frozen-lighthouses-michigan/#faq');
  assert.ok(faqNode);
  assert.equal(faqNode.mainEntity.length, 4);

  const visibleFaqs = [...html.matchAll(/<section class="faq"><h3>([^<]+)<\/h3><p>([^<]+)<\/p><\/section>/g)];
  assert.equal(visibleFaqs.length, 4);
  const depPatterns = [
    /\blinked below\b/i,
    /\bthis page\b/i,
    /\b(?:shown|described|chart|graph|table|list|forecast|section) (?:above|below)\b/i,
    /\b(?:above|below) on\b/i,
  ];
  visibleFaqs.forEach(([, q, a], i) => {
    assert.equal(faqNode.mainEntity[i].name, q);
    assert.equal(faqNode.mainEntity[i].acceptedAnswer.text, a);
    const words = a.trim().split(/\s+/).length;
    assert.ok(words >= 142 && words <= 160, `FAQ ${i + 1} word count ${words} outside 142-160`);
    assert.doesNotMatch(a, /[\u2013\u2014]/);
    for (const re of depPatterns) assert.doesNotMatch(a, re);
  });

  // Light palette CSS classes
  for (const cls of ['.my-lights-wrap', '.my-lights-bar', '.my-lights-label', '.my-light-pill', '.my-lights-link', '.my-light-delta', '.desk-save-btn']) {
    assert.ok(css.includes(cls), 'missing CSS class: ' + cls);
  }

  // vercel.json no-store header for frozen-lighthouse-return.js
  assert.ok(
    vercel.headers.some(
      (h) =>
        h.source === '/assets/frozen-lighthouse-return.js' &&
        h.headers.some((x) => x.key === 'Cache-Control' && /no-store/.test(x.value))
    )
  );

  // 5 inbound hub links
  assert.match(read('public/guides/index.html'), /href="\/frozen-lighthouses-michigan\/"[^>]*data-track-tool="frozen-lighthouse-watch"[^>]*data-placement="guides-frozen-michigan"/);
  assert.match(read('public/michigan-coastal-drives-field-guide/index.html'), /href="\/frozen-lighthouses-michigan\/"[^>]*data-track-tool="frozen-lighthouse-watch"[^>]*data-placement="coastal-drives-related"/);
  assert.match(read('public/michigan-late-fall-adventures/index.html'), /href="\/frozen-lighthouses-michigan\/"[^>]*data-track-tool="frozen-lighthouse-watch"[^>]*data-placement="late-fall-related"/);
  assert.match(read('public/great-lakes-winter-freighter-guide/index.html'), /href="\/frozen-lighthouses-michigan\/"[^>]*data-track-tool="frozen-lighthouse-watch"[^>]*data-placement="winter-freighter-related"/);
  assert.match(read('public/michigan-white-christmas-escapes/index.html'), /href="\/frozen-lighthouses-michigan\/"[^>]*data-track-tool="frozen-lighthouse-watch"[^>]*data-placement="white-christmas-related"/);
});
