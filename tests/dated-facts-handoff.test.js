'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync, spawnSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const root = path.join(__dirname, '..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/dated-facts-watch.yml'), 'utf8');
const facts = 'data/dated-facts/facts.json';
const asset = 'public/assets/dated-facts-data.js';
const page = 'public/fixture/index.html';
const json = obj => JSON.stringify(obj, null, 2) + '\n';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('a fresh publisher independently regenerates the allowed files even if all producer hashes agree', async t => {
  const {dateTextSnapshot, renderAsset, bakePage} = await import('../scripts/dated-facts.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dated-facts-handoff-'));
  t.after(() => fs.rmSync(tmp, {recursive:true, force:true}));
  const parser = path.join(tmp,'watch');
  const writer = path.join(tmp,'publish');
  const git = (cwd,...args) => execFileSync('git',args,{cwd,encoding:'utf8'});
  const put = (dir,rel,bytes) => {
    fs.mkdirSync(path.dirname(path.join(dir,rel)),{recursive:true});
    fs.writeFileSync(path.join(dir,rel),bytes);
  };
  const day = '2026-12-13';
  const url = 'https://example.invalid/rates.pdf';
  const check = {from:'2027-01-01',expect:'Effective 2027'};
  check.textSnapshot = dateTextSnapshot(check,'Effective 2027 old').fingerprint;
  const base = {schemaVersion:1, facts:{fixture:{
    source:{name:'Fixture',url}, lastVerified:day,
    watch:{sources:[{url,reviewOnly:true,effectiveDates:[check]}]},
    schedule:[{from:'2027-01-01',value:{rate:5}}]
  }},pages:{[page]:{phrases:[]}}};
  const html = '<head>\n<meta name="dated-facts-baked" content="2026-12-12">\n</head>\n';
  put(parser, facts,json(base));
  put(parser, asset,renderAsset(base));
  put(parser, page,html);
  for (const file of ['scripts/dated-facts.mjs','public/assets/dated-facts.js',
    'scripts/validate-dated-facts-proposal.mjs','scripts/verify-dated-facts-artifact.mjs',
    'scripts/check-dated-facts-output.mjs']) put(parser,file,fs.readFileSync(path.join(root,file)));
  git(parser,'init','-q');
  git(parser,'add','.');
  git(parser,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','base');
  git(tmp,'clone','--no-local','-q',parser,writer);
  git(writer,'config','core.hooksPath','/dev/null');
  const next = structuredClone(base);
  next.facts.fixture.watch.sources[0].effectiveDates[0].textSnapshot =
    dateTextSnapshot(check,'Effective 2027 revised').fingerprint;
  put(parser,facts,json(next));
  put(parser,asset,renderAsset(next));
  put(parser,page,bakePage(html,[],next,day));
  const patch = git(parser,'diff','--binary');
  put(parser,'proposal.patch',patch);
  git(parser,'restore','.');
  git(parser,'apply','--cached','proposal.patch');
  const env = {PATH:process.env.PATH,HOME:tmp,BAKE_DAY:day,TEST_RESULT:'passed',
    GITHUB_SHA:git(parser,'rev-parse','HEAD').trim()};
  put(parser,'offline.mjs','globalThis.fetch = async () => new Response("Effective 2027 revised");');
  execFileSync(process.execPath,['--import','./offline.mjs','scripts/validate-dated-facts-proposal.mjs'],{
    cwd:parser,env:{...env,VALIDATION_MANIFEST_OUT:'manifest.json',PROPOSAL_PATCH_PATH:'proposal.patch'}
  });
  const manifest = JSON.parse(fs.readFileSync(path.join(parser,'manifest.json')));
  const run = (file,args=[],more={}) => spawnSync(process.execPath,['scripts/'+file,...args],
    {cwd:writer,env:{...env,EXPECTED_VALIDATED_TREE:manifest.validatedTree,...more},encoding:'utf8'});
  const verify = more => run('verify-dated-facts-artifact.mjs',['manifest.json','proposal.patch'],more);
  const replay = () => run('check-dated-facts-output.mjs');
  put(writer,'manifest.json',json(manifest));
  put(writer,'proposal.patch',patch);
  git(writer,'apply','--cached','proposal.patch');
  function pass(result) {assert.equal(result.status,0,result.stderr);}
  pass(verify());
  pass(replay());
  assert.notEqual(verify({TEST_RESULT:'failed'}).status,0);
  assert.notEqual(verify({BAKE_DAY:'2026-12-12'}).status,0);
  assert.notEqual(verify({EXPECTED_VALIDATED_TREE:'0'.repeat(40)}).status,0);
  assert.equal(fs.existsSync(path.join(writer,'offline.mjs')),false);
  assert.equal(fs.readFileSync(path.join(writer,facts),'utf8'),json(base));
  for (const file of [asset,page,facts]) {
    git(writer,'reset','-q','HEAD');
    git(writer,'apply','--cached','proposal.patch');
    const data = structuredClone(next);
    data.facts.fixture.source.name = 'Different source';
    const content = file === facts ? json(data) : git(writer,'show',':'+file)+'unexpected data\n';
    put(writer,file,content);
    git(writer,'add',file);
    git(writer,'restore','--source=HEAD','--worktree',file);
    const changedPatch = git(writer,'diff','--cached','--binary');
    const changed = {...manifest,files:{...manifest.files,[file]:hash(content)},
      proposalPatchSha256:hash(changedPatch),validatedTree:git(writer,'write-tree').trim()};
    put(writer,'proposal.patch',changedPatch);
    put(writer,'manifest.json',json(changed));
    pass(verify({EXPECTED_VALIDATED_TREE:changed.validatedTree}));
    const rejected = replay();
    assert.notEqual(rejected.status,0,file);
    assert.match(rejected.stderr,/regeneration|immutable/);
    put(writer,'proposal.patch',patch);
  }
  const [publish,recheck] = workflow.split('\n  publish:\n')[1].split('\n  report-failure:\n')[0].split('\n  replay:\n');
  assert.match(publish,/needs: \[watch, replay\]/);
  assert.match(publish,/REPLAY_TREE: \$\{\{ needs.replay.outputs.tree \}\}/);
  assert.match(recheck,/contents: read/);
  assert.doesNotMatch(recheck,/contents: write|issues: write|pull-requests: write/);
  assert.match(recheck,/- \*download\n      - \*extract\n      - \*stage/);
  assert.match(recheck,/node scripts\/check-dated-facts-output\.mjs[\s\S]*echo "tree=\$EXPECTED_TREE"/);
  const treeCheck = publish.indexOf('test "$VALIDATED_TREE" = "$REPLAY_TREE"');
  assert.ok(treeCheck > 0 && publish.indexOf('gh auth setup-git') > treeCheck);
  assert.doesNotMatch(publish,/readProposalSourceEvidence|pdftotext|poppler-utils|git apply --index/);
});

test('failed validation still reports attention without publishing, closing an issue or loading artifacts', () => {
  const job = workflow.split('\n  report-failure:\n')[1];
  assert.match(job, /needs: \[watch, replay, publish\]/);
  assert.match(job, /if: failure\(\) && !cancelled\(\) && github.ref == 'refs\/heads\/main'/);
  assert.match(job, /permissions:\n      issues: write\n    runs-on/);
  assert.match(job, /gh issue comment/);
  assert.match(job, /gh issue create/);
  assert.doesNotMatch(job,/gh issue close|git push|gh pr|contents: write|pull-requests: write|uses:|needs\..*\.outputs/);
});
