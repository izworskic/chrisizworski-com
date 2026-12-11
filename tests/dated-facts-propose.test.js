'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const mod = () => import(path.join(__dirname, '..', 'scripts', 'dated-facts.mjs'));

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

test('Colorado composite missing text is covered by both anchors and total is recomputed', async () => {
  const { unexplainedMissing, proposeChange, readAtAnchors, loadData } = await mod();
  assert.equal(loadData().facts['co-traction-law-fine'].watch.derive, 'co-traction-total');
  // Fixed baseline fixture, independent of the live schedule.
  const fact = Object.freeze({
    watch: Object.freeze({
      derive: 'co-traction-total',
      expect: Object.freeze(['$50 fine and a $17 surcharge']),
      anchors: Object.freeze({fine:'(CMV). The penalty for noncompliance is a $', surcharge:' fine and a $'}),
    }),
    schedule: Object.freeze([Object.freeze({from:'2025-11-20',value:Object.freeze({fine:50,surcharge:17,total:67})})]),
  });
  const anchors = fact.watch.anchors;
  for (const [fine, surcharge] of [[60,17],[50,20],[60,20]]) {
    const text = '(CMV). The penalty for noncompliance is a $' + fine + ' fine and a $' + surcharge + ' surcharge';
    const read = readAtAnchors(text, anchors);
    assert.deepEqual(read, {fine, surcharge});
    assert.deepEqual(unexplainedMissing(fact.watch.expect, text, fact.schedule.at(-1).value, anchors), []);
    const result = proposeChange(fact, read, '2026-12-11');
    assert.equal(result.entry.value.total, fine + surcharge);
  }
  assert.deepEqual(unexplainedMissing(fact.watch.expect, 'unrelated $60 and $20', fact.schedule.at(-1).value, anchors), fact.watch.expect);
});

test('PA rate proposal refreshes every dependent amount', async () => {
  const { proposeChange, loadData } = await mod();
  assert.equal(loadData().facts['pa-turnpike-rate'].watch.derive, 'pa-turnpike-rates');
  // Fixed historical input and expected output, not the latest production rate.
  const fact = Object.freeze({
    watch: Object.freeze({derive:'pa-turnpike-rates'}),
    schedule: Object.freeze([Object.freeze({from:'2027-01-03',value:Object.freeze({
      ezPerMile:0.075, ezSegment:1.17, platePerMile:0.15, plateSegment:2.34,
      plateMultiplier:2, exampleEz:42.41, examplePlate:84.82,
    })})]),
  });
  const result = proposeChange(fact, {ezPerMile: 0.08, ezSegment: 1.20}, '2026-12-11');
  assert.deepEqual(result.entry.value, {ezPerMile:0.08, ezSegment:1.20, platePerMile:0.16, plateSegment:2.4, plateMultiplier:2, exampleEz:44.32, examplePlate:88.64});
  assert.equal(result.entry.from, '2027-01-03');
  assert.equal(proposeChange(fact, {ezPerMile:0.08}, '2026-12-11'), null);
  assert.equal(proposeChange(fact, {ezPerMile:0.12,ezSegment:1.20}, '2026-12-11'), null);
});

test('watch and propose detect changed anchored rates even if old numbers remain on source', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const { pathToFileURL } = require('node:url');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dated-facts-regression-'));
  try {
    for (const file of ['scripts/dated-facts.mjs','public/assets/dated-facts.js']) {
      fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
      fs.copyFileSync(path.join(__dirname,'..',file),path.join(root,file));
    }
    const target = path.join(root,'data/dated-facts/facts.json');
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target, JSON.stringify({schemaVersion:1,facts:{fixture:{label:'Fixture',source:{name:'Fixture',url:'https://example.invalid'},lastVerified:'2026-12-10',schedule:[{from:'2026-01-01',value:{ez:5,cash:6}}],watch:{expect:['5.00','6.00'],anchors:{ez:'New E-ZPass $',cash:'New cash $'}}}}}));
    const run = (...args) => spawnSync(process.execPath, ['--input-type=module','-e',
      'globalThis.fetch=async()=>new Response("Historical E-ZPass $5.00 cash $6.00. New E-ZPass $5.50 New cash $6.50"); process.argv=[process.execPath,'+JSON.stringify(path.join(root,'scripts/dated-facts.mjs'))+',...'+JSON.stringify(args)+']; await import('+JSON.stringify(pathToFileURL(path.join(root,'scripts/dated-facts.mjs')).href)+');'], {encoding:'utf8'});
    const watch = run('watch','--strict');
    assert.equal(watch.status,1,watch.stdout + watch.stderr);
    const result = run('propose','--date','2026-12-11');
    assert.equal(result.status,0,result.stderr);
    const latest = JSON.parse(fs.readFileSync(target)).facts.fixture.schedule.at(-1);
    assert.deepEqual(latest,{from:'2026-12-11',value:{ez:5.5,cash:6.5}});
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});

test('Delaware Phase II is scheduled and not applied early', async () => {
  const { loadData } = await mod();
  const fact = loadData().facts['de-memorial-bridge'];
  assert.deepEqual(fact.schedule.find(e=>e.from==='2025-04-01'),{from:'2025-04-01',value:{deNjEzPass:4.75,otherEzPass:5,cash:6}});
  assert.deepEqual(fact.schedule.find(e=>e.from==='2027-02-01'),{from:'2027-02-01',value:{deNjEzPass:5.75,otherEzPass:6,cash:7}});
  assert.match(fact.watch.url || fact.source.url,/drba-modifies-phase-ii/);
});

test('watch workflow does not grant repository write permissions to PR checks', () => {
  const fs = require('node:fs');
  const yaml = fs.readFileSync(path.join(__dirname,'..','.github/workflows/dated-facts-watch.yml'),'utf8');
  assert.match(yaml,/^permissions:\n  contents: read\n/m);
  assert.match(yaml,/^  publish:\n[\s\S]*?github\.ref == 'refs\/heads\/main'/m);
  assert.doesNotMatch(yaml,/gh pr merge|git push[^\n]*HEAD:main/);
});

test('Delaware source schedule and bake agree immediately before and on Phase II', async () => {
  const fs = require('node:fs');
  const { loadData, bakePage } = await mod();
  const data = loadData();
  const DatedFacts = require('../public/assets/dated-facts.js');
  const store = DatedFacts.create(data);
  const rel = 'public/delaware-i95-tolls/index.html';
  const html = fs.readFileSync(path.join(__dirname,'..',rel),'utf8');
  const phrases = data.pages[rel].phrases;
  const before = bakePage(html, phrases, data, '2027-01-31');
  const after = bakePage(before, phrases, data, '2027-02-01');
  assert.match(before, /In effect since Apr 1, 2025; next scheduled change Feb 1, 2027/);
  assert.match(before, /pays \$5\.00 with an out-of-state E-ZPass, \$4\.75 with a Delaware or New Jersey E-ZPass, and \$6\.00 in cash/);
  assert.match(after, /In effect since Feb 1, 2027;/);
  assert.match(after, /pays \$6\.00 with an out-of-state E-ZPass, \$5\.75 with a Delaware or New Jersey E-ZPass, and \$7\.00 in cash/);
  assert.doesNotMatch(after, /next scheduled change Feb 1, 2027/);
  for (const [day, expected] of [['2027-01-31',[4.75,5,6]],['2027-02-01',[5.75,6,7]]]) {
    assert.deepEqual(['deNjEzPass','otherEzPass','cash'].map(key=>store.valueOn('de-memorial-bridge',key,day)),expected);
  }
  assert.equal(bakePage(after, phrases, data, '2027-02-01'),after);
  assert.equal(bakePage(after, phrases, data, '2027-01-31'),before);
});

test('publisher retains failed-test proposals for human review, never a silent success', () => {
  const fs = require('node:fs');
  const yaml = fs.readFileSync(path.join(__dirname,'..','.github/workflows/dated-facts-watch.yml'),'utf8');
  const prepare = yaml.split('- name: Prepare and test proposal without write credentials')[1].split('- name: Transfer checked proposal and report')[0];
  const publish = yaml.split('- name: Publish checked patch to the single proposal branch')[1].split('- name: Open, update or close the tracking issue')[0];
  assert.match(prepare,/tests=failed/);
  assert.match(prepare,/tests=passed/);
  assert.match(prepare,/git diff --binary/);
  assert.match(prepare,/ready=true/);
  assert.doesNotMatch(prepare,/tests failed[^\n]*\n[ \t]*echo "ready=false"/);
  assert.match(publish,/TEST_RESULT/);
  assert.match(publish,/FAILED.*[Dd]o not merge/);
  assert.match(publish,/gh pr create --draft/);
  assert.match(publish,/gh pr ready "\$existing" --undo/);
  assert.doesNotMatch(publish,/gh pr merge|--auto/);
});

test('Delaware effective-date-only source change is detected and never inferred from unchanged rates', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const { pathToFileURL } = require('node:url');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dated-facts-effective-date-'));
  const script = path.join(root, 'scripts/dated-facts.mjs');
  const target = path.join(root, 'data/dated-facts/facts.json');
  const source = 'Phase II rate adjustments will now take effect on March 1, 2027. Local E-ZPass $5.75 Other E-ZPass $6.00 Cash/Video $7.00';
  const original = {
    schemaVersion: 1,
    facts: {
      fixture: {
        label: 'Delaware Memorial Bridge fixture',
        source: { name: 'DRBA fixture', url: 'https://example.invalid/drba' },
        lastVerified: '2026-12-10',
        schedule: [
          { from: '2025-04-01', value: { local: 5.75, other: 6, cash: 7 } },
          { from: '2027-02-01', value: { local: 5.75, other: 6, cash: 7 } },
        ],
        watch: {
          expect: ['5.75', '6.00', '7.00'],
          anchors: {
            local: 'Local E-ZPass $',
            other: 'Other E-ZPass $',
            cash: 'Cash/Video $',
          },
          effectiveDates: [{
            from: '2027-02-01',
            expect: 'Phase II rate adjustments will now take effect on February 1, 2027',
          }],
        },
      },
    },
  };
  try {
    for (const file of ['scripts/dated-facts.mjs', 'public/assets/dated-facts.js']) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.copyFileSync(path.join(__dirname, '..', file), path.join(root, file));
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(original));
    const run = (...args) => spawnSync(process.execPath, ['--input-type=module', '-e',
      'globalThis.fetch=async()=>new Response(' + JSON.stringify(source) + '); process.argv=[process.execPath,' +
      JSON.stringify(script) + ',...' + JSON.stringify(args) + ']; await import(' +
      JSON.stringify(pathToFileURL(script).href) + ');'], { encoding: 'utf8' });
    const watch = run('watch', '--strict');
    assert.equal(watch.status, 1, watch.stdout + watch.stderr);
    assert.match(watch.stdout, /effective date/i);

    const proposal = run('propose', '--date', '2026-12-11');
    assert.equal(proposal.status, 0, proposal.stderr);
    assert.match(proposal.stdout, /effective date/i);
    assert.match(proposal.stdout, /not inferred|not proposed|check.*by hand/i);
    const after = JSON.parse(fs.readFileSync(target, 'utf8')).facts.fixture;
    assert.deepEqual(after.schedule, original.facts.fixture.schedule);
    assert.equal(after.lastVerified, original.facts.fixture.lastVerified);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

