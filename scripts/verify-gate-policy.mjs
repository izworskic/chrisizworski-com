// Merge-gate policy for `npm run verify:all` (owner decision 2026-12-13).
//
// The steps that hold a merge: the repository tests (every tool's own tests), source checks, the
// sitemap index, and the guards for creator identity, the tool registry and extracted-tool routing.
// Everything else named benchmark:* or audit:*, plus freshness, reports without blocking.
// A new step that is not a benchmark or audit blocks until someone decides otherwise.
export const BLOCKING_STEPS = new Set([
  'test', 'verify', 'verify:nyc-python', 'verify:sitemap-index',
  'benchmark:seo', 'benchmark:entity', 'benchmark:creator-attribution',
  'benchmark:tool-network', 'benchmark:extracted-routing',
]);
export function isAdvisoryStep(script) {
  if (BLOCKING_STEPS.has(script)) return false;
  return script === 'freshness' || /^(benchmark|audit):/.test(script);
}
