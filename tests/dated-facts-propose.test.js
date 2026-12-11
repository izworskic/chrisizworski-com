'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const mod = () => import(pathToFileURL(path.join(__dirname, '..', 'scripts', 'dated-facts.mjs')).href);

const before = 'Toll rates effective January 1, 2027 Class 2 Through trip E-ZPass $17.44 Cash $17.40 Class 3 Through trip $40.11';
const after = 'Toll rates effective June 30, 2027 Class 2 Through trip E-ZPass $17.70 Cash $17.65 Class 3 Through trip $40.71';

test('learnAnchors records the text just before each figure', async () => {
  const { learnAnchors } = await mod();
  const anchors = learnAnchors(before, { ez: 17.44, cash: 17.4, estimate: false });
  assert.ok(anchors.ez.endsWith('E-ZPass $'));
  assert.ok(anchors.cash.endsWith('Cash $'));
  // A bare table cell or a figure without a dollar sign is not anchored.
  assert.deepEqual(learnAnchors('$0.0469   $0.65   $1.05 rate', { factor: 1.05 }), {});
  assert.deepEqual(learnAnchors('SIX AXLE TRUCKS 6 axles', { cash: 6 }), {});
});

test('readAtAnchors reads the new figures at the same spot, or nothing', async () => {
  const { learnAnchors, readAtAnchors } = await mod();
  const anchors = learnAnchors(before, { ez: 17.44, cash: 17.4 });
  // The lead-in includes the effective date, so a page that moved on to a new date is not misread.
  const shifted = before.replace('17.44', '17.70').replace('17.40', '17.65');
  assert.deepEqual(readAtAnchors(shifted, anchors), { ez: 17.7, cash: 17.65 });
  assert.equal(readAtAnchors('page redesigned, no rates here', anchors), null);
  assert.equal(readAtAnchors(after, { ez: 'Class 9 rate $' }), null);
});

test('proposeChange adds a dated entry, keeps a future date, and refuses wild jumps', async () => {
  const { proposeChange } = await mod();
  const fact = { schedule: [{ from: '2026-06-30', value: { ez: 16.93, cash: 16.93, estimate: true } }] };
  const add = proposeChange(fact, { ez: 17.44, cash: 17.4 }, '2027-01-05');
  assert.equal(add.kind, 'add');
  assert.deepEqual(add.entry, { from: '2027-01-05', value: { ez: 17.44, cash: 17.4, estimate: false } });

  const future = { schedule: [{ from: '2027-01-01', value: { ez: 17.44, cash: 17.4 } }] };
  const replace = proposeChange(future, { ez: 17.5, cash: 17.45 }, '2026-12-14');
  assert.equal(replace.kind, 'replace');
  assert.equal(replace.entry.from, '2027-01-01');

  assert.equal(proposeChange(future, { ez: 17.44, cash: 17.4 }, '2026-12-14').kind, 'confirm');
  assert.equal(proposeChange(future, { ez: 174.4, cash: 17.4 }, '2026-12-14'), null);

  const partial = proposeChange({ schedule: [{ from: '2026-01-01', value: { a: 1, b: 2, estimate: true } }] }, { a: 1.1 }, '2026-12-14');
  assert.equal(partial.entry.value.estimate, true);
});

test('numberForms never rounds, and a missing figure without a read point blocks a proposal', async () => {
  const { numberForms, learnAnchors, unexplainedMissing } = await mod();
  assert.deepEqual(numberForms(0.075).sort(), ['.075', '0.075']);
  const page = 'Other road discounted rate $0.07. Mainline per-mile rate $.075.';
  assert.ok(learnAnchors(page, { ezPerMile: 0.075 }).ezPerMile.endsWith('per-mile rate $'));

  const changed = 'DE-NJ E-ZPass $4.95 Other E-ZPass $5.25 Cash $6.50';
  // Cash had no read point and is gone too, so this would leave a stale cash toll.
  assert.deepEqual(unexplainedMissing(['4.75', '6.00'], changed, { ez: 4.75, cash: 6 }, { ez: 'x' }), ['6.00']);
  assert.deepEqual(unexplainedMissing(['4.75'], changed, { ez: 4.75, cash: 6 }, { ez: 'x' }), []);
});
