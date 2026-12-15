#!/usr/bin/env node
// Run after the index/path/mode and manifest checks on the clean read-only replay runner.
// The parser can supply hashes, so recompute every permitted output using only
// trusted HEAD code. Never fetch a source or execute a staged module here.
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { bakePage, numberForms, proposeChange, renderAsset } from './dated-facts.mjs';

const blob = spec => execFileSync('git', ['show', spec], {maxBuffer: 32 * 1024 * 1024});
const facts = 'data/dated-facts/facts.json';
const base = JSON.parse(blob('HEAD:' + facts));
const candidate = JSON.parse(blob(':' + facts));
const day = process.env.BAKE_DAY;
function requireValid(ok, reason) {
  if (!ok) throw new Error('Offline regeneration rejected: ' + reason);
}
requireValid(/^\d{4}-\d\d-\d\d$/.test(day) &&
  new Date(day + 'T00:00:00Z').toISOString().slice(0,10) === day &&
  day <= new Date().toISOString().slice(0,10), 'invalid bake day');

// Rebuild on a copy of the trusted data. Compare the whole result, including
// unknown keys, source URLs, text anchors, reviewOnly flags and page templates.
const expected = structuredClone(base);
for (const [id, fact] of Object.entries(expected.facts)) {
  const proposed = candidate.facts?.[id];
  requireValid(proposed, 'missing fact');
  if (equal(fact, proposed)) continue;
  const sources = fact.watch?.sources ?? [fact.watch];
  const updates = proposed.watch?.sources ?? [proposed.watch];
  for (const [i, source] of sources.entries()) {
    for (const [j, check] of (source?.effectiveDates ?? []).entries()) {
      const snapshot = updates[i]?.effectiveDates?.[j]?.textSnapshot;
      if (snapshot === check.textSnapshot) continue;
      requireValid(typeof snapshot === 'string' &&
        /^(source|missing|ambiguous|invalid)-sha256:[a-f0-9]{64}$/.test(snapshot), 'invalid fingerprint');
      const numeric = Object.values(fact.schedule.at(-1).value).some(Number.isFinite);
      requireValid(!numeric || source.reviewOnly === true || Object.keys(source.anchors ?? {}).length,
        'unanchored numeric source');
      check.textSnapshot = snapshot;
    }
  }
  if (equal(fact, proposed)) continue;

  const keys = Object.keys(fact.watch?.anchors ?? {});
  requireValid(keys.length && !fact.watch.sources && !fact.watch.reviewOnly &&
    proposed.lastVerified === day && day >= fact.lastVerified, 'immutable metadata or invalid verification');
  const last = proposed.schedule.at(-1);
  requireValid(fact.watch.effectiveDates?.some(check => check.from === last.from && check.textSnapshot),
    'missing date monitor');
  const values = Object.fromEntries(keys.map(key => [key,last.value[key]]));
  requireValid(Object.values(values).every(Number.isFinite), 'invalid numeric value');
  const change = proposeChange(fact, values, day);
  requireValid(change, 'unsupported numeric change');
  const previous = fact.schedule.at(-1);
  if (change.kind !== 'confirm') {
    requireValid(last.from === previous.from || last.from === change.entry.from, 'unexpected date');
    const entry = {from:last.from, value:change.entry.value};
    if (last.from === previous.from) fact.schedule[fact.schedule.length - 1] = entry;
    else fact.schedule.push(entry);
  }
  const original = fact.watch.expect ?? [];
  const oldNumbers = new Set(keys.flatMap(key => numberForms(previous.value[key])));
  const composite = term => fact.watch.derive === 'co-traction-total' &&
    /^\$\d+(?:\.\d+)? fine and a \$\d+(?:\.\d+)? surcharge$/.test(term);
  const kept = original.filter(term => !oldNumbers.has(term) && !composite(term));
  const permitted = new Set(kept);
  for (const value of Object.values(values)) for (const form of numberForms(value)) permitted.add(form);
  if (original.some(composite)) {
    for (const fine of numberForms(values.fine)) for (const extra of numberForms(values.surcharge)) {
      permitted.add('$' + fine + ' fine and a $' + extra + ' surcharge');
    }
  }
  const terms = proposed.watch?.expect;
  requireValid(Array.isArray(terms) && terms.length && new Set(terms).size === terms.length &&
    kept.every(term => terms.includes(term)) && (!original.some(composite) || terms.some(composite)) &&
    terms.every(term => permitted.has(term)) &&
    Object.values(values).every(value => numberForms(value).some(form => terms.includes(form))),
    'unexpected monitoring terms');
  fact.lastVerified = day;
  fact.watch.expect = terms;
}
requireValid(!equal(base, expected) && equal(expected,candidate), 'immutable metadata or no fact changes');
function compare(file, generated) {
  requireValid(blob(':' + file).equals(Buffer.from(generated)), 'byte mismatch for ' + file);
}
compare(facts, JSON.stringify(expected,null,2) + '\n');
compare('public/assets/dated-facts-data.js', renderAsset(expected));
for (const [file,config] of Object.entries(base.pages)) {
  compare(file,bakePage(blob('HEAD:' + file).toString('utf8'), config.phrases, expected, day));
}
console.log('Offline regeneration matched trusted facts schema, data asset and all configured pages.');
