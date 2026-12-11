'use strict';
// The outlook builder must fall back to an older ECMWF run when a mirror errors on the newest one
// (Dec 11 2026: AWS answered HTTP 503 for a run not yet published and the job crashed), and must
// fail the job only when no run could be built because of such errors.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const hasNumpy = spawnSync('python3', ['-c', 'import numpy'], { encoding: 'utf8' }).status === 0;

function fakeReader(behaviour) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecmwf-reader-'));
  fs.writeFileSync(path.join(dir, 'ecmwf_open_data.py'), `
import datetime as dt
class NotPublished(Exception):
    pass
RUNS = [dt.datetime(2026, 12, 11, 0, tzinfo=dt.timezone.utc), dt.datetime(2026, 12, 10, 12, tzinfo=dt.timezone.utc)]
BEHAVIOUR = ${JSON.stringify(behaviour)}
def recent_long_runs(now, count=4):
    return RUNS
def fetch_ens_messages(run, step, wanted, mirrors=None):
    kind = BEHAVIOUR[RUNS.index(run)]
    if kind == "error":
        raise RuntimeError("aws: HTTP 503")
    raise NotPublished(f"{run:%Y-%m-%d %H}z +{step}h is not published yet")
`);
  return dir;
}
function run(behaviour) {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ecmwf-out-')), 'o.json.gz');
  return spawnSync('python3', [path.join(ROOT, 'scripts/build-ecmwf-snow-outlook.py'), out, '--reader', fakeReader(behaviour), '--now', '2026-12-11T01:15:00Z'], { encoding: 'utf8' });
}

test('a mirror error on the newest run falls through to the older run instead of crashing', { skip: !hasNumpy && 'numpy not installed' }, () => {
  const r = run(['error', 'missing']);
  assert.doesNotMatch(r.stderr, /Traceback/);
  assert.match(r.stdout, /"status": "run_error", "run": "2026-12-11T00:00:00\+00:00"/);
  assert.match(r.stdout, /"status": "not_published", "run": "2026-12-10T12:00:00\+00:00"/);
  assert.equal(r.status, 1, 'no run built because of an error: the job must fail visibly');
});

test('nothing published yet stays a quiet success', { skip: !hasNumpy && 'numpy not installed' }, () => {
  const r = run(['missing', 'missing']);
  assert.doesNotMatch(r.stderr, /Traceback/);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /"status": "not_published", "run_errors": 0/);
});

test('the outlook job runs every 3 hours so a skipped GitHub run is covered', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/ecmwf-snow-outlook.yml'), 'utf8');
  assert.match(wf, /cron: "23 \*\/3 \* 11,12,1,2,3,4 \*"/);
  assert.match(wf, /shell: bash/);
});
