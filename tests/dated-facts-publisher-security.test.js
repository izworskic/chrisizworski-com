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
const verifierPath = path.join(repoRoot, 'scripts/verify-dated-facts-artifact.mjs');
const workflow = fs.readFileSync(workflowPath, 'utf8');
const validatorSource = fs.readFileSync(validatorPath, 'utf8');
const verifierSource = fs.readFileSync(verifierPath, 'utf8');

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
  fs.writeFileSync(path.join(root, 'scripts/verify-dated-facts-artifact.mjs'), verifierSource);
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

function runValidator(fixture, patchPath) {
  const env = {
    ...process.env,
    BAKE_DAY: '2026-12-13',
    TRUSTED_IMPORT_MARKER: fixture.trustedMarker,
    ARTIFACT_MARKER: fixture.artifactMarker,
    GITHUB_SHA: fixture.git('rev-parse', 'HEAD').trim(),
  };
  if (patchPath) {
    env.TEST_RESULT = 'passed';
    env.PROPOSAL_PATCH_PATH = patchPath;
    env.VALIDATION_MANIFEST_OUT = path.join(fixture.root, 'validated-manifest.json');
  }
  return spawnSync(process.execPath, [
    path.join(fixture.root, 'scripts/validate-dated-facts-proposal.mjs'),
  ], {
    cwd: fixture.root,
    encoding: 'utf8',
    env,
  });
}

function verifyArtifact(fixture, patchPath) {
  fixture.git('config', 'core.hooksPath', '/dev/null');
  const manifestPath = path.join(fixture.root, 'validated-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  return spawnSync(process.execPath, [
    path.join(fixture.root, 'scripts/verify-dated-facts-artifact.mjs'),
    manifestPath,
    patchPath,
  ], {
    cwd: fixture.root,
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_SHA: fixture.git('rev-parse', 'HEAD').trim(),
      EXPECTED_VALIDATED_TREE: manifest.validatedTree,
      BAKE_DAY: '2026-12-13',
      TEST_RESULT: 'passed',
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
    const result = runValidator(fixture, patchPath);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /Semantic artifact validation passed/);
    assert.equal(fs.readFileSync(fixture.trustedMarker, 'utf8'), 'trusted main module imported');
    assert.equal(fs.existsSync(fixture.artifactMarker), false);
    const manifest = JSON.parse(fs.readFileSync(path.join(fixture.root, 'validated-manifest.json'), 'utf8'));
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.baseSha, fixture.git('rev-parse', 'HEAD').trim());
    assert.equal(manifest.validatedTree, fixture.git('write-tree').trim());
    assert.equal(manifest.semanticValidation, 'passed');
    assert.equal(manifest.proposalPatchSha256.length, 64);
    const verified = verifyArtifact(fixture, patchPath);
    assert.equal(verified.status, 0, verified.stdout + verified.stderr);
    assert.match(verified.stdout, /Immutable dated-facts artifact verified/);
  } finally {
    fixture.cleanup();
  }
});

test('PDF parsing and semantic validation are confined to the read-only job; publisher verifies an immutable result', () => {
  const codeowners = fs.readFileSync(path.join(repoRoot, '.github/CODEOWNERS'), 'utf8');
  assert.ok(codeowners.includes('/scripts/validate-dated-facts-proposal.mjs @izworskic'),
    'the trusted semantic validator must remain code-owner protected');
  assert.ok(codeowners.includes('/scripts/verify-dated-facts-artifact.mjs @izworskic'),
    'the publisher artifact verifier must remain code-owner protected');

  const watchJob = workflow.split(/\n  publish:\n/)[0];
  const publishJob = workflow.split(/\n  publish:\n/)[1]?.split(/\n  replay:\n/)[0] || '';
  assert.match(watchJob, /permissions:\n      contents: read/);
  assert.match(watchJob, /node scripts\/validate-dated-facts-proposal\.mjs/);
  assert.match(watchJob, /VALIDATION_MANIFEST_OUT: validated-manifest\.json/);
  assert.match(watchJob, /actions\/upload-artifact@v4/);
  assert.match(watchJob, /name: dated-facts-validated/);
  assert.doesNotMatch(watchJob, /GH_TOKEN:/);
  assert.doesNotMatch(watchJob, /contents: write|issues: write|pull-requests: write/);

  assert.match(publishJob, /permissions:\n      actions: read\n      contents: write/);
  assert.match(publishJob, /persist-credentials: false/);
  assert.match(publishJob, /actions\/artifacts\/\$ARTIFACT_ID\/zip/);
  assert.match(publishJob, /sha256sum/);
  assert.match(publishJob, /sorted\(item\.orig_filename for item in entries\) != sorted\(limits\)/);
  assert.match(publishJob, /stat\.S_IFREG/);
  assert.doesNotMatch(publishJob, /extractall|unzip -q|check-dated-facts-output|dated-facts\.mjs/);
  assert.match(publishJob, /node scripts\/verify-dated-facts-artifact\.mjs/);
  assert.match(publishJob, /core\.hooksPath \/dev\/null/);
  assert.match(publishJob, /push --force-with-lease/);
  assert.doesNotMatch(publishJob, /poppler-utils|pdftotext|node scripts\/validate-dated-facts-proposal\.mjs/);
  assert.doesNotMatch(publishJob, /cat prepared\/proposal\.md|cat prepared\/report\.md/);
  assert.equal((workflow.match(/persist-credentials: false/g) || []).length, 3,
    'all three fresh checkouts must opt out of persisted credentials');

  const pathCheck = validatorSource.indexOf('const changedPaths = validateStagedPatch(baseData);');
  const semanticImport = validatorSource.indexOf("await import('./dated-facts.mjs')");
  const manifestWrite = validatorSource.indexOf('VALIDATION_MANIFEST_OUT');
  assert.ok(pathCheck >= 0 && semanticImport > pathCheck,
    'the trusted semantic module must be imported only after staged path/status/mode validation');
  assert.ok(manifestWrite > semanticImport,
    'the immutable validation manifest must be written only after semantic validation');
  assert.doesNotMatch(validatorSource, /GH_TOKEN/);
  assert.doesNotMatch(validatorSource, /import\(['"]\.\.\/public\/assets\/dated-facts-data\.js/);

  assert.doesNotMatch(verifierSource, /dated-facts\.mjs|pdftotext|execFileSync\(['"]pdftotext/);
  assert.match(verifierSource, /proposalPatchSha256/);
  assert.match(verifierSource, /validatedTree/);
  assert.match(verifierSource, /core\.hooksPath/);
});

test('publisher artifact verifier rejects a patch changed after read-only validation', () => {
  const fixture = createFixture();
  try {
    const patchPath = makePatch(fixture, (f) => {
      const data = JSON.parse(fs.readFileSync(f.factsPath, 'utf8'));
      data.about = 'validated proposal';
      fs.writeFileSync(f.factsPath, JSON.stringify(data, null, 2) + '\n');
      fs.writeFileSync(f.assetPath, 'module.exports = { proposal: true };\n');
    });
    applyCached(fixture, patchPath);
    const validation = runValidator(fixture, patchPath);
    assert.equal(validation.status, 0, validation.stdout + validation.stderr);
    fs.appendFileSync(patchPath, '# tampered after validation\n');
    const verified = verifyArtifact(fixture, patchPath);
    assert.notEqual(verified.status, 0, verified.stdout + verified.stderr);
    assert.match(verified.stderr, /proposal patch digest mismatch/);
  } finally {
    fixture.cleanup();
  }
});
