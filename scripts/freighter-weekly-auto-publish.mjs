// Weekly auto-publish driver for Great Lakes Freighter Weekly.
//
// Takes a finished episode package (one MP3 + script.txt, made by the
// Sunday episode run) and prepares it for a pull request:
//   1. Refreshes the working copy from main so it never goes stale:
//      the tracker page, episodes.json, the publish script, and any
//      episode audio/transcripts the refreshed episodes.json lists.
//   2. Runs scripts/publish-freighter-weekly.mjs against that copy.
//   3. Prints the branch name, PR title, and changed files so the
//      caller can open the PR.
//
// This script only updates files. It never pushes, never opens the PR
// itself, and never pushes straight to main. No ad changes, ever.
//
// Usage (from anywhere; --root is the working copy of the repo):
//   node scripts/freighter-weekly-auto-publish.mjs \
//     --package ~/workspace/podcasts/freighter-weekly/2026-12-13 \
//     --date 2026-12-13 --title "Episode Title" \
//     --description "One-line summary." --duration-seconds 391 \
//     --root ~/workspace/goals/300-day-adsense-by-spring-2027/hidden_files/freighter-weekly-build/repo
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = undefined) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
};

const packageDir = resolve(flag('--package') ?? '');
const date = flag('--date') ?? '';
const title = flag('--title') ?? '';
const description = flag('--description') ?? '';
const durationSeconds = flag('--duration-seconds') ?? '';
const root = resolve(flag('--root') ?? process.cwd());
const repo = flag('--repo') ?? 'izworskic/chrisizworski-com';
const branch = flag('--branch') ?? 'main';

if (!packageDir || !existsSync(packageDir)) fail('--package <dir> is required and must exist');
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('--date must be YYYY-MM-DD');
if (!title) fail('--title is required');
if (!description) fail('--description is required');
if (!durationSeconds || Number(durationSeconds) <= 0) fail('--duration-seconds is required');

const rawBase = `https://raw.githubusercontent.com/${repo}/${branch}`;
const trackerRel = 'public/great-lakes-freighter-tracking/index.html';
const episodesRel = 'data/freighter-weekly/episodes.json';
const publishRel = 'scripts/publish-freighter-weekly.mjs';

// 1. Refresh the working copy from main.
const tracker = await fetch(`${rawBase}/${trackerRel}`);
if (!tracker.ok) fail(`could not fetch ${trackerRel}: HTTP ${tracker.status}`);
const trackerHtml = await tracker.text();
if (trackerHtml.includes('<!-- freighter-weekly:paused -->')) fail('Freighter Weekly is paused on this site');
const trackerPath = join(root, trackerRel);
mkdirSync(dirname(trackerPath), { recursive: true });
writeFileSync(trackerPath, trackerHtml);
console.log(`refreshed ${trackerRel} from ${branch}`);
await refresh(episodesRel);
await refresh(publishRel);

// Sync any episode audio/transcripts the refreshed episodes.json lists,
// so the working copy holds the full archive roster.
const episodesPath = join(root, episodesRel);
let episodes = [];
try {
  episodes = JSON.parse(readFileSync(episodesPath, 'utf8'));
} catch {
  fail(`could not parse refreshed ${episodesRel}`);
}
for (const ep of episodes) {
  for (const rel of [ep.audio, ep.transcript]) {
    if (typeof rel === 'string' && rel.startsWith('/audio/freighter-weekly/')) {
      // Site path /audio/... lives in the repo at public/audio/...
      const repoRel = `public${rel}`;
      const local = join(root, repoRel);
      if (!existsSync(local)) await refresh(repoRel, rel.endsWith('.mp3'));
    }
  }
}

// Snapshot the audio dir so we can report what changed.
const audioDir = join(root, 'public', 'audio', 'freighter-weekly');
const beforeAudio = existsSync(audioDir) ? new Set(readdirSync(audioDir)) : new Set();

// 2. Run the publish script against the refreshed copy.
const publishScript = join(root, publishRel);
if (!existsSync(publishScript)) fail(`publish script not found: ${publishScript}`);
execFileSync(
  process.execPath,
  [
    publishScript,
    '--package', packageDir,
    '--date', date,
    '--title', title,
    '--description', description,
    '--duration-seconds', durationSeconds,
    '--root', root,
  ],
  { stdio: 'inherit' },
);

// 3. Report what changed, for the PR step.
const afterAudio = existsSync(audioDir) ? new Set(readdirSync(audioDir)) : new Set();
const addedAudio = [...afterAudio].filter((f) => !beforeAudio.has(f)).sort();
const prunedAudio = [...beforeAudio].filter((f) => !afterAudio.has(f)).sort();
console.log('---');
console.log(`branch: freighter-weekly/${date}`);
console.log(`pr-title: Freighter Weekly: ${title} (${date})`);
console.log('changed files:');
console.log(`  ${trackerRel}`);
console.log(`  ${episodesRel}`);
for (const f of addedAudio) console.log(`  public/audio/freighter-weekly/${f}`);
for (const f of prunedAudio) console.log(`  (pruned) public/audio/freighter-weekly/${f}`);
console.log('next: open a pull request from the branch above with these files. Never push straight to main.');

async function refresh(rel, binary = false) {
  const url = `${rawBase}/${rel}`;
  const res = await fetch(url);
  if (!res.ok) fail(`could not fetch ${url}: HTTP ${res.status}`);
  const local = join(root, rel);
  mkdirSync(dirname(local), { recursive: true });
  if (binary) {
    writeFileSync(local, Buffer.from(await res.arrayBuffer()));
  } else {
    writeFileSync(local, await res.text());
  }
  console.log(`refreshed ${rel} from ${branch}`);
}

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}
