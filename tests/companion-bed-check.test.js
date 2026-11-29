'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'public/companion-planting-zone-6a/index.html'), 'utf8');
require(path.join(root, 'public/assets/garden-tools/companion-bed-check.js'));
const C = globalThis.CompanionBed;
const say = bed => C.answer(C.check(bed, {}));

test('the bed check sits under the byline, before the article, and keeps the guide intact', () => {
  const tool = page.indexOf('id="bed-check"');
  assert.ok(tool > page.indexOf('<h1') && tool < page.indexOf('<p class="lede">'));
  assert.ok(page.indexOf('id="cpCard"') < page.indexOf('id="cpPick"'), 'answer before the plant picker');
  for (const h of ['Pairings That Work: The Evidence Is There', 'Pairings to Avoid', 'Companion Planting by Bed: Zone 6a Garden Plans', 'Quick Reference: Companion Planting at a Glance']) assert.match(page, new RegExp(h));
  assert.match(page, /<div id="cpControls" hidden>/, 'controls stay hidden until the script wires them');
  assert.doesNotMatch(page, /—/);
});

test('single plants answer the "what to plant with" question from the guide', () => {
  assert.match(say(['tomato']).title, /^Tomatoes: grow with French marigolds, borage, basil and 2 more\.$/);
  assert.match(say(['tomato']).why, /^Keep away from corn, fennel and the cabbage family\./);
  assert.match(say(['onion']).why, /Keep away from fennel, beans and peas/);
  assert.equal(say(['fennel']).badge, 'Grow alone');
});

test('beds flag the guide\'s conflicts with its own reasons', () => {
  assert.equal(say(['tomato', 'corn']).title, 'Keep corn away from tomatoes.');
  assert.match(say(['tomato', 'corn']).why, /Corn earworm/);
  assert.equal(say(['onion', 'bean']).title, 'Keep beans away from onions and garlic.');
  assert.equal(say(['corn', 'bean', 'squash']).badge, 'Works together');
  assert.equal(say(['tomato', 'pepper']).badge, 'No known conflict', 'an undocumented pair is not called good');
});

test('the crowded-only conflict follows the spacing switch', () => {
  assert.equal(C.answer(C.check(['tomato', 'brassica'], { roomy: false })).badge, '1 conflict');
  assert.equal(C.answer(C.check(['tomato', 'brassica'], { roomy: true })).badge, 'Works with room');
});

test('ratings come only from the evidence sections; the table matches the evidence on corn', () => {
  for (const level of ['Strong', 'Good', 'Moderate']) assert.match(page, new RegExp('Evidence level: ' + level));
  assert.ok(Object.values(C.REL).every(r => r.evidence === null || ['Strong', 'Good', 'Moderate'].includes(r.evidence)));
  assert.match(page, /Tomatoes \(corn earworm\)/);
  assert.doesNotMatch(page, /Tomatoes \(vine borer\)/);
});

test('suggestions for a mixed bed are herbs and flowers that clash with nothing in it', () => {
  const r = C.check(['tomato', 'cucumber'], {});
  assert.ok(r.add.length > 0);
  for (const a of r.add) {
    assert.equal(C.PLANTS.find(p => p.id === a.id).group, 'helper');
    for (const b of r.bed) { const rel = C.relation(b, a.id); assert.ok(!rel || rel.kind === 'good'); }
  }
  assert.ok(!r.add.some(a => a.id === 'dill' || a.id === 'sage' || a.id === 'fennel'));
});
