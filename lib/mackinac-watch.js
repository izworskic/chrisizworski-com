'use strict';
// The 5-minute scheduled Mackinac Bridge Authority check (vercel.json cron -> /api/mackinac-watch?action=cron).
//
// It reads the Authority's condition report with a 25 s budget and records every completed attempt,
// failures included, for /api/mackinac, which uses that record as its primary source (see
// lib/mackinac-official-checks.js). It never infers status from weather and it sends nothing.
//
// Dec 2026: the background Web Push watch that used to live here ("Watch the bridge") was removed; there
// are no push notifications on these tools. The cron keeps its URL and schedule because the check
// record depends on it. Leftover push keys from the old watch are deleted on each run until Dec 21 2026.
const crypto = require('crypto');
const { stateReady, stateCommand } = require('./tool-state');
const { parseOfficialConditions } = require('./mackinac');
const checks = require('./mackinac-official-checks');

const OFFICIAL_URL = 'https://www.mackinacbridge.org/wp-json/wp/v2/pages/1439';
const KEY_LOCK = 'mackinac:watch:v2:cron-lock';
// Retired push-watch keys: the subscription index and the last notified level. Subscriptions themselves
// were written with a 48-hour expiry and lapse on their own. The cleanup stops after RETIRED_KEYS_UNTIL,
// so it is not dead work forever; this code and the date can be removed after that.
const RETIRED_KEYS = ['mackinac:watch:v2:index', 'mackinac:watch:v2:official'];
const RETIRED_KEYS_UNTIL = Date.parse('2026-12-21T00:00:00Z');

function ready(env = process.env) {
  return stateReady(env);
}
async function fetchOfficial(fetchImpl = fetch) {
  const response = await fetchImpl(OFFICIAL_URL, {
    headers: { accept: 'application/json', 'user-agent': 'MackinacBridgeLive/2.0 (+https://chrisizworski.com/mackinac-bridge-live/)' },
    cache: 'no-store',
    signal: AbortSignal.timeout(checks.CRON_READ_MS)
  });
  if (!response.ok) throw new Error('official report HTTP ' + response.status);
  return parseOfficialConditions(await response.json());
}
async function runCron(nowMs = Date.now(), deps = {}) {
  const env = deps.env || process.env;
  const commands = deps.command || ((cmd) => stateCommand(cmd, { env }));
  const getOfficial = deps.getOfficial || fetchOfficial;
  const clock = deps.clock || Date.now;
  if (!ready(env)) return { ok: false, code: 'unavailable' };
  const lock = crypto.randomBytes(16).toString('hex');
  if (await commands(['SET', KEY_LOCK, lock, 'NX', 'EX', 240]) !== 'OK') return { ok: true, state: 'already-running' };
  try {
    let official = null;
    let failure = null;
    try { official = await getOfficial(); } catch (err) {
      failure = /abort|timeout/i.test(String(err?.name) + String(err?.message)) ? 'timeout' : 'read-failed';
    }
    // Record the attempt, failures included. The visitor endpoint treats the newest record as the current
    // evidence, so a failed run ends verification instead of being invisible.
    const record = checks.checkRecord({ startedAt: nowMs, completedAt: clock(), status: official, failure });
    let recorded = true;
    await checks.recordCheck(commands, record).catch(() => { recorded = false; });
    if (nowMs < RETIRED_KEYS_UNTIL) await commands(['DEL', ...RETIRED_KEYS]).catch(() => {});
    return record.ok
      ? { ok: true, state: 'recorded', level: record.report.level, recorded }
      : { ok: true, state: 'official-unavailable', failure: record.failure, recorded };
  } finally {
    await commands(['RELEASE', KEY_LOCK, lock]).catch(() => {});
  }
}
module.exports = { ready, fetchOfficial, runCron, KEY_CHECKS: checks.KEY_CHECKS, RETIRED_KEYS, RETIRED_KEYS_UNTIL };
