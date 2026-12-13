#!/usr/bin/env node
import fs from 'node:fs';
import { isDeepStrictEqual as equal } from 'node:util';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

function reject(message) {
  throw new Error('Dated-facts validated artifact: ' + message);
}

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

function gitBytes(args) {
  return execFileSync('git', args, {
    maxBuffer: 32 * 1024 * 1024,
  });
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

const [manifestPath, patchPath] = process.argv.slice(2);
if (!manifestPath || !patchPath) reject('manifest and patch paths are required');

for (const file of [manifestPath, patchPath]) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) reject('artifact entries must be regular files');
}

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
} catch {
  reject('validation manifest is not valid JSON');
}

const expectedKeys = [
  'schemaVersion',
  'baseSha',
  'bakeDay',
  'tests',
  'semanticValidation',
  'validatedTree',
  'proposalPatchSha256',
  'changedPaths',
  'files',
].sort();
if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) ||
    !equal(Object.keys(manifest).sort(), expectedKeys)) {
  reject('manifest schema does not match the pinned version 1 contract');
}
if (manifest.schemaVersion !== 1) reject('unsupported manifest schema version');
if (manifest.semanticValidation !== 'passed') reject('semantic validation was not recorded as passed');
if (!['passed', 'failed'].includes(manifest.tests)) reject('test result is missing or malformed');
if (typeof manifest.bakeDay !== 'string' ||
    new Date(manifest.bakeDay + 'T00:00:00Z').toISOString().slice(0, 10) !== manifest.bakeDay) {
  reject('bake day is not a valid ISO calendar day');
}

if (process.env.BAKE_DAY !== manifest.bakeDay || process.env.TEST_RESULT !== manifest.tests) {
  reject('bake day or test result does not match the watch job');
}
const expectedBaseSha = process.env.GITHUB_SHA || '';
const expectedTree = process.env.EXPECTED_VALIDATED_TREE || '';
const currentHead = git(['rev-parse', 'HEAD']).trim();
if (!/^[0-9a-f]{40}$/.test(expectedBaseSha) || currentHead !== expectedBaseSha ||
    manifest.baseSha !== expectedBaseSha) {
  reject('artifact base commit does not match the publisher checkout');
}
if (!/^[0-9a-f]{40}$/.test(manifest.validatedTree) ||
    !/^[0-9a-f]{40}$/.test(expectedTree) ||
    manifest.validatedTree !== expectedTree) {
  reject('validated tree identity is missing or does not match the read-only job output');
}
if (git(['config', '--local', '--get', 'core.hooksPath']).trim() !== '/dev/null') {
  reject('Git hooks are not disabled in the fresh publisher checkout');
}
if (git(['diff', '--no-ext-diff', '--no-textconv', '--name-only', 'HEAD', '--']).trim()) {
  reject('publisher working tree changed while applying the artifact');
}

const patch = fs.readFileSync(patchPath);
if (sha256(patch) !== manifest.proposalPatchSha256) reject('proposal patch digest mismatch');

const baseData = JSON.parse(git(['show', 'HEAD:data/dated-facts/facts.json']));
if (baseData.schemaVersion !== 1 || !baseData.pages || typeof baseData.pages !== 'object') {
  reject('trusted base facts data is malformed');
}
const allowed = new Set([
  'data/dated-facts/facts.json',
  'public/assets/dated-facts-data.js',
  ...Object.keys(baseData.pages || {}),
]);

const raw = git([
  'diff', '--cached', '--raw', '-z', '--no-renames', '--no-ext-diff', '--no-textconv',
]);
const fields = raw.split('\0');
if (fields.at(-1) === '') fields.pop();
if (!fields.length || fields.length % 2 !== 0) reject('staged index diff is empty or malformed');

const changedPaths = [];
for (let i = 0; i < fields.length; i += 2) {
  const header = fields[i];
  const file = fields[i + 1];
  const match = /^:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([A-Z][0-9]*)$/.exec(header);
  if (!match || typeof file !== 'string' || !file) reject('malformed staged index record');
  if (match[5] !== 'M') reject('only existing-file modifications are permitted: ' + file);
  if (match[1] !== '100644' || match[2] !== '100644') reject('file mode or type change rejected: ' + file);
  if (!allowed.has(file)) reject('unauthorized staged path: ' + file);
  changedPaths.push(file);
}
const sortedPaths = [...changedPaths].sort();
if (!sortedPaths.includes('data/dated-facts/facts.json')) reject('facts.json must be modified');
if (new Set(sortedPaths).size !== sortedPaths.length) reject('duplicate staged paths are not permitted');
if (!Array.isArray(manifest.changedPaths) ||
    !equal(manifest.changedPaths, sortedPaths)) {
  reject('manifest path list does not match the staged index');
}
if (!manifest.files || typeof manifest.files !== 'object' || Array.isArray(manifest.files) ||
    !equal(Object.keys(manifest.files).sort(), sortedPaths)) {
  reject('manifest file digest set does not match the staged index');
}

for (const file of sortedPaths) {
  const stagedBytes = gitBytes(['show', ':' + file]);
  if (sha256(stagedBytes) !== manifest.files[file]) reject('staged file digest mismatch: ' + file);
}

let proposalData;
try {
  proposalData = JSON.parse(git(['show', ':data/dated-facts/facts.json']));
} catch {
  reject('staged facts.json is not valid JSON');
}
if (proposalData.schemaVersion !== 1 || !proposalData.facts || typeof proposalData.facts !== 'object' ||
    !proposalData.pages || typeof proposalData.pages !== 'object') {
  reject('staged facts.json does not match the expected data schema');
}

const actualTree = git(['write-tree']).trim();
if (actualTree !== manifest.validatedTree || actualTree !== expectedTree) {
  reject('publisher index tree does not match the immutable validated tree');
}

process.stdout.write(
  'Immutable dated-facts artifact verified: ' + sortedPaths.length +
  ' allowlisted file(s), base ' + expectedBaseSha + ', tree ' + actualTree + '.\n'
);
