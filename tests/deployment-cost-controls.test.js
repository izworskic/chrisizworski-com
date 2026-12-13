import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { documentationOnly, shouldSkipBuild, isMonitorDataBranch, isForeignProject, HUB_PROJECT_ID, isSkippedPreview } from '../scripts/ignore-docs-build.mjs';
import { readPinnedSource } from '../lib/pinned-build-source.mjs';

test('only files that cannot change the live site skip a production build', () => {
  assert.equal(documentationOnly(['docs/GROWTH_SESSION_LOG.md', 'README.md']), true);
  assert.equal(documentationOnly(['.agents/skills/web-quality-seo/SKILL.md', '.claude/skills/web-quality-seo/SKILL.md', '.github/skills/web-quality-seo/SKILL.md', 'CLAUDE.md', 'AGENTS.md']), true);
  assert.equal(documentationOnly(['.agents/skills/experience-investment/references/DECISION_LENSES.md']), true);
  // Owner decision 2026-12-13: tests, workflows, agent files and design-system docs never reach the site.
  for (const files of [['tests/deployment-build-contract.test.js'], ['.github/workflows/ci.yml'], ['.agents/skills/x/run.mjs'], ['.claude/settings.json'], ['.github/skills/x/SKILL.md', 'tests/skill-lint.test.js'], ['docs/widget.html'], ['design-systems/experience-os-v1/docs/EXPERIENCE_OS_2.md'], ['.mcp.json', 'verify.log']])
    assert.equal(documentationOnly(files), true, files.join(','));
  // Anything the build or the functions read still builds, including research/ (bundled by api/shorefeel.js) and ops/.
  for (const files of [[], ['public/guide.md'], ['docs/note.md', 'api/flight-assignment.js'], ['package-lock.json'], ['package.json'], ['vercel.json'], ['middleware.ts'], ['scripts/build-network-ads.mjs'], ['benchmarks/tool-network-registry.json'], ['data/x.json'], ['lib/x.js'], ['config/in-article-ads.json'], ['previews/sleeping-giant-explorer/explorer.js'], ['research/shorefeel/noaa/2026-07-15-12z.json'], ['ops/growth-command-center/Revenue-Command-Center.html'], ['assets/x.png'], ['tools/x.html'], ['tests/x.test.js', 'public/index.html'], ['docs/sub/README.md', 'data/README.md']])
    assert.equal(documentationOnly(files), false, files.join(','));
});

test('only named isolated monitoring data branches skip Vercel builds', () => {
  assert.equal(isMonitorDataBranch('pukaskwa-conditions-data'), true);
  assert.equal(isMonitorDataBranch('research/great-lakes-ice-data'), true);
  assert.equal(isMonitorDataBranch('seed-catalogs-data'), true);
  assert.equal(isMonitorDataBranch('seed-finder-data'), true);
  assert.equal(isMonitorDataBranch('big-island-snorkel-data'), true);
  assert.equal(isMonitorDataBranch('paddle-sites-data'), true);
  assert.equal(isMonitorDataBranch('paddle-sites-data-other'), false);
  assert.equal(isMonitorDataBranch('seed-catalogs-data-other'), false);
  assert.equal(isMonitorDataBranch('research/great-lakes-ice-data-other'), false);
  assert.equal(isMonitorDataBranch('research/great-lakes-ice-evidence-20261126'), false);
  assert.equal(isMonitorDataBranch('main'), false);
  assert.equal(isMonitorDataBranch('feat/pukaskwa-condition-monitor'), false);
  assert.equal(isMonitorDataBranch('pukaskwa-conditions-data-other'), false);
  assert.equal(isMonitorDataBranch(undefined), false);
});

test('only the hub Vercel project builds this repository', () => {
  assert.equal(isForeignProject(HUB_PROJECT_ID), false);
  assert.equal(isForeignProject('prj_F0xWJhEmBNsEObrDWN3bhAZPa93H'), true); // national-garden-water
  for (const id of [undefined, '', 'not-a-project-id']) assert.equal(isForeignProject(id), false);
  const run = env => {
    try { execFileSync(process.execPath, ['scripts/ignore-docs-build.mjs'], { env: { PATH: process.env.PATH, ...env }, stdio: 'pipe' }); return 0; }
    catch (error) { return error.status; }
  };
  assert.equal(run({ VERCEL_PROJECT_ID: 'prj_F0xWJhEmBNsEObrDWN3bhAZPa93H', VERCEL_GIT_COMMIT_REF: 'main' }), 0, 'foreign project skips');
  assert.equal(run({ VERCEL_PROJECT_ID: HUB_PROJECT_ID, VERCEL_GIT_COMMIT_REF: 'main' }), 1, 'hub builds');
  assert.equal(run({ VERCEL_GIT_COMMIT_REF: 'main' }), 1, 'missing project id builds');
});

test('Vercel builds production only; previews need a preview/ branch', () => {
  assert.equal(isSkippedPreview('preview', 'fix/snow-timeline'), true);
  assert.equal(isSkippedPreview('preview', 'feat/new-tool'), true);
  assert.equal(isSkippedPreview('preview', undefined), true);
  assert.equal(isSkippedPreview('preview', 'preview/snow-check'), false);
  assert.equal(isSkippedPreview('production', 'main'), false);
  for (const env of [undefined, '', 'development']) assert.equal(isSkippedPreview(env, 'fix/x'), false);
  const run = env => {
    try { execFileSync(process.execPath, ['scripts/ignore-docs-build.mjs'], { env: { PATH: process.env.PATH, ...env }, stdio: 'pipe' }); return 0; }
    catch (error) { return error.status; }
  };
  assert.equal(run({ VERCEL_PROJECT_ID: HUB_PROJECT_ID, VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'fix/x' }), 0, 'agent preview skips');
  assert.equal(run({ VERCEL_PROJECT_ID: HUB_PROJECT_ID, VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'preview/x' }), 1, 'opt-in preview builds');
  assert.equal(run({ VERCEL_PROJECT_ID: HUB_PROJECT_ID, VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main' }), 1, 'production builds');
});

test('prebuilt trial is manual, main-only, and cannot publish production', () => {
  const workflow = readFileSync('.github/workflows/prebuilt-preview.yml', 'utf8');
  const triggers = workflow.split('permissions:')[0];
  assert.match(triggers, /workflow_dispatch:/);
  assert.doesNotMatch(triggers, /\n\s+(push|pull_request|schedule):/);
  assert.match(workflow, /if: github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /build --standalone --non-interactive/);
  assert.match(workflow, /deploy --prebuilt --yes/);
  const commands = workflow.split('\n').filter(line => /^\s+(run:|["$a-z])/.test(line) && !line.trim().startsWith('#')).join('\n');
  assert.doesNotMatch(commands, /--prod\b|vercel.*\bpromote\b/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /VERCEL_CLI_VERSION: '63\.1\.2'/);
});

test('skip compares the whole range since deployment and builds with missing history', () => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'build-skip-'));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = message => { git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', message); return git('rev-parse', 'HEAD'); };
  try {
    git('init'); mkdirSync(path.join(cwd, 'docs')); writeFileSync(path.join(cwd, 'README.md'), 'start'); const base = commit('base');
    writeFileSync(path.join(cwd, 'docs/note.md'), 'note'); const docs = commit('docs');
    assert.equal(shouldSkipBuild({ previous: base, current: docs, cwd }), true);
    writeFileSync(path.join(cwd, 'site.js'), 'changed'); commit('code');
    writeFileSync(path.join(cwd, 'docs/note.md'), 'later note'); const current = commit('later docs');
    assert.equal(shouldSkipBuild({ previous: base, current, cwd }), false);
    assert.equal(shouldSkipBuild({ previous: '', current, cwd }), false);
    assert.equal(shouldSkipBuild({ previous: 'a'.repeat(40), current, cwd }), false);
    assert.equal(shouldSkipBuild({ previous: current, current: base, cwd }), false);
    assert.equal(shouldSkipBuild({ previous: current, current, cwd }), false);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('immutable Ballard source snapshots reject changed bytes or commit pins', () => {
  const directory = path.resolve('data/build-sources/ballard');
  const manifest = JSON.parse(readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
  const expected = '761a041de378f1265211122b1395c3968106a94e';
  for (const label of ['main', 'tour', 'salmon', 'api']) assert.ok(readPinnedSource(directory, manifest, label, expected).length > 1000);
  assert.throws(() => readPinnedSource(directory, manifest, 'main', 'b'.repeat(40)), /invalid manifest/);
  const corrupt = structuredClone(manifest); corrupt.files.main.sha256 = '0'.repeat(64);
  assert.throws(() => readPinnedSource(directory, corrupt, 'main', expected), /integrity failure/);
});
