'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { contracts, impact, verify, closure } = require('./platform/contracts.cjs');
const { fixtures, now } = require('./platform/fixtures.cjs');
const { replay, compare, validateCases, exitCode } = require('./platform/replay.cjs');

test('platform replay exercises the current engines offline and reports migration holds', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const network = t.mock.method(globalThis, 'fetch', () => { throw Error('Unexpected live fetch'); });
  const rows = await replay();
  for (const row of rows.filter(r => r.status === 'HOLD')) {
    t.diagnostic('Migration HOLD ' + row.key + ' / ' + row.name);
  }
  assert.equal(network.mock.callCount(), 0);
  assert.deepEqual(rows.filter(r => r.status === 'FAIL'), []);
  assert.equal(exitCode(rows, false), 0);
});

test('exact known differences are visible and prevent promotion, new drift always fails', async () => {
  const f = { input: 2, run: x => x, expected: 3, known: 2 };
  const held = await compare(f);
  assert.equal(held.status, 'HOLD');
  assert.equal(exitCode([held], false), 0);
  assert.equal(exitCode([held], true), 2);
  assert.equal(exitCode([await compare({ ...f, run: () => 0 })], false), 1);
  assert.equal(exitCode([await compare({ ...f, run: () => 3 })], true), 0);
  assert.equal(exitCode([], true), 1);
});

test('a broken candidate cannot change the original answer or run when switched off', async () => {
  const input = { seen: { value: 0 } };
  const f = { input, run: x => x.seen, expected: { value: 0 }, candidate: x => {
    x.seen.value = 99;
    throw Error('source outage');
  } };
  const bad = await compare(f);
  assert.equal(bad.status, 'FAIL');
  assert.equal(bad.error, 'source outage');
  assert.deepEqual(bad.current, { value: 0 });
  assert.equal(input.seen.value, 0);
  const original = await compare(f, { shadow: false });
  assert.equal(original.status, 'PASS');
  assert.equal(Object.hasOwn(original, 'shadow'), false);
  assert.equal((await compare({ ...f, candidate: () => null })).status, 'FAIL');
  assert.equal((await compare({ ...f, candidate: x => x.seen })).status, 'PASS');
});

test('shared file impact includes all six gateway clients and keeps unrelated tools separate', () => {
  const change = impact('lib/fieldstate/alerts-and-age.js');
  assert.deepEqual(change.direct, ['age@1', 'alerts@1']);
  assert.deepEqual(change.pages, [
    'beach-driving-tide-sand-passability', 'boat-ramp-water-level-usability',
    'coastal-crabbing-clamming-tide-window', 'river-tubing-float-conditions',
    'tidepool-minus-tide-finder', 'wildfire-smoke-trail-air-quality'
  ]);
  assert.ok(change.replay.includes('daylight@1'));
  assert.ok(!closure(['ramps@1'], 'dependencies').includes('alerts@1'));
  assert.deepEqual(impact('public/drive-or-fly-calculator/trip.js').replay, ['cost-comparison@1', 'road@1', 'trip@1']);
  assert.throws(() => impact('unknown.js'), /Unmapped/);
});

test('strict selection checks dependents and their inputs without importing unrelated holds', async () => {
  const selected = await replay(['road@1']);
  assert.deepEqual(selected.map(r => r.key).sort(), ['cost-comparison@1', 'road@1', 'trip@1']);
  assert.equal(exitCode(await replay(['motion@1']), true), 0);
  await assert.rejects(replay(['missing@1']), /Unknown contract/);
});

test('FieldState keeps its river response, fails visibly on a gauge outage and recovers', async t => {
  const handler = require('../api/fieldstate-live');
  t.mock.timers.enable({ apis: ['Date'], now });
  const { points, id } = fixtures.find(f => f.key === 'flow@1' && f.name === '15 minute samples').input;
  let down = false;
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('/alerts/')) return { ok: true, json: async () => ({ features: [] }) };
    if (!url.includes('/nwis/iv/')) throw Error('Unexpected fetch');
    if (down) return { ok: false, status: 503 };
    const series = { sourceInfo: { siteCode: [{ value: '04174500' }] }, variable: { variableCode: [{ value: '00060' }] }, values: [{ value: points }] };
    return { ok: true, json: async () => ({ value: { timeSeries: [series] } }) };
  });
  for (const outage of [false, true, false]) {
    down = outage;
    const res = {
      headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      status(code) { this.code = code; return this; },
      json(body) { this.body = body; }
    };
    await handler({ method: 'GET', query: { domain: 'river', id } }, res);
    assert.equal(res.code, down ? 502 : 200);
    assert.match(res.headers['x-robots-tag'], /noindex/);
    assert.equal(res.body.engine, 'fieldstate-v2');
    assert.equal(res.body.domain, 'river');
    if (down) {
      assert.equal(res.headers['cache-control'], 'no-store');
      assert.ok(res.body.error);
      assert.equal(res.body.cfs, undefined);
    } else {
      assert.equal(res.body.riverId, id);
      assert.equal(res.body.cfs, 220);
      assert.equal(res.body.observedAt, points.at(-1).dateTime);
      assert.equal(res.body.surgePct, 38);
    }
  }
});

test('reject unknown versions, dependency cycles, local-to-public reuse and absent coverage', () => {
  const edge = needs => ({ files: [], needs });
  assert.throws(() => verify({ 'x@1': edge(['alerts@2']) }), /Unknown contract/);
  assert.throws(() => verify({ 'x@1': edge(['y@1']), 'y@1': edge(['x@1']) }), /cycle/);
  assert.throws(() => verify({ ...contracts, 'x@1': edge(['trip@1']) }), /Local data/);
  assert.throws(() => validateCases(fixtures.filter(f => f.key !== 'flow@1')), /Missing replay/);
  assert.throws(() => validateCases([...fixtures, fixtures[0]]), /duplicate/);
  assert.throws(() => validateCases([{ ...fixtures[0], known: fixtures[0].expected }]), /Invalid/);
});

test('the engineering and experience entrypoints retain the shared workflow', () => {
  for (const file of ['AGENTS.md', 'CLAUDE.md', '.github/copilot-instructions.md',
    'docs/PRODUCT_ENGINEERING_OS.md', 'docs/OS_REGISTRY.md', 'docs/TOOL_DESIGN_WORKFLOW.md',
    'design-systems/experience-os-v1/AGENTS.md']) {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const link = source.match(/\]\(([^)]*PLATFORM_INTELLIGENCE\.md)\)/);
    assert.ok(link, 'Missing platform handoff in ' + file);
    assert.equal(path.resolve(__dirname, '..', path.dirname(file), link[1]),
      path.resolve(__dirname, '../docs/PLATFORM_INTELLIGENCE.md'));
  }
  assert.match(fs.readFileSync(path.join(__dirname, '../docs/PLATFORM_INTELLIGENCE.md'), 'utf8'),
    /node tests\/platform\/replay\.cjs --strict/);
});

test('the platform procedure leads to a durable cross-repository restart record', () => {
  const docs = path.join(__dirname, '../docs');
  assert.match(fs.readFileSync(path.join(docs, 'PLATFORM_INTELLIGENCE.md'), 'utf8'),
    /\]\(PLATFORM_INTELLIGENCE_PROGRESS\.md\)/);
  const progress = fs.readFileSync(path.join(docs, 'PLATFORM_INTELLIGENCE_PROGRESS.md'), 'utf8');
  for (const owner of ['national-outdoor-core','national-rivers','chrisizworski-com','portfolio-sentinel']) {
    assert.ok(progress.includes('github.com/izworskic/' + owner + '/pull/'), owner);
  }
  assert.deepEqual(impact('lib/fieldstate/powell-access.js').pages, ['boat-ramp-water-level-usability']);
});
