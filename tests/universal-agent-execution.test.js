'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { doctor, route, score, inspect } = require('../ops/agent-execution/cli.cjs');
const c = require('../ops/agent-execution/contract.json');

const root = path.resolve(__dirname, '..');
const runCli = (cmd, payload) => JSON.parse(
  execFileSync(process.execPath, ['ops/agent-execution/cli.cjs', cmd], {
    cwd: root,
    input: JSON.stringify(payload),
    encoding: 'utf8'
  })
);
const passGates = (names, head, extra = {}) => Object.fromEntries(
  names.map(k => [k, { status: 'PASS', head, evidence: 'synthetic fixture', ...(extra[k] || {}) }])
);

test('entrypoints and weights', () => {
  a.equal(doctor().status, 'FILES_PRESENT');
  a.equal(Object.values(c.weights).reduce((x, y) => x + y, 0), 100);
  a.ok(fs.statSync(path.join(root, 'AGENTS.md')).size <= 32768);
  for (const p of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md']) {
    a.match(fs.readFileSync(path.join(root, p), 'utf8'), /AGENT_CAPABILITY_POLICY\.md/);
  }
});

test('routes combined work without authorizing opt-in tools', () => {
  const r = route({ kind: 'redesign', mode: 'IMPLEMENT', analytical: true, liveData: true });
  for (const s of ['PE-001', 'EX-001', 'EX-002', 'PY-001', 'OP-001']) a.ok(r.systems.includes(s));
  for (const g of ['browser', 'foundry', 'science', 'freshness', 'fullCI', 'review', 'ownerApproval']) a.ok(r.gates.includes(g));
  a.equal(r.explicitOnly, 'NOT AUTHORIZED');
  a.throws(() => route({ kind: 'unknown', mode: 'IMPLEMENT' }));
});

test('hard constraints and unknown evidence', () => {
  const guards = Object.fromEntries(c.hardConstraints.map(k => [k, 'PASS']));
  const x = { tier: 'CTR_RANK', guards, ratings: { visitor: { rating: 5, evidence: 'synthetic replay' } }, confidence: 0.8, effort: 2 };
  a.equal(score({ ...x, guards: { ...guards, privacy: 'UNKNOWN' } }).status, 'HOLD');
  a.deepEqual(score(x).range, [25, 100]);
  a.equal(score(x).status, 'PARTIAL');
  a.throws(() => score({ ...x, ratings: { visitor: { rating: 5 } } }));
});

test('missing, stale and non-independent evidence cannot authorize release', () => {
  const head = 'a'.repeat(40);
  const r = {
    schemaVersion: 1,
    task: 'synthetic',
    scope: 'synthetic',
    ownerRepo: 'example/test',
    branch: 'agent/example',
    pr: 1,
    head,
    mode: 'IMPLEMENT',
    risk: 'high',
    systems: ['PE-001'],
    lead: 'change-intake',
    next: 'inspect review',
    gates: {}
  };
  a.ok(inspect(r, head).outstanding.includes('fullCI'));
  r.gates = passGates(c.baseGates, head);
  a.ok(inspect(r, head).outstanding.includes('review'));
  r.gates.review.independence = 'INDEPENDENT';
  a.equal(inspect(r, head).status, 'STRUCTURAL_ONLY');
  a.equal(inspect(r).status, 'INCOMPLETE');
  a.ok(inspect(r).outstanding.includes('currentHead'));
  a.equal(inspect(r, 'b'.repeat(40)).status, 'STALE');
  a.equal(inspect(r, head).release, 'NOT AUTHORIZED');
});

test('mandatory companion retains opt-in and privacy rules; root points to it', () => {
  const read = p => fs.readFileSync(path.join(root, p), 'utf8');
  const agents = read('AGENTS.md');
  const policy = read('AGENT_CAPABILITY_POLICY.md');
  a.match(agents, /must read this file and its mandatory/);
  for (const phrase of [
    'Private growth data for agents',
    'HUGGING_FACE_CAPABILITIES',
    'EXPERIENCE_FOUNDRY',
    'PYTHON_INTELLIGENCE_OS_V1',
    'only when Penpot is explicitly requested',
    'Never invoke Penpot automatically',
    'Do not auto-merge.'
  ]) {
    a.ok(policy.toLowerCase().includes(phrase.toLowerCase()), phrase);
  }
  a.match(read('docs/skill-evals/universal-agent-execution.md'), /actual agent evidence/i);
});

test('freshness route enforces liveData, freshness and sentinel without polluting incident route', () => {
  const freshness = route({ kind: 'freshness', mode: 'FIX' });
  a.equal(freshness.liveData, true);
  a.ok(freshness.systems.includes('OP-001'));
  a.ok(freshness.gates.includes('freshness'));
  a.ok(freshness.gates.includes('sentinel'));

  const incident = route({ kind: 'incident', mode: 'FIX' });
  a.equal(incident.liveData, false);
  a.ok(incident.systems.includes('OP-001'));
  a.ok(!incident.gates.includes('freshness'));
  a.ok(!incident.gates.includes('sentinel'));
});

test('inspect requires freshness and sentinel gates for freshness and liveData records', () => {
  const head = 'a'.repeat(40);
  const r = {
    schemaVersion: 1,
    task: 'freshness check',
    scope: 'feed monitor',
    ownerRepo: 'example/test',
    branch: 'agent/freshness',
    pr: 2,
    head,
    mode: 'FIX',
    kind: 'freshness',
    liveData: true,
    risk: 'low',
    systems: ['PE-001', 'OP-001'],
    lead: 'freshness-watch',
    next: 'verify feeds',
    gates: passGates(c.baseGates, head)
  };
  const missing = inspect(r, head);
  a.equal(missing.status, 'INCOMPLETE');
  a.ok(missing.outstanding.includes('freshness'));
  a.ok(missing.outstanding.includes('sentinel'));

  r.gates = passGates([...c.baseGates, 'freshness', 'sentinel'], head);
  a.equal(inspect(r, head).status, 'STRUCTURAL_ONLY');
});

test('CLI resume, status and verify require currentHead while handoff validates at r.head', () => {
  const head = 'a'.repeat(40);
  const r = {
    schemaVersion: 1,
    task: 'resume check',
    scope: 'execution contract',
    ownerRepo: 'example/test',
    branch: 'agent/resume',
    pr: 3,
    head,
    mode: 'IMPLEMENT',
    risk: 'low',
    systems: ['PE-001'],
    lead: 'change-intake',
    next: 'resume work',
    gates: passGates(c.baseGates, head)
  };

  a.equal(inspect(r).status, 'INCOMPLETE');
  a.ok(inspect(r).outstanding.includes('currentHead'));

  for (const cmd of ['resume', 'status', 'verify']) {
    const missingHead = runCli(cmd, { record: r });
    a.equal(missingHead.status, 'INCOMPLETE');
    a.ok(missingHead.outstanding.includes('currentHead'));

    const matchedHead = runCli(cmd, { record: r, currentHead: head });
    a.equal(matchedHead.status, 'STRUCTURAL_ONLY');

    const staleHead = runCli(cmd, { record: r, currentHead: 'b'.repeat(40) });
    a.equal(staleHead.status, 'STALE');
  }

  const handoffResult = runCli('handoff', { record: r });
  a.equal(handoffResult.status, 'STRUCTURAL_ONLY');
});

test('newTool in PROPOSE mode preserves opportunityScout and excludes implementation-only gates', () => {
  const routed = route({ kind: 'newTool', mode: 'PROPOSE' });
  a.deepEqual(routed.prerequisites, ['opportunity-scout']);
  a.ok(routed.gates.includes('opportunityScout'));
  a.ok(routed.gates.includes('experience'));
  a.ok(!routed.gates.includes('fullCI'));
  a.ok(!routed.gates.includes('browser'));
  a.ok(!routed.gates.includes('foundry'));

  const head = 'a'.repeat(40);
  const proposalGates = routed.gates.filter(g => g !== 'opportunityScout');
  const r = {
    schemaVersion: 1,
    task: 'propose new tool',
    scope: 'new tool proposal',
    ownerRepo: 'example/test',
    branch: 'agent/new-tool',
    pr: 4,
    head,
    mode: 'PROPOSE',
    kind: 'newTool',
    prerequisites: routed.prerequisites,
    risk: 'low',
    systems: routed.systems,
    lead: routed.lead,
    next: 'review proposal',
    gates: passGates(proposalGates, head)
  };

  const withoutScout = inspect(r, head);
  a.equal(withoutScout.status, 'INCOMPLETE');
  a.deepEqual(withoutScout.outstanding, ['opportunityScout']);

  r.gates.opportunityScout = { status: 'PASS', head, evidence: 'opportunity-scout scored' };
  a.equal(inspect(r, head).status, 'STRUCTURAL_ONLY');
});

test('CLI reports diagnostic error message on invalid input', () => {
  let stderr = '';
  try {
    execFileSync(process.execPath, ['ops/agent-execution/cli.cjs', 'route'], {
      cwd: root,
      input: JSON.stringify({ kind: 'unknown', mode: 'IMPLEMENT' }),
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    a.fail('expected non-zero exit');
  } catch (err) {
    stderr = err.stderr;
    a.equal(err.status, 1);
  }
  a.match(stderr, /Invalid or incomplete input: classify task/);
});

test('small interactive fix preserves interactive flag from route into inspect', () => {
  const routed = route({ kind: 'small', mode: 'FIX', interactive: true });
  a.equal(routed.interactive, true);
  a.ok(routed.gates.includes('browser'));
  const head = 'a'.repeat(40);
  const r = {
    schemaVersion: 1,
    task: 'small interactive fix',
    scope: 'map button',
    ownerRepo: 'example/test',
    branch: 'agent/small-interactive',
    pr: 5,
    head,
    mode: routed.mode,
    kind: routed.kind,
    interactive: routed.interactive,
    risk: 'low',
    systems: routed.systems,
    lead: routed.lead,
    next: 'verify browser',
    gates: passGates(routed.gates.filter(g => g !== 'browser'), head)
  };
  const missingBrowser = inspect(r, head);
  a.equal(missingBrowser.status, 'INCOMPLETE');
  a.deepEqual(missingBrowser.outstanding, ['browser']);
});

test('route preserves requireImplementationGates override for REVIEW and PROPOSE handoffs', () => {
  const routed = route({ kind: 'redesign', mode: 'REVIEW', requireImplementationGates: true });
  a.equal(routed.requireImplementationGates, true);
  for (const g of ['fullCI', 'browser', 'foundry']) a.ok(routed.gates.includes(g), g);
  const head = 'a'.repeat(40);
  const r = {
    schemaVersion: 1,
    task: 'audit redesign with implementation gates',
    scope: 'redesign review',
    ownerRepo: 'example/test',
    branch: 'agent/redesign-review',
    pr: 6,
    head,
    mode: routed.mode,
    kind: routed.kind,
    requireImplementationGates: routed.requireImplementationGates,
    risk: 'high',
    systems: routed.systems,
    lead: routed.lead,
    next: 'complete implementation gates',
    gates: passGates(routed.gates.filter(g => !['fullCI', 'browser', 'foundry'].includes(g)), head)
  };
  const missingImpl = inspect(r, head);
  a.equal(missingImpl.status, 'INCOMPLETE');
  for (const g of ['fullCI', 'browser', 'foundry']) a.ok(missingImpl.outstanding.includes(g), g);
});
