'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const repoRoot = path.join(__dirname, '..');
const workflowPath = path.join(repoRoot, '.github/workflows/dated-facts-watch.yml');
const validatorPath = path.join(repoRoot, 'scripts/validate-dated-facts-proposal.mjs');
const workflow = fs.readFileSync(workflowPath, 'utf8');
const validatorSource = fs.readFileSync(validatorPath, 'utf8');

function createFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dated-facts-publisher-boundary-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const baseData = {
    schemaVersion: 1,
    about: 'trusted baseline',
    facts: {},
    pages: {},
  };
  const trustedModule = [
    "import fs from 'node:fs';",
    "if (process.env.TRUSTED_IMPORT_MARKER) fs.writeFileSync(process.env.TRUSTED_IMPORT_MARKER, 'trusted main module imported');",
    'export async function readProposalSourceEvidence() { return {}; }',
    'export function validateProposalArtifacts({ changedPaths, expectedBakeDay }) {',
    '  return { changedFacts: 1, changedPaths, expectedBakeDay };',
    '}',
    '',
  ].join('\n');
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'data/dated-facts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'public/assets'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts/dated-facts.mjs'), trustedModule);
  fs.writeFileSync(path.join(root, 'scripts/validate-dated-facts-proposal.mjs'), validatorSource);
  fs.writeFileSync(path.join(root, 'data/dated-facts/facts.json'), JSON.stringify(baseData, null, 2) + '\n');
  fs.writeFileSync(path.join(root, 'public/assets/dated-facts-data.js'), 'module.exports = { baseline: true };\n');
  fs.writeFileSync(path.join(root, 'package.json'), '{"name":"dated-facts-boundary-fixture"}\n');
  git('init', '-q');
  git('config', 'core.filemode', 'true');
  git('config', 'user.name', 'Publisher boundary test');
  git('config', 'user.email', 'publisher-boundary@example.invalid');
  git('add', '-A');
  git('commit', '-m', 'trusted main baseline');
  return {
    root,
    git,
    trustedModule,
    factsPath: path.join(root, 'data/dated-facts/facts.json'),
    assetPath: path.join(root, 'public/assets/dated-facts-data.js'),
    scriptPath: path.join(root, 'scripts/dated-facts.mjs'),
    trustedMarker: path.join(root, 'trusted-main-imported.txt'),
    artifactMarker: path.join(root, 'artifact-code-executed.txt'),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

function makePatch(fixture, mutate) {
  mutate(fixture);
  fixture.git('add', '-A');
  const patch = fixture.git('diff', '--cached', '--binary', '--no-ext-diff');
  const patchPath = path.join(fixture.root, 'prepared-proposal.patch');
  fs.writeFileSync(patchPath, patch);
  fixture.git('reset', '--hard', 'HEAD');
  return patchPath;
}

function applyCached(fixture, patchPath) {
  fixture.git('apply', '--check', '--cached', patchPath);
  fixture.git('apply', '--cached', patchPath);
}

function runValidator(fixture) {
  return spawnSync(process.execPath, [
    path.join(fixture.root, 'scripts/validate-dated-facts-proposal.mjs'),
  ], {
    cwd: fixture.root,
    encoding: 'utf8',
    env: {
      ...process.env,
      BAKE_DAY: '2026-12-13',
      TRUSTED_IMPORT_MARKER: fixture.trustedMarker,
      ARTIFACT_MARKER: fixture.artifactMarker,
    },
  });
}

function assertRejectedBeforeImport(fixture, patchPath, expectedError) {
  applyCached(fixture, patchPath);
  const result = runValidator(fixture);
  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, expectedError);
  assert.equal(fs.existsSync(fixture.trustedMarker), false, 'trusted semantic validator imported before staged patch rejection');
  assert.equal(fs.existsSync(fixture.artifactMarker), false, 'artifact-controlled code executed');
  assert.equal(fs.readFileSync(fixture.scriptPath, 'utf8'), fixture.trustedModule,
    'cached patch must not modify the trusted working-tree module');
}

test('reproduce-first: old worktree-apply/import ordering executes a malicious scripts patch; index validation rejects it before import', () => {
  const vulnerable = createFixture();
  try {
    const malicious = [
      "import fs from 'node:fs';",
      "fs.writeFileSync(process.env.ARTIFACT_MARKER, 'artifact executed');",
      '',
    ].join('\n');
    const patchPath = makePatch(vulnerable, (fixture) => {
      fs.writeFileSync(fixture.scriptPath, malicious);
    });

    // Reproduce the vulnerable behavior from the pre-fix publisher: apply to
    // the checkout, then import the changed module before checking its path.
    vulnerable.git('apply', '--index', patchPath);
    const imported = spawnSync(process.execPath, [
      '--input-type=module',
      '-e',
      'await import(' + JSON.stringify(pathToFileURL(vulnerable.scriptPath).href) + ');',
    ], {
      cwd: vulnerable.root,
      encoding: 'utf8',
      env: { ...process.env, ARTIFACT_MARKER: vulnerable.artifactMarker },
    });
    assert.equal(imported.status, 0, imported.stderr);
    assert.equal(fs.readFileSync(vulnerable.artifactMarker, 'utf8'), 'artifact executed');
  } finally {
    vulnerable.cleanup();
  }

  const contained = createFixture();
  try {
    const malicious = [
      "import fs from 'node:fs';",
      "fs.writeFileSync(process.env.ARTIFACT_MARKER, 'artifact executed');",
      '',
    ].join('\n');
    const patchPath = makePatch(contained, (fixture) => {
      fs.writeFileSync(fixture.scriptPath, malicious);
    });
    assertRejectedBeforeImport(contained, patchPath, /unauthorized path: scripts\/dated-facts\.mjs/);
  } finally {
    contained.cleanup();
  }
});

test('rejects dependency-path changes before importing trusted semantic code', () => {
  const fixture = createFixture();
  try {
    const patchPath = makePatch(fixture, () => {
      fs.writeFileSync(path.join(fixture.root, 'package.json'), '{"name":"attacker-controlled-dependency"}\n');
    });
    assertRejectedBeforeImport(fixture, patchPath, /unauthorized path: package\.json/);
  } finally {
    fixture.cleanup();
  }
});

test('rejects added paths before importing trusted semantic code', () => {
  const fixture = createFixture();
  try {
    const patchPath = makePatch(fixture, (f) => {
      fs.writeFileSync(path.join(f.root, 'scripts/attacker-added-module.mjs'), 'export const payload = true;\\n');
    });
    assertRejectedBeforeImport(fixture, patchPath, /status A/);
  } finally {
    fixture.cleanup();
  }
});

test('rejects deleted paths before importing trusted semantic code', () => {
  const fixture = createFixture();
  try {
    const patchPath = makePatch(fixture, (f) => fs.unlinkSync(f.factsPath));
    assertRejectedBeforeImport(fixture, patchPath, /status D/);
  } finally {
    fixture.cleanup();
  }
});

test('rejects executable mode changes before importing trusted semantic code', () => {
  const fixture = createFixture();
  try {
    const patchPath = makePatch(fixture, (f) => fs.chmodSync(f.factsPath, 0o755));
    assertRejectedBeforeImport(fixture, patchPath, /file mode or type change rejected/);
  } finally {
    fixture.cleanup();
  }
});

test('rejects symlink replacement of an allowlisted data file before importing trusted semantic code', () => {
  const fixture = createFixture();
  try {
    const patchPath = makePatch(fixture, (f) => {
      fs.unlinkSync(f.factsPath);
      fs.symlinkSync('../../scripts/dated-facts.mjs', f.factsPath);
    });
    assertRejectedBeforeImport(fixture, patchPath, /status T|file mode or type change rejected/);
  } finally {
    fixture.cleanup();
  }
});

test('valid regular-file data proposal reaches only the trusted semantic validator', () => {
  const fixture = createFixture();
  try {
    const patchPath = makePatch(fixture, (f) => {
      const data = JSON.parse(fs.readFileSync(f.factsPath, 'utf8'));
      data.about = 'updated proposal';
      fs.writeFileSync(f.factsPath, JSON.stringify(data, null, 2) + '\n');
      fs.writeFileSync(f.assetPath, 'module.exports = { proposal: true };\n');
    });
    applyCached(fixture, patchPath);
    const result = runValidator(fixture);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /Semantic artifact validation passed/);
    assert.equal(fs.readFileSync(fixture.trustedMarker, 'utf8'), 'trusted main module imported');
    assert.equal(fs.existsSync(fixture.artifactMarker), false);
  } finally {
    fixture.cleanup();
  }
});

test('workflow keeps the index-only validation step uncredentialed and gates credentialed publication', () => {
  const codeowners = fs.readFileSync(path.join(repoRoot, '.github/CODEOWNERS'), 'utf8');
  assert.ok(codeowners.split('\\n').includes('/scripts/validate-dated-facts-proposal.mjs @izworskic'),
    'the trusted publisher validator must remain code-owner protected');


  const validationStep = workflow
    .split('- name: Validate downloaded proposal patch as data (no write credentials)')[1]
    ?.split('- name: Publish validated proposal to the single proposal branch')[0] || '';
  const publishStep = workflow
    .split('- name: Publish validated proposal to the single proposal branch')[1]
    ?.split('- name: Open, update or close the tracking issue')[0] || '';

  assert.ok(validationStep, 'an uncredentialed validation step is required');
  assert.match(validationStep, /git apply --check --cached/);
  assert.match(validationStep, /git apply --cached/);
  assert.match(validationStep, /git diff --cached --summary/);
  assert.match(validationStep, /node scripts\/validate-dated-facts-proposal\.mjs/);
  assert.doesNotMatch(validationStep, /GH_TOKEN/);
  assert.doesNotMatch(validationStep, /git apply --index/);
  assert.ok(publishStep, 'a separate publication step is required');
  assert.match(publishStep, /if: steps\.validate\.outputs\.validated == 'true'/);
  assert.match(publishStep, /GH_TOKEN:/);
  assert.match(publishStep, /VALIDATED_TREE/);
  assert.match(publishStep, /git write-tree/);
  assert.match(publishStep, /test "\$current" = "\$GITHUB_SHA"/);
  assert.match(publishStep, /git push --force-with-lease/);
  assert.equal((workflow.match(/persist-credentials: false/g) || []).length, 2,
    'neither checkout may persist a repository token into git config');

  const validationSource = fs.readFileSync(validatorPath, 'utf8');
  const pathCheck = validationSource.indexOf('const changedPaths = validateStagedPatch(baseData);');
  const semanticImport = validationSource.indexOf("await import('./dated-facts.mjs')");
  assert.ok(pathCheck >= 0 && semanticImport > pathCheck,
    'the trusted semantic module must be imported only after staged path/status/mode validation');
  assert.doesNotMatch(validationSource, /GH_TOKEN/);
  assert.doesNotMatch(validationSource, /import\(['"]\.\.\/public\/assets\/dated-facts-data\.js/);
});
