'use strict';
// When may Mackinac Bridge Live say the current bridge status is verified? Fixtures only, never real
// bridge conditions.
const test = require('node:test');
const assert = require('node:assert/strict');
const checks = require('../lib/mackinac-official-checks');
const watch = require('../lib/mackinac-watch');
const { parseOfficialConditions } = require('../lib/mackinac');
const api = require('../api/mackinac');

const env = { TOOL_STATE_URL: 'https://fake-state.example', VERCEL_OIDC_TOKEN: 'unit-test', CRON_SECRET: 'unit-test-vapid-seed' };
const T0 = Date.parse('2026-12-07T20:00:00Z');
const MIN = 60_000;
const emptyReport = parseOfficialConditions('');
const report = (level, title, time) => ({
  available: true, level, title, updated_text: 'Monday, Dec 07 - ' + time, message: 'fixture', traffic_notes: [], wind_related: level !== 'open',
});
const ESCORT = report('escort', 'Wind Escort', '3:00 PM');
const OPEN = report('open', 'All Clear, Have a Pleasant Trip!', '3:05 PM');
const rec = (startMs, status, failure) => ({
  ...checks.checkRecord({ startedAt: startMs, completedAt: startMs + 9000, status, failure }), startedMs: startMs,
});
const decide = (args) => checks.decideOfficial({ emptyReport, ...args });

function fakeStore() {
  const values = new Map();
  const zsets = new Map();
  const zset = key => { if (!zsets.has(key)) zsets.set(key, new Map()); return zsets.get(key); };
  const bound = raw => {
    const text = String(raw);
    if (text === '+inf') return { v: Infinity, ex: false };
    if (text === '-inf') return { v: -Infinity, ex: false };
    return text.startsWith('(') ? { v: Number(text.slice(1)), ex: true } : { v: Number(text), ex: false };
  };
  const inRange = (s, lo, hi) => (lo.ex ? s > lo.v : s >= lo.v) && (hi.ex ? s < hi.v : s <= hi.v);
  let down = false;
  const command = async ([op, key, ...args]) => {
    if (down) throw new Error('Private tool state failed (503)');
    if (op === 'SET') { if (args.includes('NX') && values.has(key)) return null; values.set(key, args[0]); return 'OK'; }
    if (op === 'GET') return values.get(key) || null;
    if (op === 'DEL') { values.delete(key); return 1; }
    if (op === 'ZADD') { zset(key).set(args[1], Number(args[0])); return 1; }
    if (op === 'ZREM') { zset(key).delete(args[0]); return 1; }
    if (op === 'ZREMRANGEBYSCORE') { const lo = bound(args[0]), hi = bound(args[1]); for (const [m, s] of zset(key)) if (inRange(s, lo, hi)) zset(key).delete(m); return 1; }
    if (op === 'ZRANGEBYSCORE') { const lo = bound(args[0]), hi = bound(args[1]); return [...zset(key)].filter(([, s]) => inRange(s, lo, hi)).sort((a, b) => a[1] - b[1]).map(([m]) => m); }
    throw new Error('unknown op ' + op);
  };
  return { values, zsets, command, setDown(v) { down = v; } };
}

// One shared store: the 5-minute cron writes, the visitor endpoint reads. The endpoint's own direct read
// always times out here, as it does on slow Authority days.
function harness() {
  const store = fakeStore();
  const pushes = [];
  store.values.set('mackinac:watch:v2:subscription:w', JSON.stringify({
    id: 'w', subscription: { endpoint: 'https://fcm.googleapis.com/x' }, expiresAt: T0 + 47 * 3600 * 1000,
    alertCount: 0, alertDay: watch.dayInDetroit(T0), lastAlertLevel: null,
  }));
  store.zsets.set('mackinac:watch:v2:index', new Map([['w', T0 + 47 * 3600 * 1000]]));
  const cron = (at, getOfficial) => {
    store.values.delete('mackinac:watch:v2:cron-lock');
    return watch.runCron(at, { env, command: store.command, getOfficial, clock: () => at + 9000, send: async (_s, msg) => { pushes.push(msg); return { ok: true }; } });
  };
  const timeout = async () => { const e = new Error('The operation was aborted due to timeout'); e.name = 'TimeoutError'; throw e; };
  const visitor = (at, direct = { rest: timeout, html: timeout }) => {
    api.fetchOfficialConditions._resetLastGood();
    return api.fetchOfficialConditions({ ...direct, scheduled: now => checks.readChecks(store.command, now), hedgeMs: 1, nowMs: () => at });
  };
  return { store, pushes, cron, visitor, timeout };
}

test('freshness window is derived from the 5-minute cadence and the cron read budget', () => {
  assert.equal(checks.POLL_MS, 5 * MIN);
  assert.equal(checks.VERIFIED_MAX_AGE_MS, checks.POLL_MS + checks.CRON_READ_MS + checks.SCHEDULER_SLACK_MS);
  assert.equal(checks.VERIFIED_MAX_AGE_MS, 6 * MIN);
  const vercel = require('../vercel.json');
  assert.ok(vercel.crons.some(c => c.path === '/api/mackinac-watch?action=cron' && c.schedule === '*/5 * * * *'),
    'the window assumes this exact cadence; change both together');
  const page = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/assets/mackinac-bridge-live.js'), 'utf8');
  assert.match(page, /var VERIFY_MAX_AGE_MS = 6 \* 60_000;/, 'the page applies the same window');
});

test('verified only while the newest attempt succeeded and is inside the window; report time stays separate', () => {
  const at = T0 + 6 * MIN;
  const v = decide({ checks: [rec(T0, ESCORT)], nowMs: at });
  assert.equal(v.verification.state, 'verified');
  assert.equal(v.verification.source, 'scheduled');
  assert.equal(v.verification.checked_at, new Date(T0).toISOString());
  assert.equal(v.verification.fresh_until, new Date(T0 + 6 * MIN).toISOString());
  assert.equal(v.updated_text, 'Monday, Dec 07 - 3:00 PM', 'the Authority report time is carried unchanged');
  const late = decide({ checks: [rec(T0, ESCORT)], nowMs: at + 1 });
  assert.equal(late.verification.state, 'unconfirmed');
  assert.equal(late.verification.reason, 'check-too-old');
  assert.equal(late.retrieval, 'authority-last-good');
  assert.equal(late.read_at, new Date(T0).toISOString());
});

test('a newer failed attempt ends verification even though an older report succeeded', () => {
  const out = decide({ checks: [rec(T0, ESCORT), rec(T0 + 5 * MIN, null, 'timeout')], nowMs: T0 + 5 * MIN + 30_000 });
  assert.equal(out.verification.state, 'unconfirmed');
  assert.equal(out.verification.reason, 'latest-check-failed');
  assert.equal(out.verification.last_attempt_at, new Date(T0 + 5 * MIN).toISOString());
  assert.equal(out.verification.last_attempt_ok, false);
  assert.equal(out.title, 'Wind Escort', 'reference report only');
  assert.equal(out.retrieval, 'authority-last-good');
});

test('out of order: an older attempt that finishes and is written last cannot replace newer evidence', async () => {
  const store = fakeStore();
  // The 3:05 attempt failed fast; the 3:00 attempt was slow and its success is written afterwards.
  await checks.recordCheck(store.command, checks.checkRecord({ startedAt: T0 + 5 * MIN, completedAt: T0 + 5 * MIN + 2000, failure: 'read-failed' }));
  await checks.recordCheck(store.command, checks.checkRecord({ startedAt: T0, completedAt: T0 + 5 * MIN + 20_000, status: OPEN }));
  const list = await checks.readChecks(store.command, T0 + 6 * MIN);
  const out = decide({ checks: list, nowMs: T0 + 6 * MIN });
  assert.equal(out.verification.state, 'unconfirmed');
  assert.equal(out.verification.reason, 'latest-check-failed');
  // And the reverse: a newer success is not undone by an older failure written later.
  const store2 = fakeStore();
  await checks.recordCheck(store2.command, checks.checkRecord({ startedAt: T0 + 5 * MIN, completedAt: T0 + 5 * MIN + 9000, status: ESCORT }));
  await checks.recordCheck(store2.command, checks.checkRecord({ startedAt: T0, completedAt: T0 + 5 * MIN + 25_000, failure: 'timeout' }));
  const out2 = decide({ checks: await checks.readChecks(store2.command, T0 + 6 * MIN), nowMs: T0 + 6 * MIN });
  assert.equal(out2.verification.state, 'verified');
  assert.equal(out2.verification.checked_at, new Date(T0 + 5 * MIN).toISOString());
});

test('a successful direct check restores verification; a scheduled failure that started after it still wins', () => {
  const direct = { status: { ...OPEN, retrieval: 'authority-rest' }, startedMs: T0 + 7 * MIN };
  const restored = decide({ checks: [rec(T0 + 5 * MIN, null, 'timeout')], direct, nowMs: T0 + 7 * MIN + 8000 });
  assert.equal(restored.verification.state, 'verified');
  assert.equal(restored.verification.source, 'direct');
  assert.equal(restored.retrieval, 'authority-rest');
  const after = decide({ checks: [rec(T0 + 7 * MIN + 2000, null, 'timeout')], direct, nowMs: T0 + 7 * MIN + 8000 });
  assert.equal(after.verification.state, 'unconfirmed');
});

test('missed scheduled run: verification lapses one window after the last success, then the reference ages out', () => {
  const list = [rec(T0, ESCORT)]; // the 20:05 run never happened
  assert.equal(decide({ checks: list, nowMs: T0 + 5 * MIN + 59_000 }).verification.state, 'verified');
  const lapsed = decide({ checks: list, nowMs: T0 + 6 * MIN + 1000 });
  assert.equal(lapsed.verification.reason, 'check-too-old');
  assert.equal(lapsed.title, 'Wind Escort');
  const gone = decide({ checks: list, nowMs: T0 + 30 * MIN + 1 });
  assert.equal(gone.retrieval, 'unavailable');
  assert.equal(gone.available, false);
});

test('store unavailable: no evidence, never "nothing failed"; only a direct success can verify', () => {
  const none = decide({ checks: null, nowMs: T0 });
  assert.equal(none.verification.state, 'unconfirmed');
  assert.equal(none.verification.reason, 'store-unavailable');
  assert.equal(none.retrieval, 'unavailable');
  const withMemory = decide({ checks: null, memory: { status: ESCORT, readMs: T0 - 2 * MIN }, nowMs: T0 });
  assert.equal(withMemory.verification.state, 'unconfirmed', 'instance memory is reference only');
  assert.equal(withMemory.retrieval, 'authority-last-good');
  const direct = decide({ checks: null, direct: { status: ESCORT, startedMs: T0 }, nowMs: T0 + 5000 });
  assert.equal(direct.verification.state, 'verified');
});

test('invalid evidence never verifies: future timestamps, undated or unknown reports, malformed records', () => {
  assert.equal(checks.parseRecord(JSON.stringify(checks.checkRecord({ startedAt: T0 + 5 * MIN, completedAt: T0 + 5 * MIN, status: ESCORT })), T0), null);
  assert.equal(checks.parseRecord('not json', T0), null);
  assert.equal(checks.parseRecord(JSON.stringify({ v: 1, startedAt: new Date(T0).toISOString(), ok: true, report: { ...ESCORT, updated_text: null } }), T0 + MIN), null);
  assert.equal(checks.checkRecord({ startedAt: T0, completedAt: T0, status: { ...ESCORT, level: 'unknown' } }).ok, false);
  assert.equal(checks.checkRecord({ startedAt: T0, completedAt: T0, status: { ...ESCORT, updated_text: '' } }).ok, false);
});

test('when the record already verifies, the visitor endpoint stops its own slow read and answers at once', async () => {
  const store = fakeStore();
  await checks.recordCheck(store.command, checks.checkRecord({ startedAt: T0, completedAt: T0 + 9000, status: ESCORT }));
  let restSignal = null; let htmlStarted = false;
  const started = Date.now();
  const out = await api.fetchOfficialConditions({
    rest: signal => { restSignal = signal; return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))); },
    html: async () => { htmlStarted = true; throw new Error('no'); },
    scheduled: now => checks.readChecks(store.command, now), hedgeMs: 50, nowMs: () => T0 + 2 * MIN,
  });
  assert.ok(Date.now() - started < 40, 'answered without waiting for the hedge or the direct read');
  assert.equal(out.verification.state, 'verified');
  assert.equal(out.verification.source, 'scheduled');
  assert.equal(out.retrieval, 'authority-scheduled');
  assert.equal(restSignal.aborted, true);
  await new Promise(r => setTimeout(r, 80));
  assert.equal(htmlStarted, false, 'the hedged HTML read never starts');
});

test('sequence: verified restriction, failed check, expired report, fresh verified reopening; one alert', async () => {
  const h = harness();
  h.store.values.set('mackinac:watch:v2:official', JSON.stringify({ level: 'escort' }));
  // 1. Verified restriction.
  await h.cron(T0, async () => ESCORT);
  let v = await h.visitor(T0 + MIN);
  assert.equal(v.verification.state, 'verified');
  assert.equal(v.level, 'escort');
  // 2. The next check fails. Visitors get "unconfirmed" with the 3:00 report for reference only.
  let c = await h.cron(T0 + 5 * MIN, h.timeout);
  assert.equal(c.state, 'official-unavailable');
  v = await h.visitor(T0 + 5 * MIN + 40_000);
  assert.equal(v.verification.state, 'unconfirmed');
  assert.equal(v.verification.reason, 'latest-check-failed');
  assert.equal(v.retrieval, 'authority-last-good');
  assert.equal(v.read_at, new Date(T0).toISOString());
  // 3. Every check fails for over 30 minutes: the reference expires.
  for (let m = 10; m <= 35; m += 5) await h.cron(T0 + m * MIN, h.timeout);
  v = await h.visitor(T0 + 36 * MIN);
  assert.equal(v.verification.reason, 'latest-check-failed');
  assert.equal(v.retrieval, 'unavailable');
  assert.equal(v.available, false);
  assert.equal(h.pushes.length, 0, 'failed checks never alert');
  assert.equal(JSON.parse(h.store.values.get('mackinac:watch:v2:official')).level, 'escort', 'failed checks never change state');
  // 4. A fresh successful check reads a reopening: verified, one alert.
  c = await h.cron(T0 + 40 * MIN, async () => OPEN);
  assert.equal(c.state, 'transition');
  v = await h.visitor(T0 + 41 * MIN);
  assert.equal(v.verification.state, 'verified');
  assert.equal(v.level, 'open');
  await h.cron(T0 + 45 * MIN, async () => OPEN);
  assert.equal(h.pushes.length, 1);
  assert.match(h.pushes[0], /reopened/);
});

test('sequence with a saved "open" report: the reference never alerts or changes state; the real reopening alerts once', async () => {
  const h = harness();
  h.store.values.set('mackinac:watch:v2:official', JSON.stringify({ level: 'escort' }));
  await h.cron(T0, async () => ESCORT);
  assert.equal((await h.visitor(T0 + MIN)).verification.state, 'verified');
  // An open report is held only as this instance's reference (for example from a read the visitor saw
  // before the restriction): it is newer than nothing the record knows, and still never verifies.
  await h.cron(T0 + 5 * MIN, h.timeout);
  api.fetchOfficialConditions._resetLastGood();
  const v = await api.fetchOfficialConditions({
    rest: h.timeout, html: h.timeout, hedgeMs: 1, nowMs: () => T0 + 6 * MIN,
    scheduled: async () => { throw new Error('store down'); },
  });
  assert.equal(v.verification.state, 'unconfirmed');
  assert.equal(h.pushes.length, 0);
  // Fresh verified reopening, then repeats: exactly one alert.
  await h.cron(T0 + 10 * MIN, async () => OPEN);
  await h.cron(T0 + 15 * MIN, async () => OPEN);
  await h.cron(T0 + 20 * MIN, h.timeout);
  await h.cron(T0 + 25 * MIN, async () => OPEN);
  assert.equal(h.pushes.length, 1);
});

test('unavailable store during a cron run: the visitor answer is unconfirmed, not verified from old data', async () => {
  const h = harness();
  await h.cron(T0, async () => ESCORT);
  h.store.setDown(true);
  const v = await h.visitor(T0 + 2 * MIN);
  assert.equal(v.verification.state, 'unconfirmed');
  assert.equal(v.verification.reason, 'store-unavailable');
  h.store.setDown(false);
  assert.equal((await h.visitor(T0 + 3 * MIN)).verification.state, 'verified');
});
