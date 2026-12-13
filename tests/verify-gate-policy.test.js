import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BLOCKING_STEPS, isAdvisoryStep } from '../scripts/verify-gate-policy.mjs';

test('tests, source checks and identity/registry guards block; other benchmarks and freshness advise', () => {
  for (const step of ['test', 'verify', 'verify:sitemap-index', 'benchmark:seo', 'benchmark:creator-attribution', 'benchmark:tool-network', 'benchmark:extracted-routing'])
    assert.equal(isAdvisoryStep(step), false, step);
  for (const step of ['freshness', 'benchmark:ctr', 'benchmark:winter', 'audit:boat-launch-source'])
    assert.equal(isAdvisoryStep(step), true, step);
  assert.equal(isAdvisoryStep('verify:some-new-check'), false, 'unknown non-benchmark steps block by default');
});

test('every blocking step is still part of verify:all', () => {
  const tokens = JSON.parse(readFileSync('package.json', 'utf8')).scripts['verify:all'].split(/\s+/);
  for (const step of BLOCKING_STEPS) assert.ok(tokens.includes(step), `${step} missing from verify:all`);
});
