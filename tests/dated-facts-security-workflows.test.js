'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function readWorkflow(name) {
  return fs.readFileSync(path.join(root, '.github/workflows', name), 'utf8');
}

function jobBlock(source, name) {
  const marker = '\n  ' + name + ':\n';
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'missing job: ' + name);
  const bodyStart = start + marker.length;
  const rest = source.slice(bodyStart);
  const next = rest.search(/\n  [A-Za-z0-9_-]+:\n/);
  return next === -1 ? rest : rest.slice(0, next);
}

const cases = [
  {
    file: 'kilauea-discovery-guard.yml',
    readJob: 'guard',
    writeJob: 'publish',
    readCode: /node scripts\/ensure-kilauea-discovery\.mjs/,
    writeCode: /node scripts\/ensure-kilauea-discovery\.mjs/,
  },
  {
    file: 'lspp-agawa-status.yml',
    readJob: 'verify',
    writeJob: 'publish',
    readCode: /node scripts\/sync-lspp-agawa-status\.mjs/,
    writeCode: /node scripts\/sync-lspp-agawa-status\.mjs/,
  },
  {
    file: 'ferry-intelligence.yml',
    readJob: 'validate-and-monitor',
    writeJob: 'publish',
    readCode: /python3 -m unittest discover/,
    writeCode: /python3 scripts\/ferry_intelligence\.py/,
  },
];

for (const item of cases) {
  test(item.file + ' keeps PR code read-only and isolates main-only publishing', () => {
    const source = readWorkflow(item.file);
    const readJob = jobBlock(source, item.readJob);
    const writeJob = jobBlock(source, item.writeJob);

    assert.match(source, /^permissions:\n  contents: read$/m,
      'workflow-wide permissions must default to read-only');
    assert.match(source, /pull_request:/,
      'the workflow must retain its pull-request validation trigger');
    assert.match(readJob, /permissions:\n      contents: read/,
      'the PR validation job must have explicit read-only permissions');
    assert.match(readJob, /persist-credentials: false/,
      'checkout credentials must not persist in the PR validation workspace');
    assert.doesNotMatch(readJob, /(?:contents|issues|pull-requests): write/,
      'PR-controlled code must not execute in a write-enabled job');
    assert.doesNotMatch(readJob, /GH_TOKEN:/,
      'PR-controlled code must not receive a write token');
    assert.match(readJob, item.readCode,
      'the original PR validation/test path must remain active');

    assert.match(writeJob, /if: [^\n]*github\.event_name != 'pull_request'/,
      'the publisher must be excluded from pull_request events');
    assert.match(writeJob, /permissions:\n      contents: write/,
      'only the separate publisher job may request repository write');
    assert.match(writeJob, /ref: main/,
      'the publisher must check out trusted main rather than the PR head');
    assert.match(writeJob, /persist-credentials: false/,
      'publisher checkout must not persist credentials by default');
    assert.match(writeJob, item.writeCode,
      'the publisher must execute the trusted main-branch implementation');
    assert.doesNotMatch(writeJob, /github\.event\.pull_request\.head\.sha/,
      'the publisher must never check out PR-controlled code');
    assert.match(writeJob, /GH_TOKEN:/,
      'the isolated publisher must receive a token only for its write operation');
  });
}
