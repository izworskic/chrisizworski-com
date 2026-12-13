'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const facts = JSON.parse(fs.readFileSync(path.join(root, 'data/dated-facts/facts.json'), 'utf8'));
const DatedFacts = require(path.join(root, 'public/assets/dated-facts.js'));
const loadScript = () => import(pathToFileURL(path.join(root, 'scripts/dated-facts.mjs')).href);

test('every dated fact has an official https source, a last-verified date and an ordered schedule', () => {
  for (const [id, f] of Object.entries(facts.facts)) {
    assert.match(f.source.url, /^https:\/\//, `${id} source url`);
    assert.ok(f.source.name, `${id} source name`);
    assert.match(f.lastVerified, /^\d{4}-\d{2}-\d{2}$/, `${id} lastVerified`);
    assert.ok(Intl.DateTimeFormat(undefined, { timeZone: f.timeZone }), `${id} timeZone`);
    assert.ok(Array.isArray(f.schedule) && f.schedule.length, `${id} schedule`);
    const froms = f.schedule.map((e) => e.from);
    assert.deepEqual(froms, [...froms].sort(), `${id} schedule must be in date order`);
    assert.equal(new Set(froms).size, froms.length, `${id} has duplicate dates`);
  }
});

test('generated browser data file matches data/dated-facts/facts.json', async () => {
  const { renderAsset } = await loadScript();
  const onDisk = fs.readFileSync(path.join(root, 'public/assets/dated-facts-data.js'), 'utf8');
  assert.equal(onDisk, renderAsset(facts), 'run: node scripts/dated-facts.mjs sync');
});

test('engine picks the entry in force on a day and switches on the effective date', () => {
  const store = DatedFacts.create(facts);
  assert.equal(store.render('bata-two-axle', 'fastrak', 'usd', '2026-12-31'), '$8.50');
  assert.equal(store.render('bata-two-axle', 'fastrak', 'usd', '2027-01-01'), '$9.00');
  assert.equal(store.render('bata-two-axle', 'year', null, '2027-06-30'), '2027');
  assert.equal(store.nextChange('bata-two-axle', '2027-01-01').from, '2028-01-01');
  assert.equal(store.entryOn('fl-alligator-alley', '2026-08-02'), null);
  assert.equal(store.valueOn('fl-alligator-alley', 'cash', '2026-12-11'), null);
  assert.equal(store.render('fl-sunpass-mini-states', 'value', 'states', '2026-12-11'),
    'Florida, Georgia, Kansas, North Carolina, Oklahoma and Texas');
  assert.equal(store.render('co-traction-law-fine', 'total', 'usd0', '2026-12-11'), '$67');
  assert.doesNotMatch(store.asOfText('fl-sunpass-mini-states', '2026-12-11'), /In effect since/);
  assert.match(store.asOfText('bata-two-axle', '2026-12-11'), /next scheduled change Jan 1, 2027/);
});

test('pages are baked for their stamped day, load the engine first, and use only known facts', async () => {
  const { bakePage } = await loadScript();
  for (const [rel, cfg] of Object.entries(facts.pages)) {
    const html = fs.readFileSync(path.join(root, rel), 'utf8');
    const day = (html.match(/<meta name="dated-facts-baked" content="(\d{4}-\d{2}-\d{2})">/) || [])[1];
    assert.ok(day, `${rel} has no dated-facts-baked stamp`);
    assert.equal(bakePage(html, cfg.phrases, facts, day), html, `${rel}: run node scripts/dated-facts.mjs bake --date ${day}`);

    for (const m of html.matchAll(/data-fact(?:-asof)?="([^"]+)"/g)) {
      assert.ok(facts.facts[m[1]], `${rel} uses unknown fact ${m[1]}`);
    }
    const dataAt = html.indexOf('src="/assets/dated-facts-data.js"');
    const engineAt = html.indexOf('src="/assets/dated-facts.js"');
    assert.ok(dataAt > 0 && engineAt > dataAt, `${rel} must load dated-facts-data.js then dated-facts.js`);
    const firstUse = html.search(/src="\/assets\/(bay-area-tolls|florida-sunpass|ezpass-compatibility|i70-corridor|ny-thruway|delaware-tolls|wa-good-to-go|pa-turnpike|oh-in-turnpike|nj-turnpike|ga-nc-tolls|virginia-tolls|plains-tolls|new-england-tolls|illinois-ipass)-engine\.js"/);
    assert.ok(firstUse > engineAt, `${rel} must load the dated facts before its tool engine`);

    const store = DatedFacts.create(facts);
    for (const phrase of cfg.phrases) {
      const ids = [...phrase.matchAll(/\{\{([a-z0-9-]+)\./g)].map((m) => m[1]);
      for (const id of ids) assert.ok(store.facts[id], `${rel} phrase uses unknown fact ${id}`);
    }
  }
});

test('a scheduled change re-renders titles, JSON-LD and body figures together', async () => {
  const { bakePage } = await loadScript();
  const rel = 'public/bay-area-bridge-tolls/index.html';
  const html = fs.readFileSync(path.join(root, rel), 'utf8');
  const next = bakePage(html, facts.pages[rel].phrases, facts, '2027-01-01');
  assert.match(next, /<title>SF Bay Area Bridge Tolls 2027:/);
  assert.match(next, /"name":"How much is the Bay Bridge toll in 2027\?"/);
  assert.match(next, /<summary>How much is the Bay Bridge toll in 2027\?<\/summary>/);
  assert.match(next, /\$9\.00 with FasTrak, \$9\.25 with a license plate account and \$10\.00 by mailed invoice/);
  assert.doesNotMatch(next, /\$8\.50/);
  assert.doesNotMatch(next, /\$4\.25|\$19\.50|\$41\.50/);
  assert.match(next, /<option value="3">3 axles \(\$21\.00\)<\/option>/);
  assert.match(next, /<h1>SF Bay Area Bridge Tolls <span[^>]*>2027<\/span>:/);
  assert.match(next, /<meta name="dated-facts-baked" content="2027-01-01">/);
  // Baking twice for the same day changes nothing.
  assert.equal(bakePage(next, facts.pages[rel].phrases, facts, '2027-01-01'), next);
});

test('audit flags a fact whose last check is older than its review window', async () => {
  const { audit } = await loadScript();
  const rows = audit(facts, '2027-09-01');
  const fine = rows.find((r) => r.id === 'co-traction-law-fine');
  assert.ok(fine.issues.some((i) => /last checked/.test(i)));
  const fresh = audit(facts, '2026-12-11');
  assert.ok(fresh.every((r) => r.issues.length === 0));
});

test('fixed tool figures: Alligator Alley cashless, SunPass Mini in KS/OK/TX, CDOT-cited fine', () => {
  const fl = require(path.join(root, 'public/assets/florida-sunpass-engine.js'));
  const alley = fl.CORRIDORS.find((c) => c.id === 'alligator-alley');
  assert.equal(alley.cashUsd, null);
  assert.equal(alley.sunpassUsd, 3.18);
  const ez = require(path.join(root, 'public/assets/ezpass-compatibility-engine.js'));
  for (const st of ['TX', 'OK', 'KS', 'FL', 'GA', 'NC']) {
    assert.equal(ez.checkCompatibility({ transponderId: 'sunpass-mini', stateCode: st }).status, 'ACCEPTED', st);
  }
  const flHtml = fs.readFileSync(path.join(root, 'public/florida-sunpass-tolls/index.html'), 'utf8');
  assert.doesNotMatch(flHtml, /\$4\.00 cash/);
  const coHtml = fs.readFileSync(path.join(root, 'public/i70-mountain-corridor/index.html'), 'utf8');
  assert.doesNotMatch(coHtml, /\$657|\$133/);
});

test('Bay Area figures are watched on two MTC-run sources, one checked against the rate in force', async () => {
  const { watchSources } = await loadScript();
  const sources = watchSources(facts.facts['bata-two-axle']);
  assert.equal(sources.length, 2);
  const current = sources.find((s) => s.expectCurrent);
  assert.match(current.url, /^https:\/\/511\.org\//);
  const store = DatedFacts.create(facts);
  const rendered = current.expectCurrent.map((e) => store.render('bata-two-axle', e.key, e.format, '2026-12-10'));
  assert.deepEqual(rendered, ['$8.50', '$4.25']);
  for (const [id, f] of Object.entries(facts.facts)) {
    for (const src of watchSources(f)) {
      assert.match(src.url, /^https:\/\//, `${id} watch url`);
      assert.ok((src.expect || []).length + (src.expectCurrent || []).length + (src.effectiveDates || []).length > 0, `${id} watch has nothing to check`);
    }
  }
});
