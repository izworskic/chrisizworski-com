'use strict';
// The 5-minute scheduled Authority check, and the removal of the background Web Push watch (Dec 2026:
// no push notifications on these tools). Fixtures only, never real bridge conditions.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const watch = require('../lib/mackinac-watch');
const checks = require('../lib/mackinac-official-checks');

const env = { TOOL_STATE_URL: 'https://fake-state.example', VERCEL_OIDC_TOKEN: 'unit-test' };
const NOW = Date.parse('2026-10-11T14:00:00Z');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// Key-aware fake of the tool-state store, including the lock's compare-and-delete RELEASE.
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
  const inRange = (score, lo, hi) => (lo.ex ? score > lo.v : score >= lo.v) && (hi.ex ? score < hi.v : score <= hi.v);
  const log = [];
  const command = async ([op, key, ...args]) => {
    log.push(op);
    if (op === 'SET') {
      if (args.includes('NX') && values.has(key)) return null;
      values.set(key, args[0]); return 'OK';
    }
    if (op === 'GET') return values.get(key) || null;
    if (op === 'DEL') { let n = 0; for (const k of [key, ...args]) { if (values.delete(k)) n++; if (zsets.delete(k)) n++; } return n; }
    if (op === 'RELEASE') { if (values.get(key) === args[0]) { values.delete(key); return 1; } return 0; }
    if (op === 'ZADD') { zset(key).set(args[1], Number(args[0])); return 1; }
    if (op === 'ZREMRANGEBYSCORE') {
      const lo = bound(args[0]), hi = bound(args[1]);
      for (const [m, score] of zset(key)) if (inRange(score, lo, hi)) zset(key).delete(m); return 1;
    }
    if (op === 'ZRANGEBYSCORE') {
      const lo = bound(args[0]), hi = bound(args[1]);
      return [...zset(key)].filter(([, score]) => inRange(score, lo, hi)).sort((a, b) => a[1] - b[1]).map(([m]) => m);
    }
    throw Error('Unknown store command: ' + op);
  };
  return { values, zsets, command, log };
}
const good = { level: 'escort', available: true, title: 'Wind Escort', updated_text: 'Monday, Dec 07 - 7:20 AM', message: 'm' };

test('the scheduled check needs only the state store, not push keys', () => {
  assert.equal(watch.ready({}), false);
  assert.equal(watch.ready(env), true);
});

test('cron records every completed attempt, failures included, and never lets an unusable report count', async () => {
  const db = fakeStore();
  const run = (at, getOfficial) => watch.runCron(at, { env, command: db.command, getOfficial, clock: () => at + 9000 });
  assert.deepEqual(await run(NOW, async () => good), { ok: true, state: 'recorded', level: 'escort', recorded: true });
  await run(NOW + 300000, async () => { const e = new Error('The operation was aborted due to timeout'); e.name = 'TimeoutError'; throw e; });
  await run(NOW + 600000, async () => ({ ...good, updated_text: '' }));
  const out = await run(NOW + 900000, async () => { throw new Error('ECONNRESET'); });
  assert.deepEqual(out, { ok: true, state: 'official-unavailable', failure: 'read-failed', recorded: true });
  const recorded = await checks.readChecks(db.command, NOW + 900000);
  assert.deepEqual(recorded.map(r => [r.startedAt, r.ok, r.failure]), [
    [new Date(NOW).toISOString(), true, null],
    [new Date(NOW + 300000).toISOString(), false, 'timeout'],
    [new Date(NOW + 600000).toISOString(), false, 'unrecognized-report'],
    [new Date(NOW + 900000).toISOString(), false, 'read-failed'],
  ]);
  assert.equal(recorded[0].completedAt, new Date(NOW + 9000).toISOString());
  assert.equal(recorded[0].report.title, 'Wind Escort');
  // Records older than two hours are pruned on the next write.
  await run(NOW + 3 * 3600000, async () => good);
  assert.equal(db.zsets.get(checks.KEY_CHECKS).size, 1);
  // The lock is released after every run, so the next scheduled run is never blocked.
  assert.equal(db.values.has('mackinac:watch:v2:cron-lock'), false);
});

test('cron sends nothing and clears the retired push-watch keys', async () => {
  const db = fakeStore();
  db.values.set('mackinac:watch:v2:official', JSON.stringify({ level: 'escort' }));
  db.zsets.set('mackinac:watch:v2:index', new Map([['old-watch', NOW + 3600000]]));
  const out = await watch.runCron(NOW, { env, command: db.command, getOfficial: async () => ({ ...good, level: 'open', title: 'All Clear' }), clock: () => NOW });
  assert.equal(out.state, 'recorded');
  assert.equal(out.level, 'open');
  assert.equal('notifications' in out, false);
  assert.equal(db.values.has('mackinac:watch:v2:official'), false);
  assert.equal(db.zsets.has('mackinac:watch:v2:index'), false);
  assert.deepEqual(watch.RETIRED_KEYS, ['mackinac:watch:v2:index', 'mackinac:watch:v2:official']);
  const src = read('lib/mackinac-watch.js');
  assert.doesNotMatch(src, /webPush|sendPush|vapidJwt|deriveVapidKeys|createWatch|encryptPushPayload/, 'no push code remains in the cron');
});

test('the retired-key cleanup stops after its end date', async () => {
  const db = fakeStore();
  const after = watch.RETIRED_KEYS_UNTIL;
  await watch.runCron(after, { env, command: db.command, getOfficial: async () => good, clock: () => after });
  assert.equal(db.log.includes('DEL'), false);
  assert.equal(watch.RETIRED_KEYS_UNTIL, Date.parse('2026-12-21T00:00:00Z'));
});

test('a failing cleanup changes nothing; a failed record write still releases the lock', async () => {
  const db = fakeStore();
  const delFails = async cmd => { if (cmd[0] === 'DEL') throw new Error('store hiccup'); return db.command(cmd); };
  assert.deepEqual(await watch.runCron(NOW, { env, command: delFails, getOfficial: async () => good, clock: () => NOW }),
    { ok: true, state: 'recorded', level: 'escort', recorded: true });
  assert.equal(db.values.has('mackinac:watch:v2:cron-lock'), false);
});

test('a store write failure is reported, and a second run waits for the lock', async () => {
  const db = fakeStore();
  const command = async cmd => { if (cmd[0] === 'ZADD') throw new Error('store down'); return db.command(cmd); };
  const out = await watch.runCron(NOW, { env, command, getOfficial: async () => good, clock: () => NOW });
  assert.equal(out.recorded, false);
  assert.equal(db.values.has('mackinac:watch:v2:cron-lock'), false, 'the lock is released even when the record write fails');
  db.values.set('mackinac:watch:v2:cron-lock', 'someone-else');
  assert.deepEqual(await watch.runCron(NOW, { env, command: db.command, getOfficial: async () => good }), { ok: true, state: 'already-running' });
});

test('cron reads the Authority with a 25 second budget (it has 60 s; visitors have 10 s)', () => {
  assert.match(read('lib/mackinac-watch.js'), /signal: AbortSignal\.timeout\(checks\.CRON_READ_MS\)/);
  assert.equal(checks.CRON_READ_MS, 25000);
  const config = JSON.parse(read('vercel.json'));
  assert.ok(config.crons.some(x => x.path === '/api/mackinac-watch?action=cron' && x.schedule === '*/5 * * * *'));
  assert.equal(config.functions['api/mackinac-watch.js'].maxDuration, 60);
});

function recorder() {
  return { statusCode: 200, headers: {}, body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return b; } };
}
test('former push actions answer 410 Gone; the cron still needs its secret', async () => {
  const handler = require('../api/mackinac-watch');
  for (const action of ['vapid-key', 'subscribe', 'unsubscribe', 'status']) {
    const res = recorder();
    await handler({ method: action === 'vapid-key' ? 'GET' : 'POST', query: { action }, headers: {} }, res);
    assert.equal(res.statusCode, 410, action);
    assert.equal(res.body.code, 'push-watch-removed');
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow');
  }
  const res = recorder();
  await handler({ method: 'GET', query: { action: 'cron' }, headers: { authorization: 'Bearer wrong' } }, res);
  assert.equal(res.statusCode, 401);
});

test('the page keeps its live features and page alerts, with no background push left', () => {
  const page = read('public/mackinac-bridge-live/index.html');
  const js = read('public/assets/mackinac-bridge-live.js');
  const v2 = read('public/assets/mackinac-bridge-v2.js');
  for (const id of ['statusCard', 'vehicleCheckerResult', 'tollEstimate', 'cameraImage', 'radarImage', 'forecastTrack', 'bridge-walk', 'bridgeRiskStrip', 'alertButton']) {
    assert.ok(page.includes('id="' + id + '"'), id + ' missing');
  }
  assert.ok(!page.includes('id="bridgeWatchButton"') && !page.includes('id="bridgeWatchExplainer"'));
  assert.doesNotMatch(page, /Web Push|Watch the bridge|background push/i);
  assert.match(page, /There are no background or push notifications\./);
  assert.match(js, /mackinac:official-data/);
  assert.doesNotMatch(js, /mackinac:watch:v2:local/, 'page alerts no longer defer to a background watch');
  assert.match(page, /Not a prediction/);
  assert.match(v2, /wind >= 65/);
  assert.doesNotMatch(v2, /pushManager\.subscribe|serviceWorker\.register|vapid/i);
  assert.match(v2, /function retireOldWatch\(\)/);
  assert.match(v2, /if \(!ownScope \|\| !ownScript\) return;/, 'cleanup only touches the retired bridge worker');
  assert.equal((js.match(/new Notification\(/g) || []).length, 1, 'one constructor call, inside the guarded helper');
  assert.match(js, /function showPageNotification\(title, body\) \{\n\s*try \{\n\s*new Notification\(title/);
  for (const link of ['border', 'fall-color', 'aurora']) assert.match(page, new RegExp('data-bridge-v2-link="' + link + '"'));
});

test('the old service worker only removes itself and never shows a notification', () => {
  const sw = read('public/mackinac-bridge-sw.js');
  assert.match(sw, /registration\.unregister\(\)/);
  assert.match(sw, /subscription\.unsubscribe\(\)/);
  assert.doesNotMatch(sw, /showNotification|addEventListener\('push'/);
});
