#!/usr/bin/env node
// The repository gate. Same steps as before, same strictness, two changes in how it reports:
//
//   1. It runs EVERY step and lists every failure at the end, instead of stopping at the first
//      one. The old `a && b && c && ...` chain meant an agent fixed one failure, reran, found the
//      next, and so on; the gate looked like a moving target ("multiple issues") when it was really
//      a fixed list. Exit code is still non-zero if anything failed.
//
//   2. It refuses to call a shallow clone green. The freshness step derives dates from git
//      history and is meaningless on a shallow clone (hundreds of false mismatches). The gate
//      tries `git fetch --unshallow` first; if the clone is still shallow it skips freshness, says
//      so, and exits non-zero as INCOMPLETE. CI checks out full history, so it is unaffected.
//
//   3. Owner decision 2026-12-13 (merge gates): only the steps in BLOCKING_STEPS can fail the gate.
//      Every other benchmark/audit step and the freshness stamp check still runs and is printed in
//      an ADVISORY section, but does not hold a merge. Add --strict to make advisory steps block too.
//
// Usage: npm run verify:all            (what CI runs)
//        npm run verify:all -- --fail-fast   (old behaviour, stop at first failure)
//        npm run verify:all -- --strict      (advisory failures also fail the gate)
//
// The step list is the "verify:all" script in package.json. Do not remove a step, or move it from
// blocking to advisory (scripts/verify-gate-policy.mjs), to make a branch pass: fix the code, or fix the assertion in a commit whose message says so (AGENTS.md §6c).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isAdvisoryStep } from './verify-gate-policy.mjs';

const root = path.resolve(import.meta.dirname, '..');
const FAIL_FAST = process.argv.includes('--fail-fast');
const STRICT = process.argv.includes('--strict');

// Which steps can fail the gate lives in scripts/verify-gate-policy.mjs (owner decision 2026-12-13).

function spawnNpm(args, options) {
  const cli = process.env.npm_execpath
    || path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  if (fs.existsSync(cli)) {
    return spawnSync(process.execPath, [cli, ...args], options);
  }
  if (process.platform === 'win32') {
    return spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm.cmd', ...args], options);
  }
  return spawnSync('npm', args, options);
}

// The step list lives in package.json ("verify:all": "node scripts/verify-all.mjs test verify ...")
// so that each benchmark's own "am I still in the gate?" guard keeps working, and so an agent
// reading package.json still sees the whole gate. A token starting with "--" is an argument to the
// step before it. Add a step by adding it there, not here.
const STEPS = [];
for (const tok of process.argv.slice(2)) {
  if (tok === '--fail-fast' || tok === '--strict') continue;
  if (tok.startsWith('--')) STEPS[STEPS.length - 1].push(tok);
  else STEPS.push([tok]);
}
if (!STEPS.length) {
  console.error('verify-all: no steps given. Run it via `npm run verify:all`.');
  process.exit(2);
}
for (const s of STEPS) if (s[0] === 'freshness') s.push({ needsHistory: true });

// Show what failed, not the last 25 lines of a 6,000-line TAP log: for node --test output pull
// each "not ok" with its location/assertion block; otherwise fall back to the tail.
function excerpt(out) {
  const lines = out.split('\n');
  const picked = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*not ok /.test(lines[i])) {
      picked.push(lines[i]);
      for (let j = i + 1; j < Math.min(lines.length, i + 40); j++) {
        if (/^\s*(ok|not ok|# Subtest) /.test(lines[j]) || /^\s*\.\.\.\s*$/.test(lines[j])) break;
        if (/location:|error:|The expression|expected|actual|operator|^\s{6,}\S/.test(lines[j])) picked.push(lines[j]);
      }
      picked.push('');
    }
  }
  if (picked.length) return picked.join('\n').trim();
  return lines.filter((l) => l.trim()).slice(-25).join('\n');
}

function git(args) {
  return spawnSync('git', args, { cwd: root, encoding: 'utf8' });
}

function isShallow() {
  return git(['rev-parse', '--is-shallow-repository']).stdout.trim() === 'true';
}

let shallow = isShallow();
if (shallow) {
  console.log('Shallow clone detected; fetching full history so freshness can be checked...');
  git(['fetch', '--unshallow', '--quiet']);
  shallow = isShallow();
  if (shallow) console.log('  could not unshallow (no network or no remote). Freshness will be skipped.\n');
}

const failures = [];
const advisoryFailures = [];
let skippedFreshness = false;
const started = Date.now();

for (const step of STEPS) {
  const opts = typeof step[step.length - 1] === 'object' ? step[step.length - 1] : {};
  const parts = step.filter((p) => typeof p === 'string');
  const [script, ...extra] = parts;
  const label = parts.join(' ');

  if (opts.needsHistory && shallow) {
    skippedFreshness = true;
    console.log(`SKIP  ${label}  (shallow clone; CI will run it with full history)`);
    continue;
  }

  const args = ['run', script, ...(extra.length ? ['--', ...extra] : [])];
  const t = Date.now();
  const r = spawnNpm(args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const secs = ((Date.now() - t) / 1000).toFixed(1);
  if (r.status === 0) {
    console.log(`ok    ${label}  (${secs}s)`);
  } else {
    const out = `${r.stdout || ''}${r.stderr || ''}${r.error ? `\n${r.error.message}` : ''}`;
    if (!STRICT && isAdvisoryStep(script)) {
      advisoryFailures.push({ label, tail: excerpt(out) });
      console.log(`WARN  ${label}  (${secs}s, advisory)`);
      continue;
    }
    failures.push({ label, tail: excerpt(out) });
    console.log(`FAIL  ${label}  (${secs}s)`);
    if (FAIL_FAST) break;
  }
}

const total = ((Date.now() - started) / 1000).toFixed(0);
console.log(`\n${'='.repeat(78)}`);
if (failures.length) {
  console.log(`REPOSITORY GATE: ${failures.length} of ${STEPS.length} steps failed (${total}s). All failures:\n`);
  for (const f of failures) {
    console.log(`--- ${f.label} ---`);
    console.log(f.tail.replace(/^/gm, '    '));
    console.log();
  }
  console.log('Fix the code, or fix an assertion in a commit whose message says why. Do not skip a step.');
}
if (advisoryFailures.length) {
  console.log(`ADVISORY: ${advisoryFailures.length} non-blocking step(s) failed. Fix them when convenient; they do not hold a merge.\n`);
  for (const f of advisoryFailures) {
    console.log(`--- ${f.label} (advisory) ---`);
    console.log(f.tail.replace(/^/gm, '    '));
    console.log();
  }
}
const freshnessBlocks = skippedFreshness && (STRICT || !isAdvisoryStep('freshness'));
if (skippedFreshness) {
  console.log(`REPOSITORY GATE: freshness was not checked (shallow clone)${freshnessBlocks ? ', so the gate is INCOMPLETE' : '; it is advisory'}. Run \`git fetch --unshallow\` and rerun, or let CI decide.`);
}
if (!failures.length && !freshnessBlocks) {
  console.log(`REPOSITORY GATE: passed. ${STEPS.length - advisoryFailures.length} of ${STEPS.length} steps ok, ${advisoryFailures.length} advisory warning(s) (${total}s).`);
}
process.exit(failures.length || freshnessBlocks ? 1 : 0);
