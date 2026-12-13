import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Files that cannot change what Vercel serves (owner decision 2026-12-13). Checked by tracing a full
// `npm run build:site` (files it reads: api, benchmarks, config, data, lib, middleware.ts,
// package.json, previews, public, scripts, vercel.json) and the functions' imports (they also read
// research/ and ops/). Everything below is read by neither, so a push that touches only these skips
// the Vercel build. Any other path, or missing history, builds.
const NON_LIVE_DIRS = ['docs/', 'tests/', '.github/', '.agents/', '.claude/', '.codex/', '.cursor/',
  'audit/', 'artifacts/', 'design-systems/', 'experience-foundry/', 'supabase/'];
const NON_LIVE_ROOT_FILES = new Set(['.gitignore', '.mcp.json', '.env.example', 'verify.log', 'lighthouserc.web-quality.cjs']);
export function nonLiveOnly(paths) {
  return paths.length > 0 && paths.every(file =>
    NON_LIVE_DIRS.some(dir => file.startsWith(dir)) ||
    NON_LIVE_ROOT_FILES.has(file) ||
    (!file.includes('/') && file.endsWith('.md')));
}
// Older name kept for callers and tests.
export const documentationOnly = nonLiveOnly;

// The hub is the only Vercel project that should build this repository. A second
// project (national-garden-water) was linked to it and rebuilt the whole hub on every
// push, then failed production aliasing because the hub already owns the vercel.json
// alias. Skip any project that is not the hub; an unknown or missing id still builds.
export const HUB_PROJECT_ID = 'prj_F0YwIFaBlvx5G32DXyzIKhrYas5s';
export function isForeignProject(projectId) {
  return typeof projectId === 'string' && projectId.startsWith('prj_') && projectId !== HUB_PROJECT_ID;
}

export function isMonitorDataBranch(ref) {
  return ref === 'pukaskwa-conditions-data' || ref === 'research/great-lakes-ice-data' || ref === 'seed-catalogs-data' || ref === 'seed-finder-data' || ref === 'paddle-sites-data' || ref === 'big-island-snorkel-data';
}

// Preview builds cost build minutes on every agent push and nothing reads them: CI builds and
// browser-tests its own copy of the site (Agent branch verification). Owner decision 2026-12-13:
// Vercel builds Production (main) only. A branch named preview/<anything> still gets a preview
// when a person needs one. An unknown or missing environment still builds.
export const PREVIEW_OPT_IN_PREFIX = 'preview/';
export function isSkippedPreview(vercelEnv, ref) {
  if (vercelEnv !== 'preview') return false;
  return !(typeof ref === 'string' && ref.startsWith(PREVIEW_OPT_IN_PREFIX));
}

export function shouldSkipBuild({ previous, current = 'HEAD', cwd = process.cwd() } = {}) {
  if (!/^[a-f0-9]{40}$/i.test(previous || '') || !/^(HEAD|[a-f0-9]{40})$/i.test(current)) return false;
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', previous, current], { cwd, stdio: 'pipe' });
    const changed = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', previous, current], { cwd, encoding: 'utf8' });
    return nonLiveOnly(changed.split('\0').filter(Boolean));
  } catch { return false; }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const isForeign = isForeignProject(process.env.VERCEL_PROJECT_ID);
  const isDataOnly = !isForeign && isMonitorDataBranch(process.env.VERCEL_GIT_COMMIT_REF);
  const isPreview = !isForeign && !isDataOnly && isSkippedPreview(process.env.VERCEL_ENV, process.env.VERCEL_GIT_COMMIT_REF);
  const skip = isForeign || isDataOnly || isPreview || shouldSkipBuild({ previous: process.env.VERCEL_GIT_PREVIOUS_SHA, current: process.env.VERCEL_GIT_COMMIT_SHA || 'HEAD' });
  console.log(isForeign ? `Skip: ${process.env.VERCEL_PROJECT_ID} is not the chrisizworski-com project.` : isDataOnly ? 'Skip: isolated monitoring data branch (not a site deployment).' : isPreview ? `Skip: preview builds are off; name the branch ${PREVIEW_OPT_IN_PREFIX}... to get one.` : skip ? 'Skip: only files that do not change the live site (docs, tests, agent and workflow files).' : 'Build: deployable changes or uncertain history.');
  // Vercel's ignored-build contract is inverted: 0 skips, 1 builds.
  process.exit(skip ? 0 : 1);
}
