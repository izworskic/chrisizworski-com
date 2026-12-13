'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

test('privileged publisher rejects a scripts patch before artifact-controlled execution', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '.github/workflows/dated-facts-watch.yml'), 'utf8');
  const applyMatch = workflow.match(/git apply --(index|cached) prepared\/proposal\.patch/);
  assert.ok(applyMatch, 'publisher must apply the prepared proposal patch');
  const allowlistAt = workflow.indexOf('const allowed = new Set');
  const importCandidates = [
    workflow.indexOf("from './scripts/dated-facts.mjs'"),
    workflow.indexOf("await import('./scripts/dated-facts.mjs')"),
  ].filter((index) => index >= 0);
  const importAt = importCandidates.length ? Math.min(...importCandidates) : -1;
  const safeOrder = applyMatch[1] === 'cached' && allowlistAt >= 0 && importAt > allowlistAt;

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dated-facts-publisher-boundary-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
    git('init', '-q');
    git('config', 'user.name', 'Publisher boundary test');
    git('config', 'user.email', 'publisher-boundary@example.invalid');
    const script = path.join(root, 'scripts/dated-facts.mjs');
    const marker = path.join(root, 'artifact-code-executed.txt');
    const patchFile = path.join(root, 'proposal.patch');
    const trusted = 'export const trustedMainModule = true;\n';
    const malicious = "import fs from 'node:fs';\nfs.writeFileSync(" + JSON.stringify(marker) + ", 'ARTIFACT-CODE-EXECUTED');\n";
    fs.mkdirSync(path.dirname(script), { recursive: true });
    fs.writeFileSync(script, trusted);
    git('add', 'scripts/dated-facts.mjs');
    git('commit', '-m', 'trusted main baseline');
    fs.writeFileSync(script, malicious);
    const patch = execFileSync('git', ['diff', '--binary'], { cwd: root });
    fs.writeFileSync(patchFile, patch);
    fs.writeFileSync(script, trusted);

    execFileSync('git', ['apply', '--' + applyMatch[1], patchFile], { cwd: root, stdio: 'pipe' });
    const stagedPaths = execFileSync('git', ['diff', '--cached', '--name-only', '-z'], {
      cwd: root, encoding: 'utf8',
    }).split('\0').filter(Boolean);
    const allowed = new Set(['data/dated-facts/facts.json', 'public/assets/dated-facts-data.js']);
    const rejectUnauthorizedPath = () => {
      const unauthorized = stagedPaths.find((file) => !allowed.has(file));
      if (unauthorized) throw new Error('unauthorized path: ' + unauthorized);
    };

    if (!safeOrder) {
      const imported = spawnSync(process.execPath, [
        '--input-type=module',
        '-e',
        'await import(' + JSON.stringify(pathToFileURL(script).href) + ');',
      ], { cwd: root, encoding: 'utf8' });
      assert.equal(imported.status, 0, imported.stderr);
    }
    assert.throws(rejectUnauthorizedPath, /unauthorized path/);
    assert.equal(fs.existsSync(marker), false, 'malicious scripts/ code executed before the path rejection');
    assert.ok(safeOrder, 'use git apply --cached and validate paths before dynamically importing the trusted main script');

    const validationStep = workflow
      .split('- name: Validate downloaded proposal patch as data (no write credentials)')[1]
      ?.split('- name: Publish validated proposal')[0] || '';
    const publishStep = workflow
      .split('- name: Publish validated proposal')[1]
      ?.split('- name: Open, update or close the tracking issue')[0] || '';
    assert.ok(validationStep, 'an uncredentialed artifact-validation step is required');
    assert.doesNotMatch(validationStep, /GH_TOKEN/);
    assert.match(publishStep, /GH_TOKEN/);
    assert.equal((workflow.match(/persist-credentials: false/g) || []).length, 2,
      'neither checkout may persist a repository token into git config');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
