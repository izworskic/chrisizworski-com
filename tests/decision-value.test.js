'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {compare} = require('../scripts/decision-value.cjs');

// Synthetic. Can a visitor with a fixed 30-minute drive catch the ship?
// The history input is a matched remaining passage interval in minutes.
// Neither a vessel position alone nor a duration alone identifies this window.
function replay() {
  return [
    ['normal', 'upstream', '42–55', 'try this lookout'],
    ['fast', 'upstream', '12–20', 'choose a later stop'],
    ['passed', 'downstream', '42–55', 'choose a later stop'],
    ['stale', 'unknown', '42–55', 'check position first'],
  ].map(([id,position,interval,expected]) => {
    const historical = interval === '42–55' ? 'try this lookout' : 'choose a later stop';
    const live = position === 'unknown' ? 'check position first' :
      position === 'downstream' ? 'choose a later stop' : 'unresolved';
    return {id, kind:id === 'stale' ? 'uncertain' : 'choice', signals:{position,interval},
      baseline:{tracker:live,history:'unresolved'}, expected,
      candidate: live === 'unresolved' ? historical : live};
  });
}
test('value comes from resolved choices and two demonstrated effects', () => {
  const r = compare(replay());
  assert.equal(r.result,'GAIN_ON_CASES');
  assert.equal(r.baselineCorrect,2);
  assert.equal(r.candidateCorrect,4);
  assert.deepEqual(r.wins,['normal','fast']);
  assert.equal(r.gain,0.5);
  assert.deepEqual(r.effects.map(x => x.field),['interval','position']);
});
test('no gain for an already answered task, no matter how many features are added', () => {
  const rows=replay();
  for (const row of rows) row.baseline.existing = row.candidate;
  assert.equal(compare(rows).result,'NO_GAIN');
});
test('one false confident answer outweighs a positive average', () => {
  const rows=replay();
  rows[3].candidate='try this lookout';
  const r=compare(rows);
  assert.ok(r.gain>0);
  assert.deepEqual(r.losses,['stale']);
  assert.equal(r.result,'REWORK');
});
test('missing baselines, absent failure cases and decorative signals earn no proof', () => {
  const rows=replay();
  rows[0].baseline.tracker=null;
  assert.equal(compare(rows).result,'NOT_MEASURED');
  assert.equal(compare(rows).gain,null);
  assert.equal(compare(replay().slice(0,3)).result,'INSUFFICIENT_EVIDENCE');
  const confounded=replay();
  for(const row of confounded)row.signals.unrelated=row.id;
  assert.equal(compare(confounded).result,'INSUFFICIENT_EVIDENCE');
  assert.throws(()=>compare([...replay(),{...replay()[0],id:'copy'}]), /Duplicate/);
});
test('a set of deferrals alone cannot establish an actionable choice', () => {
  const rows = replay();
  for (const row of rows) row.kind = 'uncertain';
  assert.equal(compare(rows).result, 'INSUFFICIENT_EVIDENCE');
});
test('the planning calendar points investigators to the shared decision standard', () => {
  const {calendar} = require('../scripts/growth-next.cjs');
  assert.match(calendar('2026-12-17').guidance, /docs\/DECISION_VALUE\.md/);
});
