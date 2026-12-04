import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Only internal documentation and agent instructions are excluded. Unknown paths and
// missing history build. Agent skill folders and agent entry points are never served
// (outputDirectory is public/) and no build script reads them.
const AGENT_INSTRUCTION = /^(\.agents\/skills|\.claude\/skills|\.github\/skills)\/[^/]+\/.+\.md$/;
export function documentationOnly(paths) {
  return paths.length > 0 && paths.every(file =>
    file === 'README.md' || file === 'AGENTS.md' || file === 'CLAUDE.md' ||
    file === 'AGENT_CAPABILITY_POLICY.md' || file === 'GEMINI.md' ||
    file === '.github/copilot-instructions.md' ||
    /^docs\/.+\.md$/.test(file) || AGENT_INSTRUCTION.test(file));
}

// The hub is the only Vercel project that should build this repository. A second
// project (national-garden-water) was linked to it and rebuilt the whole hub on every
// push, then failed production aliasing because the hub already owns the vercel.json
// alias. Skip any project that is not the hub; an unknown or missing id still builds.
export const HUB_PROJECT_ID = 'prj_F0YwIFaBlvx5G32DXyzIKhrYas5s';
export function isForeignProject(projectId) {
  return typeof projectId === 'string' && projectId.startsWith('prj_') && projectId !== HUB_PROJECT_ID;
}

export function isMonitorDataBranch(ref) {
  return ref === 'pukaskwa-conditions-data' || ref === 'research/great-lakes-ice-data' || ref === 'seed-catalogs-data' || ref === 'seed-finder-data';
}

export function shouldSkipBuild({ previous, current = 'HEAD', cwd = process.cwd() } = {}) {
  if (!/^[a-f0-9]{40}$/i.test(previous || '') || !/^(HEAD|[a-f0-9]{40})$/i.test(current)) return false;
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', previous, current], { cwd, stdio: 'pipe' });
    const changed = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', previous, current], { cwd, encoding: 'utf8' });
    return documentationOnly(changed.split('\0').filter(Boolean));
  } catch { return false; }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const isForeign = isForeignProject(process.env.VERCEL_PROJECT_ID);
  const isDataOnly = !isForeign && isMonitorDataBranch(process.env.VERCEL_GIT_COMMIT_REF);
  const skip = isForeign || isDataOnly || shouldSkipBuild({ previous: process.env.VERCEL_GIT_PREVIOUS_SHA, current: process.env.VERCEL_GIT_COMMIT_SHA || 'HEAD' });
  console.log(isForeign ? `Skip: ${process.env.VERCEL_PROJECT_ID} is not the chrisizworski-com project.` : isDataOnly ? 'Skip: isolated monitoring data branch (not a site deployment).' : skip ? 'Skip: only internal Markdown documentation changed.' : 'Build: deployable changes or uncertain history.');
  // Vercel's ignored-build contract is inverted: 0 skips, 1 builds.
  process.exit(skip ? 0 : 1);
}
