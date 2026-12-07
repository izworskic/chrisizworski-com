'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CizMemory = require('../public/assets/ciz-memory.js');
const CizDelta = require('../public/assets/ciz-delta.js');

const root = path.resolve(__dirname, '..');

test('CizMemory validates keys, parses defensively, enforces allowlist, cap, dedup, and in-place markChecked', () => {
  assert.throws(() => CizMemory.createSavedList({ key: 'bad-key' }), /Invalid/);
  assert.throws(() => CizMemory.createSavedList({ key: 'ciz:tool:onlytwo' }), /Invalid/);

  const validIds = ['boyne-mountain', 'caberfae-peaks', 'nubs-nob', 'mt-bohemia', 'ski-brule', 'pine-knob'];
  const store = CizMemory.createSavedList({
    key: 'ciz:michigan-ski-hills:hills:v1',
    maxItems: 5,
    validIds,
    storage: null,
  });

  // Corrupt / oversized / non-array inputs return [] without throwing
  assert.deepEqual(store.parse(null), []);
  assert.deepEqual(store.parse(''), []);
  assert.deepEqual(store.parse('{bad json'), []);
  assert.deepEqual(store.parse('{"id":"boyne-mountain"}'), []);
  assert.deepEqual(store.parse('[' + '"a",'.repeat(20000) + '"b"]'), []);

  // Disallowed IDs filtered, duplicates keep first occurrence, max 5 cap
  const raw = JSON.stringify([
    { id: '  BOYNE-MOUNTAIN ', savedAt: '2026-12-01T12:00:00Z', lastCheckedAt: '2026-12-02T12:00:00Z', baseline: { status: 'OPEN_PER_OPERATOR', nested: { bad: 1 } } },
    { id: 'not-a-resort', savedAt: '2026-12-01T12:00:00Z' },
    { id: 'boyne-mountain', savedAt: '2026-12-03T12:00:00Z' },
    { id: 'caberfae-peaks', savedAt: 'bad-iso', lastCheckedAt: null, baseline: null },
    { id: 'nubs-nob' },
    { id: 'mt-bohemia' },
    { id: 'ski-brule' },
    { id: 'pine-knob' },
  ]);
  const parsed = store.parse(raw);
  assert.equal(parsed.length, 5);
  assert.deepEqual(parsed.map(x => x.id), ['boyne-mountain', 'caberfae-peaks', 'nubs-nob', 'mt-bohemia', 'ski-brule']);
  assert.equal(parsed[0].savedAt, '2026-12-01T12:00:00Z');
  assert.deepEqual(parsed[0].baseline, { status: 'OPEN_PER_OPERATOR' });
  assert.equal(parsed[1].savedAt, null);

  // Re-promoting existing item moves it to index 0 while preserving savedAt, lastCheckedAt, and baseline
  const promoted = store.add(parsed, 'nubs-nob', '2026-12-04T15:00:00Z', { status: 'CLOSED_PER_OPERATOR' });
  assert.equal(promoted[0].id, 'nubs-nob');
  assert.equal(promoted[0].lastCheckedAt, '2026-12-04T15:00:00Z'); // filled because previous was null
  const promotedAgain = store.add(promoted, 'boyne-mountain', '2026-12-04T16:00:00Z', { status: 'CLOSED_PER_OPERATOR' });
  assert.equal(promotedAgain[0].id, 'boyne-mountain');
  assert.equal(promotedAgain[0].savedAt, '2026-12-01T12:00:00Z');
  assert.equal(promotedAgain[0].lastCheckedAt, '2026-12-02T12:00:00Z');
  assert.deepEqual(promotedAgain[0].baseline, { status: 'OPEN_PER_OPERATOR' });

  // markChecked updates in place without reordering
  const beforeOrder = promotedAgain.map(x => x.id);
  const checked = store.markChecked(promotedAgain, 'caberfae-peaks', '2026-12-04T17:00:00Z', { status: 'OPEN_PER_OPERATOR', liftsOpen: 3 });
  assert.deepEqual(checked.map(x => x.id), beforeOrder);
  const cab = checked.find(x => x.id === 'caberfae-peaks');
  assert.equal(cab.lastCheckedAt, '2026-12-04T17:00:00Z');
  assert.deepEqual(cab.baseline, { status: 'OPEN_PER_OPERATOR', liftsOpen: 3 });
});

test('CizMemory survives blocked/failing storage, corrupt stored values, and clear()', () => {
  const validIds = ['boyne-mountain', 'caberfae-peaks'];

  // Corrupt storage value gets purged on read
  let backing = '{corrupt';
  let removed = false;
  const corruptStore = CizMemory.createSavedList({
    key: 'ciz:michigan-ski-hills:hills:v1',
    validIds,
    storage: {
      getItem: () => backing,
      setItem: (_k, v) => { backing = v; },
      removeItem: () => { backing = null; removed = true; },
    },
  });
  assert.deepEqual(corruptStore.read(), []);
  assert.equal(removed, true);

  // QuotaExceededError on setItem falls back to in-memory session state without throwing
  const quotaStore = CizMemory.createSavedList({
    key: 'ciz:michigan-ski-hills:hills:v1',
    validIds,
    storage: {
      getItem: () => null,
      setItem: () => { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; },
      removeItem: () => {},
    },
  });
  const saved = quotaStore.save('boyne-mountain', '2026-12-04T12:00:00Z', { status: 'OPEN_PER_OPERATOR' });
  assert.equal(saved.length, 1);
  assert.equal(quotaStore.read().length, 1);
  assert.deepEqual(quotaStore.clear(), []);
  assert.deepEqual(quotaStore.read(), []);

  // QuotaExceededError when storage ALREADY has an older entry retains in-memory updates
  let existingRaw = JSON.stringify([{ id: 'boyne-mountain', savedAt: '2026-12-04T11:00:00Z', lastCheckedAt: '2026-12-04T11:00:00Z', baseline: null }]);
  let allowWrites = false;
  const midQuotaStore = CizMemory.createSavedList({
    key: 'ciz:michigan-ski-hills:hills:v1',
    validIds,
    storage: {
      getItem: () => existingRaw,
      setItem: (_k, v) => {
        if (!allowWrites) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
        existingRaw = v;
      },
      removeItem: () => { if (!allowWrites) throw new Error('QuotaExceededError'); existingRaw = null; },
    },
  });
  assert.equal(midQuotaStore.read().length, 1);
  midQuotaStore.save('caberfae-peaks', '2026-12-04T12:00:00Z', { status: 'OPEN_PER_OPERATOR' });
  assert.deepEqual(midQuotaStore.read().map(x => x.id), ['caberfae-peaks', 'boyne-mountain']);

  // SecurityError on all storage calls still works in memory
  const secStore = CizMemory.createSavedList({
    key: 'ciz:michigan-ski-hills:hills:v1',
    validIds,
    storage: {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('SecurityError'); },
      removeItem: () => { throw new Error('SecurityError'); },
    },
  });
  secStore.save('caberfae-peaks', '2026-12-04T12:00:00Z', null);
  assert.equal(secStore.read()[0].id, 'caberfae-peaks');
  assert.deepEqual(secStore.forget('caberfae-peaks'), []);
});

test('CizDelta enforces time windows, 36h operator verification, and all delta states', () => {
  const t0 = Date.parse('2026-12-04T12:00:00Z');
  const iso0 = new Date(t0).toISOString();

  // Window checks
  assert.equal(CizDelta.windowCheck(iso0, t0 + 10 * 60e3).status, 'quiet');
  assert.equal(CizDelta.windowCheck(iso0, t0 + 30 * 60e3).status, 'eligible');
  assert.equal(CizDelta.windowCheck(iso0, t0 + 8 * 864e5).status, 'beyond');
  assert.equal(CizDelta.windowCheck(iso0, t0 - 120e3).status, 'invalid');
  assert.equal(CizDelta.windowCheck('not-a-date', t0).status, 'invalid');

  // extractResortBaseline refuses undated or stale lift counts
  const undatedResort = {
    slug: 'pine-knob',
    name: 'Pine Knob',
    official: { status: 'UNVERIFIED', reason: 'UNDATED_OPERATOR_REPORT', lifts: { open: 3, total: 10 }, reportUpdatedAt: null },
    weather: { report24: { reportedAt: iso0, inches: 2.0, distanceMiles: 8 } },
  };
  const bUndated = CizDelta.extractResortBaseline(undatedResort, t0);
  assert.equal(bUndated.status, 'UNVERIFIED');
  assert.equal(bUndated.liftsOpen, null);
  assert.equal(bUndated.reportUpdatedAt, null);
  assert.equal(bUndated.report24Inches, 2.0);

  const staleResort = {
    slug: 'caberfae-peaks',
    name: 'Caberfae Peaks',
    official: { status: 'OPEN_PER_OPERATOR', lifts: { open: 2, total: 5 }, reportUpdatedAt: new Date(t0 - 37 * 3600e3).toISOString() },
  };
  assert.equal(CizDelta.isVerifiedOperator(staleResort.official, t0), false);
  assert.equal(CizDelta.extractResortBaseline(staleResort, t0).liftsOpen, null);

  // compareResortDelta scenarios
  const now2h = t0 + 2 * 3600e3;
  const openBase = {
    status: 'OPEN_PER_OPERATOR',
    reportUpdatedAt: new Date(t0 - 3600e3).toISOString(),
    liftsOpen: 2, liftsTotal: 5,
    trailsOpen: 6, trailsTotal: 27,
    report24At: null, report24Inches: null, report24Miles: null,
  };
  const savedOpen = { id: 'caberfae-peaks', savedAt: iso0, lastCheckedAt: iso0, baseline: openBase };

  // 1. Open -> Closed + lift/run change
  const closedNow = {
    slug: 'caberfae-peaks', name: 'Caberfae Peaks',
    official: { status: 'CLOSED_PER_OPERATOR', reportUpdatedAt: new Date(now2h - 1800e3).toISOString(), lifts: { open: 0, total: 5 }, trails: { open: 0, total: 27 } },
    weather: { report24: null },
  };
  const d1 = CizDelta.compareResortDelta(savedOpen, closedNow, now2h);
  assert.equal(d1.status, 'changed');
  assert.match(d1.text, /operator status changed from open to closed/);
  assert.match(d1.text, /open lifts changed from 2 to 0 of 5/);

  // 2. Lift/trail counts changed + new nearby NWS snow obs
  const moreOpen = {
    slug: 'caberfae-peaks', name: 'Caberfae Peaks',
    official: { status: 'OPEN_PER_OPERATOR', reportUpdatedAt: new Date(now2h - 1800e3).toISOString(), lifts: { open: 4, total: 5 }, trails: { open: 14, total: 27 } },
    weather: { report24: { reportedAt: new Date(now2h - 900e3).toISOString(), inches: 3.5, distanceMiles: 12 } },
  };
  const d2 = CizDelta.compareResortDelta(savedOpen, moreOpen, now2h);
  assert.equal(d2.status, 'changed');
  assert.match(d2.text, /open lifts changed from 2 to 4 of 5/);
  assert.match(d2.text, /open runs changed from 6 to 14 of 27/);
  assert.match(d2.text, /NWS logged 3\.5 in\. of snow 12 mi away \(nearby report\)/);

  // 3. Unchanged verified report
  const sameOpen = {
    slug: 'caberfae-peaks', name: 'Caberfae Peaks',
    official: { status: 'OPEN_PER_OPERATOR', reportUpdatedAt: new Date(now2h - 1800e3).toISOString(), lifts: { open: 2, total: 5 }, trails: { open: 6, total: 27 } },
    weather: { report24: null },
  };
  const d3 = CizDelta.compareResortDelta(savedOpen, sameOpen, now2h);
  assert.equal(d3.status, 'none');
  assert.match(d3.text, /No change in dated operator lift counts/);

  // 4. Outage / UNVERIFIED never claims closed
  const outage = {
    slug: 'caberfae-peaks', name: 'Caberfae Peaks',
    official: { status: 'UNVERIFIED', reason: 'SOURCE_UNAVAILABLE', reportUpdatedAt: null },
    weather: { report24: { reportedAt: new Date(now2h - 600e3).toISOString(), inches: 4, distanceMiles: 9 } },
  };
  const d4 = CizDelta.compareResortDelta(savedOpen, outage, now2h);
  assert.equal(d4.status, 'changed');
  assert.match(d4.text, /nearby observation, not resort base/);
  assert.match(d4.text, /current lift status is not confirmed by a dated report/);
  assert.doesNotMatch(d4.text, /closed/i);

  const outageNoSnow = { ...outage, weather: { report24: null } };
  const d5 = CizDelta.compareResortDelta(savedOpen, outageNoSnow, now2h);
  assert.equal(d5.status, 'unverified');
  assert.match(d5.text, /no current dated operator lift report confirms status/);

  // 5. Newly dated operator report
  const savedUnver = { id: 'caberfae-peaks', savedAt: iso0, lastCheckedAt: iso0, baseline: { status: 'UNVERIFIED', reportUpdatedAt: null } };
  const d6 = CizDelta.compareResortDelta(savedUnver, sameOpen, now2h);
  assert.equal(d6.status, 'changed');
  assert.match(d6.text, /New dated operator report since you last checked/);

  // 6. Out-of-order operator report date rejected
  const olderReport = {
    slug: 'caberfae-peaks', name: 'Caberfae Peaks',
    official: { status: 'OPEN_PER_OPERATOR', reportUpdatedAt: new Date(t0 - 7200e3).toISOString(), lifts: { open: 1, total: 5 } },
  };
  assert.equal(CizDelta.compareResortDelta(savedOpen, olderReport, now2h), null);

  // 7. Beyond 7 days
  const d7 = CizDelta.compareResortDelta(savedOpen, sameOpen, t0 + 8 * 864e5);
  assert.equal(d7.status, 'beyond');
  assert.match(d7.text, /more than 7 days ago/);

  // 8. Visit time vs cached snapshotAt: visiting 19m into a cached snapshot and reloading 12m later stays quiet (< 30m)
  const snapAt0 = new Date(t0).toISOString();
  const visitAt19m = new Date(t0 + 19 * 60e3).toISOString();
  const baseWithSnap = CizDelta.extractResortBaseline(sameOpen, t0, snapAt0);
  assert.equal(baseWithSnap.snapshotAt, snapAt0);
  const savedCached = { id: 'caberfae-peaks', savedAt: visitAt19m, lastCheckedAt: visitAt19m, baseline: baseWithSnap };
  assert.equal(CizDelta.compareResortDelta(savedCached, sameOpen, t0 + 31 * 60e3, { snapshotAt: new Date(t0 + 30 * 60e3).toISOString() }), null);
  // And an NWS report filed between snapshotAt (12:00) and visitAt (12:19) still counts on a later eligible visit (13:00)
  const snowBetweenSnapAndVisit = {
    ...sameOpen,
    weather: { report24: { reportedAt: new Date(t0 + 10 * 60e3).toISOString(), inches: 2.5, distanceMiles: 5 } },
  };
  const d8 = CizDelta.compareResortDelta(savedCached, snowBetweenSnapAndVisit, t0 + 60 * 60e3, { snapshotAt: new Date(t0 + 55 * 60e3).toISOString() });
  assert.equal(d8.status, 'changed');
  assert.match(d8.text, /2\.5 in\. of snow 5 mi away/);

  // Hard guard on forbidden words and banned browser APIs
  const memSrc = fs.readFileSync(path.join(root, 'public/assets/ciz-memory.js'), 'utf8');
  const delSrc = fs.readFileSync(path.join(root, 'public/assets/ciz-delta.js'), 'utf8');
  for (const s of [memSrc, delSrc]) {
    assert.doesNotThrow(() => new Function(s));
    assert.doesNotMatch(s, /\b(Notification|serviceWorker|PushManager|document\.cookie|fetch)\b/);
  }
  assert.doesNotMatch(delSrc, /\b(safe|guaranteed|passable|powder day)\b/i);
});
