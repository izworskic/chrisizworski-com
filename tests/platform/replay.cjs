'use strict';

const { isDeepStrictEqual: equal } = require('node:util');
const { contracts, verify, impact, closure } = require('./contracts.cjs');
const { fixtures, now } = require('./fixtures.cjs');

// Test-only shadow run. Each implementation receives its own copy. Nothing
// returned by a candidate can replace, mutate or rescue the current result.
async function compare(f, { shadow = true } = {}) {
  const result = { key: f.key, name: f.name, expected: f.expected };
  try {
    result.current = await f.run(structuredClone(f.input));
    result.status = equal(result.current, f.expected) ? 'PASS'
      : Object.hasOwn(f, 'known') && equal(result.current, f.known) ? 'HOLD' : 'FAIL';
    if (shadow && f.candidate) {
      result.shadow = await f.candidate(structuredClone(f.input));
      if (!equal(result.shadow, f.expected)) result.status = 'FAIL';
    }
  } catch (error) {
    result.status = 'FAIL';
    result.error = String(error.message);
  }
  return result;
}

function validateCases(cases) {
  const ids = new Set();
  for (const f of cases) {
    const id = f.key + '/' + f.name;
    if (!Object.hasOwn(contracts, f.key) || !f.name || ids.has(id) ||
        typeof f.run !== 'function' || f.expected === undefined ||
        (Object.hasOwn(f, 'known') && (f.known === undefined || equal(f.known, f.expected))))
      throw Error('Invalid or duplicate fixture ' + id);
    ids.add(id);
  }
  for (const key of Object.keys(contracts)) {
    if (!cases.some(c => c.key === key)) throw Error('Missing replay for ' + key);
  }
}

async function replay(keys = Object.keys(contracts)) {
  verify();
  validateCases(fixtures);
  const selected = closure(closure(keys, 'consumers'), 'dependencies');
  if (!selected.length) throw Error('Empty replay scope');
  const results = [];
  for (const f of fixtures) if (selected.includes(f.key)) results.push(await compare(f));
  return results;
}

function exitCode(rows, strict) {
  if (!rows.length || rows.some(r => !['HOLD', 'PASS'].includes(r.status))) return 1;
  return strict && rows.some(r => r.status === 'HOLD') ? 2 : 0;
}

async function main(args) {
  const [mode, ...keys] = args;
  if (mode === '--impact' && keys.length) {
    verify();
    for (const file of keys) console.log(JSON.stringify({ file, ...impact(file) }, null, 2));
    return;
  }
  if (args.length && mode !== '--strict') throw Error('Use [--strict [contract@major ...]] or --impact path ...');
  // Scoped to this process. No live fetch and no dependence on the wall clock.
  const { mock } = require('node:test');
  mock.timers.enable({ apis: ['Date'], now });
  mock.method(globalThis, 'fetch', () => { throw Error('Live request during replay'); });
  try {
    const rows = await replay(keys.length ? keys : undefined);
    for (const r of rows) console.log(r.status, r.key, r.name,
      r.status === 'PASS' ? '' : JSON.stringify(r));
    process.exitCode = exitCode(rows, mode === '--strict');
  } finally {
    mock.reset();
  }
}
if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
module.exports = { compare, replay, validateCases, exitCode };
