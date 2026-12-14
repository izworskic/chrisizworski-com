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
    fs.writeFileSync(target, JSON.stringify({
      schemaVersion: 1,
      facts: {
        fixture: {
          label: 'Fixture',
          source: { name: 'Fixture', url: 'https://example.invalid' },
          lastVerified: '2026-12-10',
          schedule: [{ from: '2026-01-01', value: { ez: 5, cash: 6 } }],
          watch: {
            expect: ['5.00', '6.00'],
            anchors: { ez: 'New E-ZPass $', cash: 'New cash $' },
            effectiveDates: [{ from: '2026-01-01', expect: 'effective January 1, 2026' }],
          },
        },
      },
    }));
    const run = (...args) => spawnSync(process.execPath, ['--input-type=module','-e',
      'globalThis.fetch=async()=>new Response("Historical E-ZPass $5.00 cash $6.00. New E-ZPass $5.50 New cash $6.50 effective January 1, 2026"); process.argv=[process.execPath,'+JSON.stringify(path.join(root,'scripts/dated-facts.mjs'))+',...'+JSON.stringify(args)+']; await import('+JSON.stringify(pathToFileURL(path.join(root,'scripts/dated-facts.mjs')).href)+');'], {encoding:'utf8'});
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
  const prepare = yaml.split('- name: Prepare and test proposal without write credentials')[1].split('- name: Validate proposal and seal result in the read-only job')[0];
  const publish = yaml.split('- name: Publish validated proposal to the single proposal branch')[1].split('- name: Open, update or close the tracking issue')[0];
  assert.match(prepare,/tests=failed/);
  assert.match(prepare,/tests=passed/);
  assert.match(prepare,/git diff --binary/);
  assert.match(prepare,/ready=true/);
  assert.doesNotMatch(prepare,/tests failed[^\n]*\n[ \t]*echo "ready=false"/);
  assert.match(publish,/TEST_RESULT/);
  assert.match(publish,/FAILED.*[Dd]o not merge/);
  assert.match(publish,/gh pr create --draft/);
  assert.ok(publish.includes('gh pr ready "$number" --undo'));
  assert.doesNotMatch(publish,/gh pr merge|--auto/);
});

test('Delaware date-text-only source change creates a review proposal without changing schedule or expectation', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const { pathToFileURL } = require('node:url');
  const { dateTextSnapshot } = await mod();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dated-facts-text-snapshot-'));
  const script = path.join(root, 'scripts/dated-facts.mjs');
  const target = path.join(root, 'data/dated-facts/facts.json');
  const check = {
    from: '2027-02-01',
    expect: 'Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const baselineSource = check.expect + '. Local E-ZPass $5.75 Other E-ZPass $6.00 Cash/Video $7.00';
  check.textSnapshot = dateTextSnapshot(check, baselineSource).fingerprint;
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
          effectiveDates: [check],
        },
      },
    },
  };
  const source = 'As noted in the next paragraph, Phase II toll tariff changes are rescheduled to March 1, 2027. ' +
    check.expect + '. Local E-ZPass $5.75 Other E-ZPass $6.00 Cash/Video $7.00';
  try {
    for (const relative of ['scripts/dated-facts.mjs', 'public/assets/dated-facts.js']) {
      fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
      fs.copyFileSync(path.join(__dirname, '..', relative), path.join(root, relative));
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(original));
    const run = (...args) => spawnSync(process.execPath, ['--input-type=module', '-e',
      'globalThis.fetch=async()=>new Response(' + JSON.stringify(source) + '); process.argv=[process.execPath,' +
      JSON.stringify(script) + ',...' + JSON.stringify(args) + ']; await import(' +
      JSON.stringify(pathToFileURL(script).href) + ');'], { encoding: 'utf8' });
    const watch = run('watch', '--strict');
    assert.equal(watch.status, 1, watch.stdout + watch.stderr);
    assert.match(watch.stdout, /monitored source text requires human review/i);

    const proposal = run('propose', '--date', '2026-12-11');
    assert.equal(proposal.status, 0, proposal.stderr);
    assert.match(proposal.stdout, /monitored source text changed/i);
    assert.match(proposal.stdout, /no effective date was parsed/i);
    const after = JSON.parse(fs.readFileSync(target, 'utf8')).facts.fixture;
    assert.deepEqual(after.schedule, original.facts.fixture.schedule);
    assert.equal(after.lastVerified, original.facts.fixture.lastVerified);
    assert.deepEqual(after.watch.expect, original.facts.fixture.watch.expect);
    assert.notEqual(after.watch.effectiveDates[0].textSnapshot, check.textSnapshot);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('effective-date expectations are tied to schedule entries across dated source facts', async () => {
  const { loadData, watchSources } = await mod();
  const data = loadData();
  let count = 0;
  for (const [id, fact] of Object.entries(data.facts)) {
    for (const source of watchSources(fact)) {
      for (const check of source.effectiveDates || []) {
        count += 1;
        assert.ok(fact.schedule.some((entry) => entry.from === check.from), `${id}: ${check.from} is not scheduled`);
        assert.ok(typeof check.expect === 'string' && check.expect.length > 0, `${id}: missing source date expectation`);
      }
    }
  }
  assert.ok(count >= 20, `expected broad effective-date coverage, found ${count}`);
});

test('existing proposal selection rejects fork heads, wrong refs, stale SHAs and duplicate PRs', async () => {
  const { selectExistingProposal } = await mod();
  const repository = 'izworskic/chrisizworski-com';
  const branch = 'dated-facts/auto-fix';
  const valid = {
    number: 42, state: 'open',
    head: { ref: branch, sha: 'abc123', repo: { id: 123, full_name: repository } },
    base: { ref: 'main', repo: { id: 123, full_name: repository } },
  };
  assert.equal(selectExistingProposal([], repository, branch, 'main', ''), null);
  assert.equal(selectExistingProposal([valid], repository, branch, 'main', 'abc123'), valid);
  assert.throws(() => selectExistingProposal([valid, { ...valid, number: 43 }], repository, branch, 'main', 'abc123'), /ambiguous/);
  assert.throws(() => selectExistingProposal([{
    ...valid, head: { ...valid.head, repo: { full_name: 'izworskic/other-repo' } },
  }], repository, branch, 'main', 'abc123'), /expected open head/);
  assert.throws(() => selectExistingProposal([{
    ...valid, head: { ...valid.head, ref: 'other-bot-branch' },
  }], repository, branch, 'main', 'abc123'), /expected open head/);
  assert.throws(() => selectExistingProposal([{
    ...valid, base: { ...valid.base, repo: { ...valid.base.repo, full_name: 'someone/else' } },
  }], repository, branch, 'main', 'abc123'), /expected open head/);
  assert.throws(() => selectExistingProposal([{
    ...valid, head: { ...valid.head, repo: { ...valid.head.repo, id: 999 } },
  }], repository, branch, 'main', 'abc123'), /expected open head/);
  assert.throws(() => selectExistingProposal([valid], repository, branch, 'main', 'different-sha'), /head SHA/);
});

async function makeArtifactFixture() {
  const { renderAsset, bakePage, dateTextSnapshot } = await mod();
  const page = 'public/fixture/index.html';
  const expectedBakeDay = '2026-12-11';
  const filler = 'x'.repeat(600);
  const baseSourceText = 'E-ZPass $5.00 Cash $6.00 ' + filler + ' effective January 1, 2026';
  const proposalSourceText = 'E-ZPass $5.50 Cash $6.50 ' + filler + ' effective January 1, 2026';
  const dateCheck = { from: '2026-01-01', expect: 'effective January 1, 2026' };
  dateCheck.textSnapshot = dateTextSnapshot(dateCheck, baseSourceText).fingerprint;
  const baseData = {
    schemaVersion: 1,
    facts: {
      fixture: {
        label: 'Fixture toll',
        source: { name: 'Fixture source', url: 'https://example.invalid/rates' },
        lastVerified: '2026-12-10',
        schedule: [{ from: '2026-01-01', value: { ez: 5, cash: 6 } }],
        watch: {
          expect: ['5.00', '6.00'],
          anchors: { ez: 'E-ZPass $', cash: 'Cash $' },
          effectiveDates: [dateCheck],
        },
      },
    },
    pages: { [page]: { phrases: [] } },
  };
  const proposalData = structuredClone(baseData);
  proposalData.facts.fixture.schedule.push({ from: '2026-12-11', value: { ez: 5.5, cash: 6.5 } });
  proposalData.facts.fixture.lastVerified = '2026-12-11';
  proposalData.facts.fixture.watch.expect = ['5.50', '6.50'];
  proposalData.facts.fixture.watch.effectiveDates[0].textSnapshot =
    dateTextSnapshot(dateCheck, proposalSourceText).fingerprint;
  const baseHtml = '<!doctype html><html><head><meta charset="utf-8"></head><body>Rates</body></html>';
  const baseFiles = {
    'data/dated-facts/facts.json': JSON.stringify(baseData, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(baseData),
    [page]: baseHtml,
  };
  const proposalFiles = {
    'data/dated-facts/facts.json': JSON.stringify(proposalData, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(proposalData),
    [page]: bakePage(baseHtml, [], proposalData, expectedBakeDay),
  };
  return {
    baseData, proposalData, baseFiles, proposalFiles, expectedBakeDay,
    changedPaths: ['data/dated-facts/facts.json', 'public/assets/dated-facts-data.js', page],
    page,
    baseSourceText,
    proposalSourceText,
    sourceEvidence: {
      'https://example.invalid/rates': proposalSourceText,
    },
  };
}

test('artifact validator accepts a monitored schedule and rejects JS or HTML tampering', async () => {
  const { validateProposalArtifacts } = await mod();
  const initial = await makeArtifactFixture();
  initial.proposalData.facts.fixture.schedule = [{
    from: '2026-01-01',
    value: { ez: 5.5, cash: 6.5 },
  }];
  const fixture = await rebuildArtifactFixture(initial);
  const valid = validateProposalArtifacts(fixture);
  assert.equal(valid.changedFacts, 1);
  assert.equal(valid.expectedBakeDay, fixture.expectedBakeDay);

  const badJson = { ...fixture.proposalFiles };
  badJson['data/dated-facts/facts.json'] += ' ';
  assert.throws(() => validateProposalArtifacts({ ...fixture, proposalFiles: badJson }), /facts.json is not canonical/);

  const badAsset = { ...fixture.proposalFiles };
  badAsset['public/assets/dated-facts-data.js'] += '\nthrow new Error("untrusted artifact");\n';
  assert.throws(() => validateProposalArtifacts({ ...fixture, proposalFiles: badAsset }), /generated data asset/);

  const badHtml = { ...fixture.proposalFiles };
  badHtml[fixture.page] = badHtml[fixture.page].replace('Rates', 'Injected markup');
  assert.throws(() => validateProposalArtifacts({ ...fixture, proposalFiles: badHtml }), /generated HTML/);
});

test('artifact validator rejects fact metadata edits and unaccounted generated paths', async () => {
  const { renderAsset, bakePage, validateProposalArtifacts } = await mod();
  const initial = await makeArtifactFixture();
  initial.proposalData.facts.fixture.schedule = [{
    from: '2026-01-01',
    value: { ez: 5.5, cash: 6.5 },
  }];
  const fixture = await rebuildArtifactFixture(initial);
  const changedSource = structuredClone(fixture.proposalData);
  changedSource.facts.fixture.source.url = 'https://attacker.invalid/other';
  const changedFiles = {
    ...fixture.proposalFiles,
    'data/dated-facts/facts.json': JSON.stringify(changedSource, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(changedSource),
    [fixture.page]: bakePage(fixture.baseFiles[fixture.page], [], changedSource, fixture.expectedBakeDay),
  };
  assert.throws(() => validateProposalArtifacts({
    ...fixture, proposalData: changedSource, proposalFiles: changedFiles,
  }), /immutable fact metadata/);
  assert.throws(() => validateProposalArtifacts({
    ...fixture, changedPaths: [...fixture.changedPaths, 'public/extra.html'],
  }), /staged paths do not exactly equal/);
});

test('publisher validates generated artifact content and exact PR identity before PR mutations', () => {
  const fs = require('node:fs');
  const yaml = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/dated-facts-watch.yml'), 'utf8');
  const watchJob = yaml.split(/\n  publish:\n/)[0];
  const validation = watchJob.split('- name: Validate proposal and seal result in the read-only job')[1]
    ?.split('- name: Upload immutable validated proposal')[0] || '';
  const validator = fs.readFileSync(path.join(__dirname, '..', 'scripts/validate-dated-facts-proposal.mjs'), 'utf8');
  const publishJob = yaml.split(/\n  publish:\n/)[1] || '';
  const publish = publishJob.split('- name: Publish validated proposal to the single proposal branch')[1]
    ?.split('- name: Open, update or close the tracking issue')[0] || '';
  assert.ok(validation.includes('node scripts/validate-dated-facts-proposal.mjs'));
  assert.ok(validation.includes('git apply --cached'));
  assert.ok(validation.includes('git diff --cached --summary'));
  assert.ok(validator.includes('validateProposalArtifacts'));
  assert.ok(validator.includes('BAKE_DAY'));
  assert.ok(validator.includes('const allowed = new Set'));
  assert.ok(validator.indexOf('const changedPaths = validateStagedPatch(baseData);') <
    validator.indexOf("await import('./dated-facts.mjs')"));
  assert.doesNotMatch(validation, /GH_TOKEN/);
  assert.doesNotMatch(validator, /GH_TOKEN/);
  assert.ok(validator.includes("read(':data/dated-facts/facts.json')"));
  assert.ok(publish.includes('GH_TOKEN'));
  assert.ok(publish.includes('VALIDATED_TREE'));
  assert.ok(publish.includes('git write-tree'));
  assert.ok(publish.includes('gh api --paginate --slurp'));
  assert.doesNotMatch(publish, /selectExistingProposal|import\(['"]\.\/dated-facts\.mjs/);
  assert.ok(publish.includes('head=$owner:$branch'));
  assert.ok(publish.includes('headRepo !== repository'));
  assert.ok(publish.includes('baseRepo !== repository'));
  assert.ok(publish.includes('!expected || pr.head?.sha !== expected'));
  const initialSelection = publish.indexOf('existing=$(select_existing_pr "$old"');
  const draft = publish.indexOf('gh pr ready');
  const afterPushSelection = publish.indexOf('existing_after=$(select_existing_pr "$new_head"');
  const edit = publish.indexOf('gh pr edit');
  const beforeCreateSelection = publish.indexOf('existing=$(select_existing_pr "$new_head"');
  const create = publish.indexOf('gh pr create --draft');
  assert.ok(initialSelection >= 0 && initialSelection < draft, 'identity must be checked before draft conversion');
  assert.ok(afterPushSelection >= 0 && afterPushSelection < edit, 'identity must be checked before editing');
  assert.ok(beforeCreateSelection >= 0 && beforeCreateSelection < create, 'identity must be checked before creating a draft');
});


 
test('artifact validator rejects a proposal that removes the SunPass Mini fact’s only monitoring expectation', async () => {
  const fs = require('node:fs');
  const { loadData, renderAsset, bakePage, validateProposalArtifacts } = await mod();
  const baseData = loadData();
  const id = 'fl-sunpass-mini-states';
  const before = baseData.facts[id];
  assert.ok(before.watch.expect.length > 0);
  assert.equal(before.watch.anchors, undefined);
  assert.equal(before.watch.effectiveDates, undefined);

  const proposalData = structuredClone(baseData);
  proposalData.facts[id].watch.expect = [];
  proposalData.facts[id].lastVerified = '2026-12-11';
  assert.ok(proposalData.facts[id].lastVerified > before.lastVerified);

  const expectedBakeDay = '2026-12-11';
  const baseFiles = {
    'data/dated-facts/facts.json': JSON.stringify(baseData, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(baseData),
  };
  const proposalFiles = {
    'data/dated-facts/facts.json': JSON.stringify(proposalData, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(proposalData),
  };
  const changedPaths = ['data/dated-facts/facts.json'];
  if (proposalFiles['public/assets/dated-facts-data.js'] !== baseFiles['public/assets/dated-facts-data.js']) {
    changedPaths.push('public/assets/dated-facts-data.js');
  }
  for (const [rel, config] of Object.entries(baseData.pages || {})) {
    const html = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    baseFiles[rel] = html;
    proposalFiles[rel] = bakePage(html, config.phrases, proposalData, expectedBakeDay);
    if (proposalFiles[rel] !== html) changedPaths.push(rel);
  }

  assert.deepEqual(proposalFiles['public/assets/dated-facts-data.js'], renderAsset(proposalData));
  assert.ok(changedPaths.every((rel) => rel === 'data/dated-facts/facts.json' ||
    rel === 'public/assets/dated-facts-data.js' || Object.hasOwn(baseData.pages, rel)));
  assert.throws(() => validateProposalArtifacts({
    baseData, proposalData, baseFiles, proposalFiles, changedPaths, expectedBakeDay,
  }), /watch\.expect|monitor/i);
});

test('every future schedule entry has a source-backed effective-date monitor', async () => {
  const { loadData, watchSources } = await mod();
  const data = loadData();
  const today = new Date().toISOString().slice(0, 10);
  for (const [id, fact] of Object.entries(data.facts)) {
    const sources = watchSources(fact);
    const checks = sources.flatMap((source) =>
      (source.effectiveDates || []).map((check) => ({ ...check, url: source.url })));
    for (const check of checks) {
      assert.ok(typeof check.url === 'string' && /^https:\/\//.test(check.url), id + ': date monitor has no HTTPS source');
      assert.ok(typeof check.expect === 'string' && check.expect.trim(), id + ': date monitor has no source expectation');
      assert.ok(fact.schedule.some((entry) => entry.from === check.from), id + ': ' + check.from + ' is not scheduled');
    }
    for (const entry of (fact.schedule || []).filter((item) => item.from > today)) {
      assert.ok(checks.some((check) => check.from === entry.from),
        id + ': future schedule entry ' + entry.from + ' has no source-backed effective-date monitor');
    }
  }

  const ohio = data.facts['oh-turnpike-full'];
  const ohioPdf = 'https://www.ohioturnpike.org/docs/default-source/schedule-of-tolls/new-toll-system/2027-schedule-of-tolls---new-toll-system.pdf';
  const ohioMonitor = watchSources(ohio).find((source) => source.url === ohioPdf);
  assert.ok(ohioMonitor, 'Ohio 2027 date and rates must be monitored against the linked 37-page Commission PDF');
  assert.equal(ohioMonitor.reviewOnly, true, 'the PDF is a full-source review trigger, not an automatic numeric anchor');
  assert.ok(ohioMonitor.expect.includes('E-ZPass'));
  assert.ok(ohioMonitor.expect.includes('Cash/Credit Card'));
  const ohio2027 = ohioMonitor.effectiveDates.find((check) => check.from === '2027-01-01');
  assert.equal(ohio2027.expect, 'Effective on January 1, 2027');
  assert.match(ohio2027.textSnapshot, /^source-sha256:[a-f0-9]{64}$/);
});


async function rebuildArtifactFixture(fixture) {
  const { renderAsset, bakePage } = await mod();
  const baseFiles = {
    ...fixture.baseFiles,
    'data/dated-facts/facts.json': JSON.stringify(fixture.baseData, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(fixture.baseData),
  };
  const proposalFiles = {
    ...fixture.proposalFiles,
    'data/dated-facts/facts.json': JSON.stringify(fixture.proposalData, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(fixture.proposalData),
  };
  const changedPaths = ['data/dated-facts/facts.json'];
  if (proposalFiles['public/assets/dated-facts-data.js'] !== baseFiles['public/assets/dated-facts-data.js']) {
    changedPaths.push('public/assets/dated-facts-data.js');
  }
  for (const [rel, config] of Object.entries(fixture.baseData.pages || {})) {
    const html = baseFiles[rel];
    proposalFiles[rel] = bakePage(html, config.phrases, fixture.proposalData, fixture.expectedBakeDay);
    if (proposalFiles[rel] !== html) changedPaths.push(rel);
  }
  return { ...fixture, baseFiles, proposalFiles, changedPaths };
}

test('artifact validator rejects schedule changes for facts without source anchors', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  delete fixture.baseData.facts.fixture.watch.anchors;
  delete fixture.proposalData.facts.fixture.watch.anchors;
  fixture.proposalData.facts.fixture.watch.expect = [...fixture.baseData.facts.fixture.watch.expect];
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /anchor|source evidence|schedule/i);
});

test('artifact validator rejects lastVerified advancement into the future without a verification', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  fixture.proposalData.facts.fixture.schedule = structuredClone(fixture.baseData.facts.fixture.schedule);
  fixture.proposalData.facts.fixture.watch.expect = [...fixture.baseData.facts.fixture.watch.expect];
  fixture.proposalData.facts.fixture.lastVerified = '2099-01-01';
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /lastVerified|future|verification/i);
});

test('artifact validator recomputes the Colorado traction total instead of trusting the staged total', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  fixture.baseData.facts.fixture = {
    label: 'Colorado traction composite',
    source: { name: 'Fixture source', url: 'https://example.invalid/colorado' },
    lastVerified: '2026-12-10',
    schedule: [{ from: '2026-01-01', value: { fine: 50, surcharge: 17, total: 67 } }],
    watch: {
      derive: 'co-traction-total',
      anchors: { fine: 'fine $', surcharge: 'surcharge $' },
      expect: ['$50 fine and a $17 surcharge'],
    },
  };
  fixture.proposalData = structuredClone(fixture.baseData);
  const proposed = fixture.proposalData.facts.fixture;
  proposed.schedule[0].value.fine = 51;
  proposed.schedule[0].value.surcharge = 18;
  proposed.lastVerified = fixture.expectedBakeDay;
  proposed.watch.expect = ['51.00', '18.00', '$51 fine and a $18 surcharge'];
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /derived|total/i);
});

test('artifact validator recomputes every Pennsylvania Turnpike derived rate and trip estimate in every schedule entry', async () => {
  const { validateProposalArtifacts, loadData } = await mod();
  const sourceFact = loadData().facts['pa-turnpike-rate'];
  const acceptedStaleFields = [];
  const unexpectedRejections = [];
  for (const [entryIndex, baseEntry] of sourceFact.schedule.entries()) {
    for (const field of ['platePerMile', 'plateSegment', 'exampleEz', 'examplePlate']) {
      const fixture = await makeArtifactFixture();
      fixture.baseData.facts.fixture = {
        ...structuredClone(sourceFact),
        schedule: [structuredClone(baseEntry)],
      };
      fixture.proposalData = structuredClone(fixture.baseData);
      const proposed = fixture.proposalData.facts.fixture;
      const value = proposed.schedule[0].value;
      value.ezPerMile = Number((value.ezPerMile + 0.001).toFixed(3));
      value.ezSegment = Number((value.ezSegment + 0.01).toFixed(2));
      value.platePerMile = Number((value.ezPerMile * value.plateMultiplier).toFixed(6));
      value.plateSegment = Number((value.ezSegment * value.plateMultiplier).toFixed(2));
      value.exampleEz = Math.ceil((269 * value.ezPerMile + 19 * value.ezSegment) * 100 - 1e-8) / 100;
      value.examplePlate = Number((value.exampleEz * value.plateMultiplier).toFixed(2));
      value[field] = Number((value[field] + 0.01).toFixed(6));
      proposed.lastVerified = fixture.expectedBakeDay;
      const payload = await rebuildArtifactFixture(fixture);
      try {
        validateProposalArtifacts(payload);
        acceptedStaleFields.push(entryIndex + ':' + field);
      } catch (error) {
        if (!/derived/i.test(error.message)) {
          unexpectedRejections.push({ entryIndex, field, message: error.message });
        }
      }
    }
  }
  assert.deepEqual(acceptedStaleFields, [], 'validator accepted stale derived fields: ' + acceptedStaleFields.join(', '));
  assert.deepEqual(unexpectedRejections, [], 'derived tampering was rejected for the wrong reason: ' + JSON.stringify(unexpectedRejections));
});
test('artifact validator enforces future-date monitor coverage on the proposed schedule', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  const proposed = fixture.proposalData.facts.fixture;
  proposed.schedule = structuredClone(fixture.baseData.facts.fixture.schedule);
  proposed.schedule.push({ from: '2027-01-01', value: { ez: 5.5, cash: 6.5 } });
  proposed.lastVerified = fixture.expectedBakeDay;
  proposed.watch.expect = ['5.50', '6.50'];
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /future.*monitor|source-backed.*date|effective-date monitor/i);
});

test('artifact validator rejects anchored schedule values that disagree with fresh source evidence', async () => {
  const { dateTextSnapshot, validateProposalArtifacts } = await mod();
  const initial = await makeArtifactFixture();
  initial.proposalData.facts.fixture.schedule = [{
    from: '2026-01-01',
    value: { ez: 5.5, cash: 6.5 },
  }];
  const fixture = await rebuildArtifactFixture(initial);
  const mismatchedSource = 'E-ZPass $5.40 Cash $6.40 ' + 'x'.repeat(600) + ' effective January 1, 2026';
  fixture.sourceEvidence['https://example.invalid/rates'] = mismatchedSource;
  fixture.proposalData.facts.fixture.watch.effectiveDates[0].textSnapshot =
    dateTextSnapshot(fixture.proposalData.facts.fixture.watch.effectiveDates[0], mismatchedSource).fingerprint;
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /source|anchor|evidence|proposal/i);
});

test('artifact validator rejects lastVerified advancement without a source-backed change', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  fixture.proposalData.facts.fixture.schedule = structuredClone(fixture.baseData.facts.fixture.schedule);
  fixture.proposalData.facts.fixture.watch.expect = [...fixture.baseData.facts.fixture.watch.expect];
  fixture.proposalData.facts.fixture.lastVerified = fixture.expectedBakeDay;
  fixture.proposalData.facts.fixture.watch.effectiveDates[0].textSnapshot =
    fixture.baseData.facts.fixture.watch.effectiveDates[0].textSnapshot;
  fixture.sourceEvidence['https://example.invalid/rates'] = fixture.baseSourceText;
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /source|verification|no change/i);
});


test('artifact validator rejects a generated same-day date without source-text monitor coverage', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  fixture.proposalData.facts.fixture.schedule = [
    ...structuredClone(fixture.baseData.facts.fixture.schedule),
    { from: fixture.expectedBakeDay, value: { ez: 5.5, cash: 6.5 } },
  ];
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /schedule date|source-text monitor/i);
});

test('artifact validator permits a human-selected date only with source-text monitor coverage', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  const proposed = fixture.proposalData.facts.fixture;
  // Simulate the generated same-day entry, then the human correction to the
  // source-backed date. Replacing the existing latest entry avoids duplicate dates.
  proposed.schedule = [
    ...structuredClone(fixture.baseData.facts.fixture.schedule),
    { from: fixture.expectedBakeDay, value: { ez: 5.5, cash: 6.5 } },
  ];
  proposed.schedule = [{
    from: '2026-01-01',
    value: { ez: 5.5, cash: 6.5 },
  }];
  const payload = await rebuildArtifactFixture(fixture);
  assert.doesNotThrow(() => validateProposalArtifacts(payload));
});

test('artifact validator rejects changed anchored facts without an effective-date monitor', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  delete fixture.baseData.facts.fixture.watch.effectiveDates;
  delete fixture.proposalData.facts.fixture.watch.effectiveDates;
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /schedule date|source-text monitor/i);
});

// Sixth-round reproductions: the detector observes changed source text, not its
// date format, wording, grammatical construction, subject tokens or discourse.
const roundSixEscapes = [
  ['meta-discourse: next paragraph', 'As noted in the next paragraph, Phase II rate adjustments are rescheduled to March 1, 2027.'],
  ['meta-discourse: following section', 'The following section clarifies that Phase II rate adjustments were rescheduled to March 1, 2027.'],
  ['meta-discourse: later update', 'A later update confirms Phase II rate adjustments are set for March 1, 2027.'],
  ['meta-discourse: next sentence', 'In the next sentence, Phase II rate adjustments are rescheduled to March 1, 2027.'],
  ['day-first date', 'Phase II rate adjustments are rescheduled for 1 March 2027.'],
  ['dotted numeric date', 'Phase II rate adjustments will take effect on 03.01.2027.'],
  ['year-first slash date', 'Phase II rate adjustments will take effect on 2027/03/01.'],
  ['ordinal short-year date', 'Phase II rate adjustments are rescheduled to March 1st, ’27.'],
  ['subject paraphrase', 'Phase II toll tariff changes are rescheduled to March 1, 2027.'],
];

test('change detection flags all nine sixth-round escapes without interpreting dates or subjects', async () => {
  const { dateTextSnapshot, effectiveDateTextChanges } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const baseline = check.expect + '. Rates remain listed below.';
  check.textSnapshot = dateTextSnapshot(check, baseline).fingerprint;
  const fact = { schedule: [
    { from: '2025-04-01' },
    { from: '2027-02-01' },
    { from: '2027-03-01' },
  ] };
  const source = { effectiveDates: [check] };
  for (const [label, statement] of roundSixEscapes) {
    const changedText = statement + ' ' + check.expect + '. Rates remain listed below.';
    const flagged = effectiveDateTextChanges(fact, source, changedText);
    assert.equal(flagged.length, 1, label);
    assert.equal(flagged[0].reason, 'text-changed', label);
  }
});

test('unchanged source, historical context and distinct periods remain unchanged', async () => {
  const { dateTextSnapshot, effectiveDateTextChanges } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const unchanged = [
    'Archived wording: Phase II rates were scheduled for March 1, 2027.',
    'Phase I bridge rates have applied since April 1, 2025.',
    'The Phase III tariff study remains under review.',
    'The next scheduled rate step is January 1, 2028.',
    check.expect + '.',
  ].join(' ');
  check.textSnapshot = dateTextSnapshot(check, unchanged).fingerprint;
  const fact = { schedule: [{ from: '2025-04-01' }, { from: check.from }, { from: '2027-03-01' }] };
  assert.deepEqual(effectiveDateTextChanges(fact, { effectiveDates: [check] }, unchanged), []);
});

test('whitespace and markup-only reflows normalize identically; punctuation changes do not', async () => {
  const { normalizeWatchedSourceText, dateTextSnapshot, effectiveDateTextChanges } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const baseline = '<p>The Phase II rate adjustments will now take effect on February 1, 2027.</p>';
  const reflowed = '<div> The Phase II rate adjustments\n will now take effect on February 1, 2027. </div>';
  assert.equal(normalizeWatchedSourceText(baseline), normalizeWatchedSourceText(reflowed));
  const attributeOrderBaseline = '<time datetime="2027-02-01" data-effective-date="2027-02-01">February 1, 2027</time>';
  const attributeOrderReflow = "<time data-effective-date='2027-02-01' datetime='2027-02-01'> February 1, 2027 </time>";
  assert.equal(normalizeWatchedSourceText(attributeOrderBaseline), normalizeWatchedSourceText(attributeOrderReflow));
  check.textSnapshot = dateTextSnapshot(check, baseline).fingerprint;
  const fact = { schedule: [{ from: check.from }] };
  const source = { effectiveDates: [check] };
  assert.deepEqual(effectiveDateTextChanges(fact, source, reflowed), []);
  const punctuationChanged = 'The Phase II rate adjustments will now take effect on February 1 2027.';
  assert.equal(effectiveDateTextChanges(fact, source, punctuationChanged)[0].reason, 'anchor-missing');
});

test('missing and ambiguous exact text anchors remain review-required', async () => {
  const { dateTextSnapshot, effectiveDateTextChanges } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const baseline = check.expect + '.';
  check.textSnapshot = dateTextSnapshot(check, baseline).fingerprint;
  const fact = { schedule: [{ from: check.from }] };
  const source = { effectiveDates: [check] };
  assert.equal(effectiveDateTextChanges(fact, source, 'The new tariff date is under review.')[0].reason, 'anchor-missing');
  assert.equal(effectiveDateTextChanges(fact, source, baseline + ' ' + baseline)[0].reason, 'anchor-ambiguous');
});

test('artifact validator accepts a fresh text-only snapshot proposal without changing schedule or verification', async () => {
  const { dateTextSnapshot, validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  const proposed = fixture.proposalData.facts.fixture;
  const baseline = fixture.baseData.facts.fixture;
  proposed.schedule = structuredClone(baseline.schedule);
  proposed.lastVerified = baseline.lastVerified;
  proposed.watch.expect = [...baseline.watch.expect];
  const changedText = fixture.baseSourceText.replace(
    'effective January 1, 2026',
    'effective January 1, 2026 — updated source publication note'
  );
  proposed.watch.effectiveDates[0].textSnapshot =
    dateTextSnapshot(proposed.watch.effectiveDates[0], changedText).fingerprint;
  fixture.sourceEvidence['https://example.invalid/rates'] = changedText;
  const payload = await rebuildArtifactFixture(fixture);
  const result = validateProposalArtifacts(payload);
  assert.equal(result.changedFacts, 1);
  assert.deepEqual(proposed.schedule, baseline.schedule);
  assert.equal(proposed.lastVerified, baseline.lastVerified);
  assert.deepEqual(proposed.watch.expect, baseline.watch.expect);
});

test('artifact validator rejects stale or tampered source-text snapshots', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  const proposed = fixture.proposalData.facts.fixture;
  const baseline = fixture.baseData.facts.fixture;
  proposed.schedule = structuredClone(baseline.schedule);
  proposed.lastVerified = baseline.lastVerified;
  proposed.watch.expect = [...baseline.watch.expect];
  proposed.watch.effectiveDates[0].textSnapshot = 'source-sha256:' + '0'.repeat(64);
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /snapshot does not match freshly fetched source text/i);
});

test('snapshot-only proposals cannot conceal changed numeric anchors', async () => {
  const { dateTextSnapshot, validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  const proposed = fixture.proposalData.facts.fixture;
  const baseline = fixture.baseData.facts.fixture;
  proposed.schedule = structuredClone(baseline.schedule);
  proposed.lastVerified = baseline.lastVerified;
  proposed.watch.expect = [...baseline.watch.expect];
  const changedText = 'E-ZPass $5.50 Cash $6.50 ' + 'x'.repeat(600) +
    ' effective January 1, 2026 — updated source publication note';
  proposed.watch.effectiveDates[0].textSnapshot =
    dateTextSnapshot(proposed.watch.effectiveDates[0], changedText).fingerprint;
  fixture.sourceEvidence['https://example.invalid/rates'] = changedText;
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /also changes numeric anchors/i);
});


test('snapshot-only single-source proposals cannot clear numeric schedules without anchors', async () => {
  const { dateTextSnapshot, validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  const proposed = fixture.proposalData.facts.fixture;
  const baseline = fixture.baseData.facts.fixture;
  proposed.schedule = structuredClone(baseline.schedule);
  proposed.lastVerified = baseline.lastVerified;
  proposed.watch.expect = [...baseline.watch.expect];
  delete baseline.watch.anchors;
  delete proposed.watch.anchors;
  const changedText = 'E-ZPass $5.50 Cash $6.50 Historical E-ZPass $5.00 Cash $6.00 ' +
    'x'.repeat(600) + ' effective January 1, 2026';
  proposed.watch.effectiveDates[0].textSnapshot =
    dateTextSnapshot(proposed.watch.effectiveDates[0], changedText).fingerprint;
  fixture.sourceEvidence['https://example.invalid/rates'] = changedText;
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /numeric schedule.*numeric anchors/i);
});

test('snapshot-only multi-source proposals cannot clear unanchored BATA-style rate changes', async () => {
  const { dateTextSnapshot, validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  const baseline = fixture.baseData.facts.fixture;
  const proposed = fixture.proposalData.facts.fixture;
  proposed.schedule = structuredClone(baseline.schedule);
  proposed.lastVerified = baseline.lastVerified;
  const sourceUrl = 'https://example.invalid/mtc-rates';
  const secondaryUrl = 'https://example.invalid/511-rates';
  const check = { from: '2026-01-01', expect: 'Toll Effective 1/1/2026' };
  const baselineText = 'Toll Effective 1/1/2026 Current E-ZPass $5.00 Cash $6.00';
  const changedText = 'Toll Effective 1/1/2026 Current E-ZPass $5.50 Cash $6.50 ' +
    'Historical E-ZPass $5.00 Cash $6.00';
  check.textSnapshot = dateTextSnapshot(check, baselineText).fingerprint;
  baseline.watch = {
    sources: [
      { url: sourceUrl, expect: ['$5.00', '$6.00'], effectiveDates: [check] },
      { url: secondaryUrl, expectCurrent: [{ key: 'ez', format: 'usd' }] },
    ],
  };
  proposed.watch = structuredClone(baseline.watch);
  proposed.watch.sources[0].effectiveDates[0].textSnapshot =
    dateTextSnapshot(check, changedText).fingerprint;
  fixture.sourceEvidence = {
    [sourceUrl]: changedText,
    [secondaryUrl]: 'Current E-ZPass $5.50',
  };
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /numeric schedule.*numeric anchors/i);
});



test('unavailable unchanged source monitors remain warnings, but changed entries still require fresh evidence', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  fixture.proposalData.facts.fixture.schedule = [
    { from: '2026-01-01', value: { ez: 5.5, cash: 6.5 } },
  ];
  const warningFact = {
    label: 'Unchanged Indiana warning fixture',
    source: { name: 'Unavailable source fixture', url: 'https://example.invalid/indiana' },
    lastVerified: '2026-12-10',
    schedule: [
      { from: '2025-01-01', value: { rate: 1 } },
      { from: '2027-01-01', value: { rate: 1 } },
      { from: '2027-02-01', value: { rate: 1 } },
    ],
    watch: {
      expect: ['rate 1'],
      effectiveDates: [
        { from: '2027-01-01', expect: 'scheduled toll rates' },
        { from: '2027-02-01', expect: 'scheduled toll rates' },
      ],
    },
  };
  fixture.baseData.facts['unavailable-warning'] = structuredClone(warningFact);
  fixture.proposalData.facts['unavailable-warning'] = structuredClone(warningFact);
  fixture.sourceEvidence['https://example.invalid/indiana'] = null;
  let payload = await rebuildArtifactFixture(fixture);
  assert.doesNotThrow(() => validateProposalArtifacts(payload));

  fixture.proposalData.facts['unavailable-warning'].schedule[2].value.rate = 2;
  fixture.proposalData.facts['unavailable-warning'].lastVerified = fixture.expectedBakeDay;
  payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /changed future schedule entry.*no readable source-text monitor/i);
});


test('source snapshot detects changes anywhere in the normalized monitored source', async () => {
  const { dateTextSnapshot, effectiveDateTextChanges } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const baseline = check.expect + ' ' + 'unchanged source body '.repeat(80);
  check.textSnapshot = dateTextSnapshot(check, baseline).fingerprint;
  const changed = check.expect + ' ' + 'unchanged source body '.repeat(80) + 'Footer publication note changed.';
  const fact = { schedule: [{ from: check.from }] };
  const flagged = effectiveDateTextChanges(fact, { effectiveDates: [check] }, changed);
  assert.equal(flagged[0].reason, 'text-changed');
});


test('semantic HTML attributes affect date fingerprints while markup-only reflows stay quiet', async () => {
  const { normalizeWatchedSourceText, dateTextSnapshot, effectiveDateTextChanges } = await mod();
  const cases = [
    {
      label: 'datetime',
      expect: 'February 1, 2027',
      before: '<time datetime="2027-02-01">February 1, 2027</time>',
      after: '<time datetime="2027-03-01">February 1, 2027</time>',
    },
    {
      label: 'href',
      expect: 'Official rate schedule',
      before: '<a href="/rates/2027-02-01.pdf">Official rate schedule</a>',
      after: '<a href="/rates/2027-03-01.pdf">Official rate schedule</a>',
    },
    {
      label: 'content',
      expect: 'Effective date',
      before: '<meta name="effective-date" content="2027-02-01">Effective date',
      after: '<meta name="effective-date" content="2027-03-01">Effective date',
    },
    {
      label: 'data-*',
      expect: 'Effective date',
      before: '<div data-effective-date="2027-02-01">Effective date</div>',
      after: '<div data-effective-date="2027-03-01">Effective date</div>',
    },
  ];
  for (const item of cases) {
    const check = { from: '2027-02-01', expect: item.expect };
    check.textSnapshot = dateTextSnapshot(check, item.before).fingerprint;
    const changes = effectiveDateTextChanges(
      { schedule: [{ from: check.from }] },
      { effectiveDates: [check] },
      item.after
    );
    assert.equal(changes.length, 1, item.label + ' attribute-only change must flag');
    assert.equal(changes[0].reason, 'text-changed', item.label);
  }
  const baseline = '<p>The Phase II rate adjustments will now take effect on February 1, 2027.</p>';
  const reflowed = '<div> The Phase II rate adjustments\n will now take effect on February 1, 2027. </div>';
  assert.equal(normalizeWatchedSourceText(baseline), normalizeWatchedSourceText(reflowed));
});

test('an unreachable date-monitor source remains a problem despite a healthy secondary source', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const { pathToFileURL } = require('node:url');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dated-facts-source-health-'));
  const script = path.join(root, 'scripts/dated-facts.mjs');
  const target = path.join(root, 'data/dated-facts/facts.json');
  const snapshots = path.join(root, 'snapshots.json');
  try {
    for (const relative of ['scripts/dated-facts.mjs', 'public/assets/dated-facts.js']) {
      fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
      fs.copyFileSync(path.join(__dirname, '..', relative), path.join(root, relative));
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const writeData = (sources) => fs.writeFileSync(target, JSON.stringify({
      schemaVersion: 1,
      facts: {
        fixture: {
          label: 'BATA source health fixture',
          source: { name: 'Fixture', url: 'https://example.invalid/blocked' },
          lastVerified: '2026-12-10',
          schedule: [
            { from: '2026-01-01', value: { rate: 5 } },
            { from: '2027-01-01', value: { rate: 5.5 } },
          ],
          watch: { sources },
        },
      },
    }, null, 2) + '\n');
    const run = () => spawnSync(process.execPath, ['--input-type=module', '-e',
      'globalThis.fetch=async(url)=>String(url).includes("/blocked") ? new Response("Forbidden",{status:403}) : new Response("Current toll $5.00",{status:200}); process.argv=[process.execPath,' +
      JSON.stringify(script) + ',...["watch","--strict","--snapshots-out",' + JSON.stringify(snapshots) + ']]; await import(' +
      JSON.stringify(pathToFileURL(script).href) + ');'], { encoding: 'utf8' });

    writeData([
      { url: 'https://example.invalid/healthy', expect: ['$5.00'] },
      { url: 'https://example.invalid/blocked', expect: ['$5.00'] },
    ]);
    const nonMonitoredWarning = run();
    assert.equal(nonMonitoredWarning.status, 0, nonMonitoredWarning.stdout + nonMonitoredWarning.stderr);
    assert.match(nonMonitoredWarning.stdout, /other source could not be read: HTTP 403/i);

    writeData([
      {
        url: 'https://example.invalid/blocked',
        expect: ['$5.00'],
        effectiveDates: [{
          from: '2026-01-01',
          expect: 'Toll Effective 1/1/2026',
          textSnapshot: 'source-sha256:' + 'a'.repeat(64),
        }],
      },
      { url: 'https://example.invalid/healthy', expect: ['$5.00'] },
    ]);
    const monitoredFailure = run();
    assert.equal(monitoredFailure.status, 1, monitoredFailure.stdout + monitoredFailure.stderr);
    assert.match(monitoredFailure.stdout, /date-monitor source.*HTTP 403/i);
    assert.match(monitoredFailure.stdout, /still show the expected figures/i);
    const report = JSON.parse(fs.readFileSync(snapshots, 'utf8'));
    assert.ok(report.some((item) => item.url === 'https://example.invalid/blocked' && item.state === 'unreachable'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test('normalizer retains meaningful value, title, src, alt, aria-label, name and property attributes', async () => {
  const { normalizeWatchedSourceText } = await mod();
  const cases = [
    ['value', '<input value="$5.00">', '<input value="$6.00">'],
    ['title', '<abbr title="Toll rate $5.00">Current</abbr>', '<abbr title="Toll rate $6.00">Current</abbr>'],
    ['src', '<img src="/rate-5.pdf" alt="rates">', '<img src="/rate-6.pdf" alt="rates">'],
    ['alt', '<img src="/rates.pdf" alt="2026 rates">', '<img src="/rates.pdf" alt="2027 rates">'],
    ['aria-label', '<button aria-label="Toll $5.00">Open</button>', '<button aria-label="Toll $6.00">Open</button>'],
    ['name', '<meta name="rate-$5.00" content="current">', '<meta name="rate-$6.00" content="current">'],
    ['property', '<meta property="rate:5.00" content="current">', '<meta property="rate:6.00" content="current">'],
  ];
  const ignored = cases.filter(([, before, after]) =>
    normalizeWatchedSourceText(before) === normalizeWatchedSourceText(after)).map(([name]) => name);
  assert.deepEqual(ignored, [], 'normalizer ignored meaningful attributes: ' + ignored.join(', '));
});

test('normalizer preserves duplicate-attribute order', async () => {
  const { normalizeWatchedSourceText } = await mod();
  const firstWins = '<time datetime="2027-02-01" datetime="2027-03-01">date</time>';
  const secondWins = '<time datetime="2027-03-01" datetime="2027-02-01">date</time>';
  assert.notEqual(normalizeWatchedSourceText(firstWins), normalizeWatchedSourceText(secondWins),
    'reordering duplicate attributes must remain detectable');
});

test('normalizer canonicalizes decimal and hexadecimal numeric entities', async () => {
  const { normalizeWatchedSourceText } = await mod();
  const literal = '<time datetime="2027-02-01">2027-02-01</time>';
  const decimal = '<time datetime="2027&#45;02&#45;01">2027&#45;02&#45;01</time>';
  const hexadecimal = '<time datetime="2027&#x2d;02&#x2D;01">2027&#x2D;02&#x2d;01</time>';
  assert.equal(normalizeWatchedSourceText(literal), normalizeWatchedSourceText(decimal));
  assert.equal(normalizeWatchedSourceText(literal), normalizeWatchedSourceText(hexadecimal));
});

async function runDatedFactsFixtureCommand(data, args, responses) {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawnSync } = require('node:child_process');
  const { pathToFileURL } = require('node:url');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dated-facts-command-fixture-'));
  for (const file of ['scripts/dated-facts.mjs', 'public/assets/dated-facts.js']) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '..', file), path.join(root, file));
  }
  const dataPath = path.join(root, 'data/dated-facts/facts.json');
  fs.mkdirSync(path.dirname(dataPath), { recursive: true });
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2) + '\n');
  const script = path.join(root, 'scripts/dated-facts.mjs');
  const code = [
    'const responses = ' + JSON.stringify(responses) + ';',
    'globalThis.fetch = async (url) => {',
    '  const key = String(url);',
    '  if (!Object.prototype.hasOwnProperty.call(responses, key) || responses[key] === null) throw new Error("HTTP 403");',
    '  return new Response(responses[key], { status: 200, headers: { "content-type": "text/plain" } });',
    '};',
    'process.argv = [process.execPath, ' + JSON.stringify(script) + ', ...' + JSON.stringify(args) + '];',
    'await import(' + JSON.stringify(pathToFileURL(script).href) + ');',
  ].join('\n');
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8' });
  return {
    root,
    result,
    dataPath,
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

test('healthy BATA date monitor plus inaccessible expectCurrent source remains attention, not healthy', async () => {
  const { dateTextSnapshot } = await mod();
  const dateUrl = 'https://example.invalid/mtc';
  const secondaryUrl = 'https://example.invalid/511';
  const sourceText = 'Toll Effective 1/1/2027';
  const check = { from: '2027-01-01', expect: 'Toll Effective 1/1/2027' };
  check.textSnapshot = dateTextSnapshot(check, sourceText).fingerprint;
  const data = {
    schemaVersion: 1,
    about: 'BATA source-health fixture',
    facts: {
      'bata-fixture': {
        label: 'BATA fixture',
        source: { name: 'MTC', url: dateUrl },
        lastVerified: '2026-12-10',
        schedule: [
          { from: '2026-01-01', value: { rate: 5 } },
          { from: '2027-01-01', value: { rate: 5.5 } },
        ],
        watch: {
          sources: [
            { url: dateUrl, effectiveDates: [check] },
            { url: secondaryUrl, expectCurrent: [{ key: 'rate', format: 'usd' }] },
          ],
        },
      },
    },
    pages: {},
  };
  // Reproduce the previous classifier with this exact source state: a healthy
  // date monitor plus an inaccessible expectCurrent-only secondary yielded no
  // mismatch, no blocked date monitor and at least one healthy source, so it
  // incorrectly appeared healthy and could suppress needs_attention/auto-close.
  const legacyResults = [
    { state: 'ok', dateMonitored: true },
    { state: 'unreachable', dateMonitored: false },
  ];
  const legacyMismatch = legacyResults.filter((result) => result.state === 'mismatch');
  const legacyOk = legacyResults.filter((result) => result.state === 'ok');
  const legacyBlockedDateMonitors = legacyResults.filter((result) =>
    result.state !== 'ok' && result.state !== 'mismatch' && result.dateMonitored);
  const legacyProblems = legacyMismatch.length || legacyBlockedDateMonitors.length || !legacyOk.length;
  assert.equal(legacyProblems, false, 'the pre-fix classifier incorrectly treated this mixed-health state as healthy');

  const fixture = await runDatedFactsFixtureCommand(data, ['watch', '--strict'], { [dateUrl]: sourceText });
  try {
    assert.doesNotMatch(fixture.result.stdout, /All sources still match/i);
    assert.match(fixture.result.stdout, /not fully verified|could not be checked|could not be read/i);
    assert.equal(fixture.result.status, 1, fixture.result.stdout + fixture.result.stderr);
    const yaml = require('node:fs').readFileSync(path.join(__dirname, '..', '.github/workflows/dated-facts-watch.yml'), 'utf8');
    const checkStep = yaml.split('- name: Check data file, pages, review dates and sources')[1]
      .split('- name: Prepare and test proposal without write credentials')[0];
    const issueStep = yaml.split('- name: Open, update or close the tracking issue')[1];
    assert.match(checkStep, /set \+e/);
    assert.match(checkStep, /\$watch -ne 0/);
    assert.match(checkStep, /echo "needs_attention=true"/);
    assert.doesNotMatch(checkStep, /exit \$watch/);
    const attentionBranch = issueStep.split('if [ "$NEEDS" = "true" ]; then')[1]
      .split('elif [ -n "$number" ]; then')[0] || '';
    const closeBranch = issueStep.split('elif [ -n "$number" ]; then')[1] || '';
    assert.match(attentionBranch, /gh issue comment/);
    assert.match(attentionBranch, /gh issue create/);
    assert.doesNotMatch(attentionBranch, /gh issue close/);
    assert.match(closeBranch, /gh issue close/);
  } finally {
    fixture.cleanup();
  }
});

test('multi-source missing snapshots are not generated into an unrelated proposal or rejected by its validator', async () => {
  const { dateTextSnapshot, renderAsset, validateProposalArtifacts } = await mod();
  const mtcUrl = 'https://example.invalid/mtc';
  const secondaryUrl = 'https://example.invalid/511';
  const otherUrl = 'https://example.invalid/other';
  const mtcText = 'Toll Effective 1/1/2027. Current 3-axle rate 5.50.';
  const otherText = 'Other rate $6.50 effective December 11, 2026';
  const bataCheck = { from: '2027-01-01', expect: 'Toll Effective 1/1/2027' };
  const otherCheck = { from: '2026-12-11', expect: 'effective December 11, 2026' };
  otherCheck.textSnapshot = dateTextSnapshot(otherCheck, otherText).fingerprint;
  const baseData = {
    schemaVersion: 1,
    about: 'multi-source proposal fixture',
    facts: {
      'bata-two-axle': {
        label: 'BATA multi-source numeric fixture',
        source: { name: 'MTC', url: mtcUrl },
        lastVerified: '2026-12-10',
        schedule: [
          { from: '2026-01-01', value: { rate: 5 } },
          { from: '2027-01-01', value: { rate: 5.5 } },
        ],
        watch: {
          sources: [
            { url: mtcUrl, expect: ['5.50'], effectiveDates: [bataCheck] },
            { url: secondaryUrl, expectCurrent: [{ key: 'rate', format: 'usd' }] },
          ],
        },
      },
      unrelated: {
        label: 'Unrelated anchored fact',
        source: { name: 'Other', url: otherUrl },
        lastVerified: '2026-12-10',
        schedule: [{ from: '2026-12-11', value: { rate: 6 } }],
        watch: {
          expect: ['6.00'],
          anchors: { rate: 'Other rate $' },
          effectiveDates: [otherCheck],
        },
      },
    },
    pages: {},
  };
  const fixture = await runDatedFactsFixtureCommand(baseData, ['propose', '--date', '2026-12-11'], {
    [mtcUrl]: mtcText,
    [otherUrl]: otherText,
  });
  try {
    assert.equal(fixture.result.status, 0, fixture.result.stdout + fixture.result.stderr);
    const proposalData = JSON.parse(require('node:fs').readFileSync(fixture.dataPath, 'utf8'));
    assert.equal(proposalData.facts.unrelated.schedule.at(-1).value.rate, 6.5);
    const generatedSnapshot = proposalData.facts['bata-two-axle'].watch.sources[0].effectiveDates[0].textSnapshot;
    const baseFiles = {
      'data/dated-facts/facts.json': JSON.stringify(baseData, null, 2) + '\n',
      'public/assets/dated-facts-data.js': renderAsset(baseData),
    };
    const proposalFiles = {
      'data/dated-facts/facts.json': JSON.stringify(proposalData, null, 2) + '\n',
      'public/assets/dated-facts-data.js': renderAsset(proposalData),
    };
    const changedPaths = ['data/dated-facts/facts.json', 'public/assets/dated-facts-data.js'];
    const failures = [];
    if (generatedSnapshot !== undefined) {
      failures.push('generator created an unsupported multi-source numeric snapshot: ' + generatedSnapshot);
    }
    try {
      validateProposalArtifacts({
        baseData,
        proposalData,
        baseFiles,
        proposalFiles,
        changedPaths,
        expectedBakeDay: '2026-12-11',
        sourceEvidence: { [mtcUrl]: mtcText, [otherUrl]: otherText },
      });
    } catch (error) {
      failures.push('validator rejected the unrelated proposal: ' + error.message);
    }
    assert.deepEqual(failures, [], failures.join('\n'));
  } finally {
    fixture.cleanup();
  }
});

test('review-only PDF source snapshots may advance only as human-review notifications', async () => {
  const { dateTextSnapshot, renderAsset, validateProposalArtifacts } = await mod();
  const pdfUrl = 'https://example.invalid/ohio-2027.pdf';
  const beforeText = 'Schedule of Tolls Effective on January 1, 2027 E-ZPass $19.50 Cash/Credit Card $28.50';
  const afterText = 'Schedule of Tolls Effective on January 1, 2027 E-ZPass $19.75 Cash/Credit Card $28.75';
  const check = { from: '2027-01-01', expect: 'Effective on January 1, 2027' };
  check.textSnapshot = dateTextSnapshot(check, beforeText).fingerprint;
  const baseData = {
    schemaVersion: 1,
    about: 'review-only PDF fixture',
    facts: {
      ohio: {
        label: 'Ohio Turnpike',
        source: { name: 'Ohio Turnpike', url: pdfUrl },
        lastVerified: '2026-12-10',
        schedule: [{ from: '2027-01-01', value: { ezWb: 19.5, cashWb: 28.5 } }],
        watch: {
          sources: [{
            url: pdfUrl,
            reviewOnly: true,
            expect: ['E-ZPass', 'Cash/Credit Card'],
            effectiveDates: [check],
          }],
        },
      },
    },
    pages: {},
  };
  const proposalData = structuredClone(baseData);
  proposalData.facts.ohio.watch.sources[0].effectiveDates[0].textSnapshot =
    dateTextSnapshot(check, afterText).fingerprint;
  const baseFiles = {
    'data/dated-facts/facts.json': JSON.stringify(baseData, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(baseData),
  };
  const proposalFiles = {
    'data/dated-facts/facts.json': JSON.stringify(proposalData, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(proposalData),
  };
  const payload = {
    baseData,
    proposalData,
    baseFiles,
    proposalFiles,
    changedPaths: ['data/dated-facts/facts.json', 'public/assets/dated-facts-data.js'],
    expectedBakeDay: '2026-12-11',
    sourceEvidence: { [pdfUrl]: afterText },
  };
  assert.doesNotThrow(() => validateProposalArtifacts(payload));
  const unsafe = structuredClone(proposalData);
  unsafe.facts.ohio.schedule[0].value.ezWb = 19.75;
  unsafe.facts.ohio.lastVerified = '2026-12-11';
  const unsafeFiles = {
    'data/dated-facts/facts.json': JSON.stringify(unsafe, null, 2) + '\n',
    'public/assets/dated-facts-data.js': renderAsset(unsafe),
  };
  assert.throws(() => validateProposalArtifacts({
    ...payload,
    proposalData: unsafe,
    proposalFiles: unsafeFiles,
  }), /single source with numeric anchors|schedule change/i);
});

test('unchanged unrefreshable numeric monitors warn on text drift without blocking an unrelated proposal', async () => {
  const { dateTextSnapshot, effectiveDateTextChanges, validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  fixture.proposalData.facts.fixture.schedule = [{from:'2026-01-01',value:{ez:5.5,cash:6.5}}];
  const url = 'https://example.invalid/notice';
  const check = {from:'2027-01-01', expect:'Effective January 1'};
  check.textSnapshot = dateTextSnapshot(check, 'Effective January 1 old').fingerprint;
  const warning = {
    label:'Unanchored notice', source:{name:'Notice',url}, lastVerified:'2026-12-10',
    schedule:[{from:check.from, value:{rate:5}}],
    watch:{expect:['5'],effectiveDates:[check]}
  };
  fixture.baseData.facts.notice = warning;
  fixture.proposalData.facts.notice = structuredClone(warning);
  const fresh = 'Effective January 1 revised';
  fixture.sourceEvidence[url] = fresh;
  assert.equal(effectiveDateTextChanges(warning, warning.watch, fresh).length, 1);
  const unchanged = await rebuildArtifactFixture(fixture);
  assert.doesNotThrow(() => validateProposalArtifacts(unchanged));
  fixture.proposalData.facts.notice.schedule[0].value.rate = 6;
  const changed = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(changed), /snapshot does not match/);
  fixture.proposalData.facts.notice = structuredClone(warning);
  fixture.proposalData.facts.notice.watch.effectiveDates[0].textSnapshot = dateTextSnapshot(check,fresh).fingerprint;
  const refreshed = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(refreshed), /without source-specific numeric anchors/);
  warning.watch.anchors = {rate:'Rate $'};
  fixture.proposalData.facts.notice = structuredClone(warning);
  const anchored = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(anchored), /snapshot does not match/);
});
