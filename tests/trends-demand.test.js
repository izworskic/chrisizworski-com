'use strict';
// Google Trends demand check: calibration math and guardrails. No network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const load = () => import('../scripts/lib/trends-calibration.mjs');

test('strips the Google XSSI prefix', async () => {
  const {stripXssi} = await load();
  assert.deepEqual(stripXssi(")]}'\n{\"a\":1}"), {a: 1});
  assert.deepEqual(stripXssi(")]}',\n{\"default\":{}}"), {default: {}});
  assert.throws(() => stripXssi('<html>blocked</html>'), /TRENDS_NOT_JSON/);
});

test('anchors set the scale by median and report how far they disagree', async () => {
  const {scaleFromAnchors} = await load();
  const anchors = [{term: 'a', monthlySearches: 5600000}, {term: 'b', monthlySearches: 5700000}, {term: 'c', monthlySearches: 9100000}];
  const s = scaleFromAnchors(anchors, [70, 80, 100]);
  assert.equal(Math.round(s.perPoint), 80000); // median of 80000, 71250, 91000
  assert.ok(s.spread > 1.2 && s.spread < 1.3);
  assert.throws(() => scaleFromAnchors(anchors, [0, 0, 0]), /NO_ANCHOR_SIGNAL/);
});

test('bridge chaining carries volume down the ladder', async () => {
  const {chainVolume} = await load();
  assert.equal(chainVolume(5600000, 74, 21), 5600000 * 21 / 74);
  assert.equal(chainVolume(1000, 0, 5), null);
});

test('the gate uses daily searches at average and at peak', async () => {
  const {estimate, verdict, OWNER_DAILY_BAR} = await load();
  assert.equal(OWNER_DAILY_BAR, 10000);
  const spiky = estimate({monthlyAvg: 150000, series: [1, 1, 1, 1, 10, 1, 1, 1, 1, 1], precise: true});
  assert.equal(spiky.dailyAvg, Math.round(150000 / 30.4));
  assert.ok(spiky.peakDaily > 10000 && spiky.meetsBarAtPeak && !spiky.meetsBarAllYear);
  assert.equal(verdict(spiky), 'meets 10k/day at peak only');
  const steady = estimate({monthlyAvg: 5600000, series: [70, 72, 74, 76], precise: true});
  assert.equal(verdict(steady), 'meets 10k/day all year');
  assert.equal(steady.steadyShare, 1);
  assert.equal(verdict(estimate({monthlyAvg: 30000, series: [5, 5], precise: true})), 'below 10k/day');
});

test('ladder moves: down when the candidate is too small, up when the rung is', async () => {
  const {nextMove} = await load();
  assert.equal(nextMove(40, 60, true), 'done');
  assert.equal(nextMove(3, 70, true), 'down');
  assert.equal(nextMove(3, 70, false), 'done');
  assert.equal(nextMove(100, 2, true), 'up');
  // spiky: a low mean but a big peak week against a visible rung is measured where it is
  assert.equal(nextMove(1.2, 40, true, 100), 'done');
  assert.equal(nextMove(1.2, 40, true, 12), 'down');
  assert.equal(nextMove(4, 3, true, 100), 'up');
});

test('averages keep fractions so spiky queries are not rounded to zero', async () => {
  const {meanOf} = await load();
  const spiky = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 100];
  assert.ok(meanOf(spiky) > 3.8 && meanOf(spiky) < 3.9);
  assert.equal(meanOf([]), 0);
});

test('anchors carry a source and date; the check never runs in CI, cron or a function', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'benchmarks/trends-anchors.json'), 'utf8'));
  assert.ok(cfg.anchors.length >= 2);
  for (const a of cfg.anchors) {
    assert.ok(a.monthlySearches > 1000000 && /^https:\/\//.test(a.url) && /^\d{4}-\d{2}-\d{2}$/.test(a.retrieved), a.term);
  }
  assert.ok(cfg.bridges.length >= 2);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['demand:trends'], 'node scripts/trends-demand.mjs');
  for (const [name, cmd] of Object.entries(pkg.scripts)) {
    if (name !== 'demand:trends') assert.ok(!/trends-demand/.test(cmd), `${name} must not run the network check`);
  }
  const wf = path.join(root, '.github/workflows');
  for (const f of fs.existsSync(wf) ? fs.readdirSync(wf) : []) {
    assert.ok(!/trends-demand/.test(fs.readFileSync(path.join(wf, f), 'utf8')), `${f} must not run the network check`);
  }
  for (const f of fs.readdirSync(path.join(root, 'api'))) {
    if (f.endsWith('.js')) assert.ok(!/trends-demand|trends-calibration/.test(fs.readFileSync(path.join(root, 'api', f), 'utf8')), f);
  }
});
