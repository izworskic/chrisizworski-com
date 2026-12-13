#!/usr/bin/env node
/**
 * Validate a downloaded dated-facts proposal while it exists only in Git's index.
 * This file is trusted main-checkout code: the proposal is never applied to the
 * working tree, and this script imports the semantic validator only after the
 * staged paths, statuses and file modes have passed the allowlist.
 */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

function reject(message) {
  throw new Error('Dated-facts proposal boundary: ' + message);
}

function validateStagedPatch(baseData) {
  const raw = git([
    'diff', '--cached', '--raw', '-z', '--no-renames', '--no-ext-diff', '--no-textconv',
  ]);
  const fields = raw.split('\0');
  if (fields.at(-1) === '') fields.pop();
  if (!fields.length || fields.length % 2 !== 0) reject('patch is empty or its raw index diff is malformed');

  const allowed = new Set([
    'data/dated-facts/facts.json',
    'public/assets/dated-facts-data.js',
    ...Object.keys(baseData.pages || {}),
  ]);
  const changedPaths = [];
  for (let i = 0; i < fields.length; i += 2) {
    const header = fields[i];
    const file = fields[i + 1];
    const match = /^:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([A-Z][0-9]*)$/.exec(header);
    if (!match || typeof file !== 'string' || !file) reject('malformed staged index diff record');
    const oldMode = match[1];
    const newMode = match[2];
    const status = match[5];
    if (status !== 'M') reject('proposal may only modify existing files; rejected status ' + status + ' for ' + file);
    if (oldMode !== '100644' || newMode !== '100644' || oldMode !== newMode) {
      reject('file mode or type change rejected for ' + file + ' (' + oldMode + ' -> ' + newMode + ')');
    }
    if (!allowed.has(file)) reject('unauthorized path: ' + file);
    changedPaths.push(file);
  }
  if (!changedPaths.includes('data/dated-facts/facts.json')) reject('proposal must modify facts.json');
  return changedPaths;
}

const expectedBakeDay = process.env.BAKE_DAY;
if (typeof expectedBakeDay !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expectedBakeDay)) {
  reject('BAKE_DAY must be an ISO calendar day');
}

// Read only trusted base data before inspecting the staged patch. JSON is data;
// no staged file or generated asset is loaded as executable code.
const read = (spec) => git(['show', spec]);
const baseFiles = {
  'data/dated-facts/facts.json': read('HEAD:data/dated-facts/facts.json'),
  'public/assets/dated-facts-data.js': read('HEAD:public/assets/dated-facts-data.js'),
};
const baseData = JSON.parse(baseFiles['data/dated-facts/facts.json']);

// This is the security boundary: no dynamic import, source fetch or artifact
// validation is permitted until every staged path/status/mode has been accepted.
const changedPaths = validateStagedPatch(baseData);

const proposalData = JSON.parse(read(':data/dated-facts/facts.json'));
const proposalFiles = {
  'data/dated-facts/facts.json': read(':data/dated-facts/facts.json'),
  'public/assets/dated-facts-data.js': read(':public/assets/dated-facts-data.js'),
};
for (const file of Object.keys(baseData.pages || {})) {
  baseFiles[file] = read('HEAD:' + file);
  proposalFiles[file] = read(':' + file);
}

// This import resolves only against the untouched trusted checkout. The patch
// is still in the index; it has never replaced this module or any generated asset.
const { readProposalSourceEvidence, validateProposalArtifacts } = await import('./dated-facts.mjs');
const sourceEvidence = await readProposalSourceEvidence({
  baseData,
  proposalData,
  expectedBakeDay,
});
const result = validateProposalArtifacts({
  baseData,
  proposalData,
  baseFiles,
  proposalFiles,
  changedPaths,
  expectedBakeDay,
  sourceEvidence,
});
const manifestPath = process.env.VALIDATION_MANIFEST_OUT;
if (manifestPath) {
  const patchPath = process.env.PROPOSAL_PATCH_PATH;
  const testResult = process.env.TEST_RESULT;
  if (!patchPath) reject('PROPOSAL_PATCH_PATH is required when sealing a validated result');
  if (!['passed', 'failed'].includes(testResult)) reject('TEST_RESULT must be passed or failed');
  const patchStat = fs.lstatSync(patchPath);
  if (!patchStat.isFile() || patchStat.isSymbolicLink()) reject('proposal patch must be a regular file');
  const patchBytes = fs.readFileSync(patchPath);
  const sha256 = (value) => createHash('sha256').update(value).digest('hex');
  const baseSha = git(['rev-parse', 'HEAD']).trim();
  if (process.env.GITHUB_SHA && process.env.GITHUB_SHA !== baseSha) {
    reject('validation checkout does not match the workflow commit');
  }
  const files = Object.fromEntries(
    [...changedPaths].sort().map((file) => [file, sha256(Buffer.from(read(':' + file), 'utf8'))])
  );
  const manifest = {
    schemaVersion: 1,
    baseSha,
    bakeDay: expectedBakeDay,
    tests: testResult,
    semanticValidation: 'passed',
    validatedTree: git(['write-tree']).trim(),
    proposalPatchSha256: sha256(patchBytes),
    changedPaths: [...changedPaths].sort(),
    files,
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
}

process.stdout.write(
  'Semantic artifact validation passed: ' + result.changedFacts +
  ' fact(s), ' + result.changedPaths.length +
  ' generated path(s), bake day ' + result.expectedBakeDay + '.\n'
);
