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
  assert.ok(publish.includes('gh pr ready "$number" --undo'));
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
  const { renderAsset, bakePage } = await mod();
  const page = 'public/fixture/index.html';
  const expectedBakeDay = '2026-12-11';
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
          effectiveDates: [{ from: '2026-01-01', expect: 'effective January 1, 2026' }],
        },
      },
    },
    pages: { [page]: { phrases: [] } },
  };
  const proposalData = structuredClone(baseData);
  proposalData.facts.fixture.schedule.push({ from: '2026-12-11', value: { ez: 5.5, cash: 6.5 } });
  proposalData.facts.fixture.lastVerified = '2026-12-11';
  proposalData.facts.fixture.watch.expect = ['5.50', '6.50'];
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
    sourceEvidence: {
      'https://example.invalid/rates': 'E-ZPass $5.50 Cash $6.50 effective January 1, 2026',
    },
  };
}

test('artifact validator accepts a source-date-corrected schedule and rejects semantic JS or HTML tampering', async () => {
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
  const publish = yaml.split('- name: Publish checked patch to the single proposal branch')[1]
    .split('- name: Open, update or close the tracking issue')[0];
  assert.ok(publish.includes('validateProposalArtifacts'));
  assert.ok(publish.includes('BAKE_DAY'));
  assert.ok(publish.includes('gh api --paginate --slurp'));
  assert.ok(publish.includes('selectExistingProposal'));
  assert.ok(publish.includes('head=${owner}:${branch}'));
  assert.ok(publish.includes("read(':data/dated-facts/facts.json')"));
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

test('effectiveDateProblems rejects a later appended correction while the old effective date remains', async () => {
  const { effectiveDateProblems } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const fact = { schedule: [{ from: '2025-04-01' }, { from: '2027-02-01' }] };
  const source = { effectiveDates: [check] };
  const text = [
    check.expect,
    'Correction: Phase II rate adjustments will now take effect on March 1, 2027.',
  ].join('\n');
  assert.deepEqual(effectiveDateProblems(fact, source, text), [check]);
  const repeatedOldText = [check.expect, 'Correction: The new date for Phase II rate adjustments is March 1, 2027.', check.expect].join('\n');
  assert.deepEqual(effectiveDateProblems(fact, source, repeatedOldText), [check]);
  const updatedDateText = check.expect + '\nUpdated date: March 1, 2027.';
  assert.deepEqual(effectiveDateProblems(fact, source, updatedDateText), [check]);
  const laterScheduled = 'The next scheduled rate step will take effect on January 1, 2028.';
  const withSeparateSchedule = { schedule: [...fact.schedule, { from: '2028-01-01' }] };
  const withSeparateCheck = { effectiveDates: [check, { from: '2028-01-01', expect: laterScheduled }] };
  assert.deepEqual(effectiveDateProblems(withSeparateSchedule, withSeparateCheck, check.expect + '\n' + laterScheduled), []);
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
  const ohioOfficial = 'https://www.ohioturnpike.org/schedule-of-tolls-(2024-2028)';
  const ohioMonitor = watchSources(ohio).find((source) => source.url === ohioOfficial);
  assert.ok(ohioMonitor, 'Ohio 2027 date must be monitored against the Commission’s official 2024–2028 schedule');
  assert.ok(ohioMonitor.effectiveDates.some((check) =>
    check.from === '2027-01-01' && check.expect === 'To become effective Jan. 1, 2027'));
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

test('effectiveDateProblems detects a correction before retained historical wording', async () => {
  const { effectiveDateProblems } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const fact = { schedule: [{ from: '2025-04-01' }, { from: '2027-02-01' }] };
  const source = { effectiveDates: [check] };
  const text = [
    'Correction: Phase II rate adjustments will now take effect on March 1, 2027.',
    'Archived wording: ' + check.expect,
  ].join('\n');
  assert.deepEqual(effectiveDateProblems(fact, source, text), [check]);
});


test('artifact validator rejects anchored schedule values that disagree with fresh source evidence', async () => {
  const { validateProposalArtifacts } = await mod();
  const initial = await makeArtifactFixture();
  initial.proposalData.facts.fixture.schedule = [{
    from: '2026-01-01',
    value: { ez: 5.5, cash: 6.5 },
  }];
  const fixture = await rebuildArtifactFixture(initial);
  fixture.sourceEvidence['https://example.invalid/rates'] =
    'E-ZPass $5.40 Cash $6.40 effective January 1, 2026';
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /source|anchor|evidence|proposal/i);
});

test('artifact validator rejects lastVerified advancement without a source-backed change', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  fixture.proposalData.facts.fixture.schedule = structuredClone(fixture.baseData.facts.fixture.schedule);
  fixture.proposalData.facts.fixture.watch.expect = [...fixture.baseData.facts.fixture.watch.expect];
  fixture.proposalData.facts.fixture.lastVerified = fixture.expectedBakeDay;
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /source|verification|no change/i);
});


test('effective-date corrections are scoped to their own effective period', async () => {
  const { effectiveDateProblems } = await mod();
  const phaseI = { from: '2025-04-01', expect: 'effective since April 1, 2025' };
  const phaseII = {
    from: '2027-02-01',
    expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const fact = { schedule: [{ from: phaseI.from }, { from: phaseII.from }] };
  const source = { effectiveDates: [phaseI, phaseII] };
  const current = [
    'Delays implementation of the Phase II toll increase to February 1, 2027.',
    phaseII.expect + '.',
    'Bridge rates remain at current Phase I levels (' + phaseI.expect + ').',
  ].join(' ');
  assert.deepEqual(effectiveDateProblems(fact, source, current), [],
    'a Phase II delay must not invalidate the separate Phase I effective date');

  const corrected = [
    'Correction: The Phase II rate adjustments will now take effect on March 1, 2027.',
    'Archived wording: ' + phaseII.expect + '.',
    'Bridge rates remain at current Phase I levels (' + phaseI.expect + ').',
  ].join(' ');
  assert.deepEqual(effectiveDateProblems(fact, source, corrected), [phaseII],
    'the Phase II correction must still be detected when it precedes retained wording');
});


test('artifact validator rejects a generated same-day date not backed by source text', async () => {
  const { validateProposalArtifacts } = await mod();
  const fixture = await makeArtifactFixture();
  fixture.proposalData.facts.fixture.schedule = [
    ...structuredClone(fixture.baseData.facts.fixture.schedule),
    { from: fixture.expectedBakeDay, value: { ez: 5.5, cash: 6.5 } },
  ];
  const payload = await rebuildArtifactFixture(fixture);
  assert.throws(() => validateProposalArtifacts(payload), /effective date|source-backed.*monitor/i);
});

test('artifact validator permits a human-corrected effective date confirmed by the source', async () => {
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
  assert.throws(() => validateProposalArtifacts(payload), /effective date.*monitor/i);
});

test('effectiveDateProblems detects an unmarked conflicting effective-date statement', async () => {
  const { effectiveDateProblems } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const fact = { schedule: [{ from: '2025-04-01' }, { from: '2027-02-01' }] };
  const source = { effectiveDates: [check] };
  const text = [
    'Phase II rate adjustments will take effect on March 1, 2027.',
    'Archived wording: ' + check.expect,
  ].join('\n');
  assert.deepEqual(effectiveDateProblems(fact, source, text), [check]);
});


test('effectiveDateProblems detects an unmarked same-subject conflict when its date is already scheduled', async () => {
  const { effectiveDateProblems } = await mod();
  const current = {
    from: '2027-02-01',
    expect: 'Phase II rate adjustments will take effect on February 1, 2027',
  };
  const next = {
    from: '2027-03-01',
    expect: 'The next scheduled rate step will take effect on March 1, 2027',
  };
  const fact = { schedule: [{ from: current.from }, { from: next.from }] };
  const source = { effectiveDates: [current, next] };
  const text = [
    'Phase II rate adjustments will take effect on March 1, 2027.',
    current.expect,
    next.expect,
  ].join('\n');
  assert.deepEqual(effectiveDateProblems(fact, source, text), [current]);
});

test('effectiveDateProblems fails closed across subject-matched date-statement variants', async () => {
  const { effectiveDateProblems } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'Phase II rate adjustments will now take effect on February 1, 2027',
  };
  // March 1 is already a legitimate schedule date elsewhere. That must not
  // suppress a same-subject conflicting statement for the February check.
  const fact = { schedule: [{ from: check.from }, { from: '2027-03-01' }] };
  const source = { effectiveDates: [check] };
  const variants = [
    ['reviewer: rescheduled', 'Phase II rate adjustments are rescheduled to March 1, 2027.'],
    ['reviewer: postponed', 'The Phase II rate adjustments were postponed until March 1, 2027.'],
    ['reviewer: Arabic numeral and wording alias', 'Phase 2 toll adjustments will take effect on March 1, 2027.'],
    ['moved without an effective-date cue', 'Phase II rate adjustments have been moved to March 1, 2027.'],
    ['pushed back without an effective-date cue', 'Phase II rate adjustments are pushed back to March 1, 2027.'],
    ['shifted schedule without an effective-date cue', 'The Phase II rate schedule shifts from February 1 to March 1, 2027.'],
    ['replacement stated without correction vocabulary', 'March 1, 2027 replaces February 1, 2027 for Phase II rate adjustments.'],
    ['bare subject-to-date assertion', 'Phase II rate adjustments: March 1, 2027.'],
    ['date stated as the current value', 'Phase II rate adjustments now fall on March 1, 2027.'],
    ['scheduled-for phrasing', 'Phase II rate adjustments are scheduled for March 1, 2027.'],
    ['set-for phrasing', 'Phase II rate adjustments are set for March 1, 2027.'],
  ];
  const missed = variants
    .filter(([, statement]) => effectiveDateProblems(fact, source, statement + '\n' + check.expect).length !== 1)
    .map(([label]) => label);
  assert.deepEqual(missed, [], 'missed subject-matched conflicting date variants: ' + missed.join(', '));
});

test('effectiveDateProblems keeps distinct periods and explicitly historical statements separate', async () => {
  const { effectiveDateProblems } = await mod();
  const phaseI = {
    from: '2025-04-01',
    expect: 'Bridge rates remain at current Phase I levels (effective since April 1, 2025)',
  };
  const phaseII = {
    from: '2027-02-01',
    expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const phaseFact = { schedule: [{ from: phaseI.from }, { from: phaseII.from }] };
  const phaseText = [
    phaseII.expect + '.',
    phaseI.expect + '.',
  ].join('\n');
  assert.deepEqual(effectiveDateProblems(phaseFact, { effectiveDates: [phaseI] }, phaseText), [],
    'Phase II must not invalidate the distinct Phase I effective date');
  assert.deepEqual(effectiveDateProblems(phaseFact, { effectiveDates: [phaseII] }, phaseText), [],
    'Phase I must not invalidate the distinct Phase II effective date');

  const current = {
    from: '2027-02-01',
    expect: 'Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const next = {
    from: '2027-03-01',
    expect: 'The next scheduled rate step will take effect on March 1, 2027',
  };
  const scheduledFact = { schedule: [{ from: current.from }, { from: next.from }] };
  const scheduledSource = { effectiveDates: [current, next] };
  assert.deepEqual(
    effectiveDateProblems(scheduledFact, scheduledSource, next.expect + '\n' + current.expect),
    [],
    'a distinct next scheduled rate step must remain separate'
  );

  const archived = 'Archived wording: Phase II rate adjustments were scheduled for March 1, 2027.';
  assert.deepEqual(
    effectiveDateProblems(
      { schedule: [{ from: current.from }, { from: next.from }] },
      { effectiveDates: [current] },
      archived + '\n' + current.expect
    ),
    [],
    'explicitly archived wording is not a current effective-date statement'
  );

  const firstYear = { from: '2027-01-01', expect: 'Toll Effective 1/1/2027' };
  const secondYear = { from: '2028-01-01', expect: 'Toll Effective 1/1/2028' };
  assert.deepEqual(
    effectiveDateProblems(
      { schedule: [{ from: firstYear.from }, { from: secondYear.from }] },
      { effectiveDates: [firstYear, secondYear] },
      firstYear.expect + '\n' + secondYear.expect
    ),
    [],
    'a date explicitly covered by another effective-date monitor is a separate period'
  );
});


// Sixth-round reproduction-first cases. These assert that each source-text change
// is surfaced for human review; the current semantic detector is expected to miss
// these variants before the change-detection implementation replaces it.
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

for (const [label, statement] of roundSixEscapes) {
  test('round-six reproduction: ' + label + ' must flag for human review', async () => {
    const { effectiveDateProblems } = await mod();
    const check = {
      from: '2027-02-01',
      expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
    };
    const fact = { schedule: [{ from: '2025-04-01' }, { from: '2027-02-01' }, { from: '2027-03-01' }] };
    const source = { effectiveDates: [check] };
    const text = statement + '\n' + check.expect;
    assert.deepEqual(effectiveDateProblems(fact, source, text), [check]);
  });
}

test('round-six reproduction: whitespace-only source reflow must not flag', async () => {
  const { effectiveDateProblems } = await mod();
  const check = {
    from: '2027-02-01',
    expect: 'The Phase II rate adjustments will now take effect on February 1, 2027',
  };
  const fact = { schedule: [{ from: '2025-04-01' }, { from: '2027-02-01' }, { from: '2027-03-01' }] };
  const source = { effectiveDates: [check] };
  const reflowed = 'The Phase II rate adjustments will now take effect on February 1, 2027';
  assert.deepEqual(effectiveDateProblems(fact, source, reflowed), []);
});
