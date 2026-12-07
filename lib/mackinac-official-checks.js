'use strict';
// Record of the scheduled Mackinac Bridge Authority checks, and the one rule that decides whether the
// tool may say the current bridge status is verified.
//
// Dec 7 2026: the Authority's site often takes 9 to 18 s to answer. The visitor endpoint has a 10 s
// limit and lost about half its reads, while the 5-minute cron (60 s limit, 25 s read) succeeded on
// most runs. The cron used to keep only its last good report, so a failed run was invisible and a
// 25-minute-old report could still be shown. Now every completed cron attempt is recorded, failures
// included, and the newest attempt decides.
//
// Each attempt is a member of one ordered set, scored by the time the attempt started. Nothing ever
// overwrites an earlier record, so an attempt that finishes late cannot replace newer evidence: the
// reader always takes the attempt that started last.

const KEY_CHECKS = 'mackinac:official:checks:v1';

// Freshness window, tied to the poll cadence in vercel.json ("*/5 * * * *") and the cron's read budget.
// A success stays verified until the next scheduled attempt should have finished, plus slack for the
// scheduler. One missed or failed run therefore ends verification about a minute after the next run was
// due; it never stretches it.
const POLL_MS = 5 * 60_000;
const CRON_READ_MS = 25_000;
const SCHEDULER_SLACK_MS = 35_000;
const VERIFIED_MAX_AGE_MS = POLL_MS + CRON_READ_MS + SCHEDULER_SLACK_MS; // 6 minutes

// A dated earlier report may be shown as reference, never as the current status, for this long.
const REFERENCE_MAX_AGE_MS = 30 * 60_000;
// Records are pruned after this; the reader only ever looks back REFERENCE_MAX_AGE_MS.
const KEEP_MS = 2 * 60 * 60_000;
// Clock tolerance for timestamps written by another instance.
const FUTURE_TOLERANCE_MS = 60_000;

// A valid official report: the Authority's own heading classified to a known level, with its date line.
function usableReport(status) {
  return Boolean(status && status.available && status.level && status.level !== 'unknown' &&
    status.updated_text && !/could not be read/i.test(status.message || ''));
}

// The whole record is the sorted-set member, and tool_state.scores indexes members in a btree, whose
// row limit is about 2.7 KB. Real Authority messages run under 1 KB; anything longer is shortened here
// and flagged, so the page can send readers to the full report instead of silently cutting it.
const MESSAGE_MAX = 1200;
const NOTE_MAX = 200;
function compactReport(status) {
  const message = String(status.message || '');
  const notes = (status.traffic_notes || []).map(String);
  const shortened = message.length > MESSAGE_MAX || notes.length > 3 || notes.some(note => note.length > NOTE_MAX);
  return {
    ...status,
    title: String(status.title || '').slice(0, 200),
    message: message.length > MESSAGE_MAX ? message.slice(0, MESSAGE_MAX).trimEnd() + '...' : message,
    traffic_notes: notes.slice(0, 3).map(note => note.length > NOTE_MAX ? note.slice(0, NOTE_MAX).trimEnd() + '...' : note),
    ...(shortened ? { shortened: true } : {}),
  };
}

function checkRecord({ startedAt, completedAt, status = null, failure = null }) {
  const ok = usableReport(status);
  return {
    v: 1,
    startedAt: new Date(startedAt).toISOString(),
    completedAt: new Date(completedAt).toISOString(),
    ok,
    report: ok ? compactReport(status) : null,
    failure: ok ? null : String(failure || 'unrecognized-report').slice(0, 120),
  };
}

// Throws only if the attempt itself could not be written. A failed prune is retried on the next run.
async function recordCheck(command, record) {
  const score = Date.parse(record.startedAt);
  await command(['ZADD', KEY_CHECKS, score, JSON.stringify(record)]);
  await command(['ZREMRANGEBYSCORE', KEY_CHECKS, '-inf', '(' + (score - KEEP_MS)]).catch(() => {});
}

function parseRecord(raw, nowMs) {
  let record;
  try { record = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
  const startedMs = Date.parse(record?.startedAt);
  if (!record || record.v !== 1 || !Number.isFinite(startedMs) || startedMs > nowMs + FUTURE_TOLERANCE_MS) return null;
  if (record.ok && !usableReport(record.report)) return null;
  return { ...record, startedMs };
}

// Returns the recent attempts, oldest first. Throws when the store cannot be read: callers must treat
// that as "no evidence", never as "nothing failed".
async function readChecks(command, nowMs) {
  const raw = await command(['ZRANGEBYSCORE', KEY_CHECKS, '(' + (nowMs - REFERENCE_MAX_AGE_MS), '+inf']);
  if (!Array.isArray(raw)) throw new Error('check record unreadable');
  return raw.map(item => parseRecord(item, nowMs)).filter(Boolean).sort((a, b) => a.startedMs - b.startedMs);
}

const iso = ms => new Date(ms).toISOString();

// Decide what the visitor sees.
//   checks          recent scheduled attempts from readChecks, or null when the store was unavailable
//   direct          { status, startedMs } for a successful direct read by this request, else null.
//                   A visitor's own timed-out read is not recorded as evidence: it ran on a 10 s budget
//                   and says nothing the 25 s scheduled check does not.
//   memory          { status, readMs } from this instance's earlier direct read: reference only, it can
//                   never verify on its own.
function decideOfficial({ checks, direct = null, memory = null, nowMs, emptyReport }) {
  const attempts = (checks || []).slice();
  if (direct && usableReport(direct.status)) {
    attempts.push({ ok: true, report: direct.status, startedMs: direct.startedMs, source: 'direct' });
  }
  attempts.sort((a, b) => a.startedMs - b.startedMs);
  const latest = attempts[attempts.length - 1] || null;
  const age = latest ? nowMs - latest.startedMs : Infinity;

  if (latest && latest.ok && age <= VERIFIED_MAX_AGE_MS && latest.startedMs <= nowMs + FUTURE_TOLERANCE_MS) {
    const source = latest.source === 'direct' ? 'direct' : 'scheduled';
    return {
      ...latest.report,
      retrieval: source === 'direct' ? latest.report.retrieval || 'authority-direct' : 'authority-scheduled',
      verification: {
        state: 'verified',
        source,
        checked_at: iso(latest.startedMs),
        fresh_until: iso(latest.startedMs + VERIFIED_MAX_AGE_MS),
      },
    };
  }

  let reason;
  if (!checks && !direct) reason = 'store-unavailable';
  else if (!latest) reason = 'no-recent-check';
  else if (!latest.ok) reason = 'latest-check-failed';
  else reason = 'check-too-old';

  const verification = {
    state: 'unconfirmed',
    reason,
    last_attempt_at: latest ? iso(latest.startedMs) : null,
    last_attempt_ok: latest ? Boolean(latest.ok) : null,
  };

  // Reference report: the newest successful read still young enough to show with its date.
  const references = attempts.filter(a => a.ok).map(a => ({ report: a.report, readMs: a.startedMs }));
  if (memory && usableReport(memory.status)) references.push({ report: memory.status, readMs: memory.readMs });
  const reference = references
    .filter(r => nowMs - r.readMs <= REFERENCE_MAX_AGE_MS && r.readMs <= nowMs + FUTURE_TOLERANCE_MS)
    .sort((a, b) => b.readMs - a.readMs)[0];
  if (reference) {
    return { ...reference.report, retrieval: 'authority-last-good', read_at: iso(reference.readMs), verification };
  }
  return { ...emptyReport, retrieval: 'unavailable', verification };
}

module.exports = {
  KEY_CHECKS, POLL_MS, CRON_READ_MS, SCHEDULER_SLACK_MS, VERIFIED_MAX_AGE_MS, REFERENCE_MAX_AGE_MS, KEEP_MS,
  usableReport, checkRecord, recordCheck, readChecks, parseRecord, decideOfficial,
};
