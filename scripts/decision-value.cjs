'use strict';
// Offline comparison of labelled tasks. No network, personal data or release authority.
// See docs/DECISION_VALUE.md. Expected answers must be set before observing the candidate.
const assert = require('node:assert/strict');
const label = x => typeof x === 'string' && x.trim() !== '';
const dictionary = x => x && typeof x === 'object' && !Array.isArray(x);

function compare(cases) {
  assert.ok(Array.isArray(cases) && cases.length, 'Provide paired cases');
  const seen = new Set(), inputs = new Set();
  const wins = [], losses = [], errors = [], missing = [];
  let before = 0, after = 0, uncertain = 0;
  const signalNames = Object.keys(cases[0]?.signals ?? {}).sort();
  const alternatives = Object.keys(cases[0]?.baseline ?? {}).sort();
  assert.ok(signalNames.length && alternatives.length, 'Name the signals and baseline alternatives');
  for (const row of cases) {
    const {id, signals, baseline, expected, candidate, kind} = row;
    assert.ok(label(id) && !seen.has(id), 'Use unique case IDs');
    seen.add(id);
    assert.ok(['choice','uncertain'].includes(kind) && label(expected), 'Specify kind and expected answer');
    if (kind === 'uncertain') uncertain++;
    for (const [obj, keys] of [[signals, signalNames], [baseline, alternatives]]) {
      assert.ok(dictionary(obj) && keys.every(label), 'Use named fields');
      assert.deepEqual(Object.keys(obj).sort(), keys, 'Use matching fields across the comparison');
    }
    const values = signalNames.map(k => signals[k]);
    assert.ok(values.every(v => label(v) || Number.isFinite(v) || typeof v === 'boolean'),
      'Use explicit signal states such as stale or missing');
    const key = JSON.stringify(values);
    assert.ok(!inputs.has(key), 'Duplicate input combination');
    inputs.add(key);
    // Null denotes an unobserved result. A tested UI that provides no answer has its own label.
    const previous = Object.values(baseline);
    assert.ok([candidate, ...previous].every(v => label(v) || v === null), 'Use action labels or null');
    if ([candidate, ...previous].includes(null)) { missing.push(id); continue; }
    // Conservatively credit the best usable alternative on each individual task.
    const had = previous.includes(expected), has = candidate === expected;
    if (had) before++;
    if (has) after++;
    if (had && !has) losses.push(id);
    if (!has) errors.push(id);
    if (has && !had) wins.push(id);
  }
  // A useful signal has a witnessed effect on an otherwise identical, correctly answered case.
  const effects = [];
  if (!missing.length) {
    for (const field of signalNames) {
      const pairs = new Map();
      for (const row of cases) {
        if (row.candidate !== row.expected) continue;
        const key = JSON.stringify(signalNames.filter(k => k !== field).map(k => row.signals[k]));
        const other = pairs.get(key);
        if (other && other.expected !== row.expected) {
          effects.push({field, cases:[other.id, row.id]});
          break;
        }
        pairs.set(key, row);
      }
    }
  }
  const complete = missing.length === 0;
  return {
    total: cases.length, missing, errors, losses, wins, effects,
    baselineCorrect: complete ? before : null, candidateCorrect: complete ? after : null,
    gain: complete ? (after - before) / cases.length : null,
    // A diagnostic for this case set only. A positive average cannot hide a wrong answer.
    result: !complete ? 'NOT_MEASURED' : errors.length ? 'REWORK' :
      !wins.length ? 'NO_GAIN' :
      !uncertain || uncertain === cases.length || effects.length < 2 ? 'INSUFFICIENT_EVIDENCE' :
      'GAIN_ON_CASES'
  };
}
module.exports = {compare};
if (require.main === module) {
  try {
    const file = process.argv[2];
    if (!file) throw new Error('Usage: node scripts/decision-value.cjs path-to-private-cases.json');
    const cases = JSON.parse(require('node:fs').readFileSync(file, 'utf8'));
    console.log(JSON.stringify(compare(cases), null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
