// Publish one Great Lakes Freighter Weekly episode into the site repo.
//
// What it does:
//   1. Copies the episode MP3 to public/audio/freighter-weekly/<slug>.mp3
//      (or links to an already-uploaded public Blob via --audio-url).
//      The archive is permanent: every episode stays in episodes.json
//      and every local MP3 and transcript stays in
//      public/audio/freighter-weekly/, and the player lists them all
//      under Past episodes. Nothing is ever pruned, so an old
//      episode's link never breaks. Cost is about 6 MB of repo per
//      episode (roughly 300 MB a year); pre-uploaded Blob audio via
//      --audio-url is the long-term answer when the repo gets heavy.
//   2. Copies script.txt next to it as <slug>-transcript.txt.
//   3. Prepends the episode to data/freighter-weekly/episodes.json.
//   4. Re-renders the player section on
//      public/great-lakes-freighter-tracking/index.html between the
//      <!-- freighter-weekly:start --> and <!-- freighter-weekly:end -->
//      markers. On first run, inserts after the live map, before the
//      winter layup handoff. It never touches ads, the map, or AIS code.
//
// Usage (from the repo root):
//   node scripts/publish-freighter-weekly.mjs --package <dir> \
//     --date 2026-12-06 --title "Six Weeks Left on the Lakes" \
//     --description "One-line summary." --duration-seconds 391
//
// The package dir must contain the MP3 and script.txt. sources.txt is
// optional (warns when missing). The script only updates files; the
// caller opens the pull request. It never pushes straight to main.
//
// No ad changes, ever. The player has no autoplay and the episode list is
// plain HTML, so it works with JavaScript disabled.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = undefined) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
};

const packageArg = flag('--package');
const packageDir = resolve(packageArg ?? '');
const date = flag('--date') ?? '';
const title = flag('--title') ?? '';
const description = flag('--description') ?? '';
const durationSeconds = Number(flag('--duration-seconds') ?? '0');
const root = resolve(flag('--root') ?? process.cwd());
const slug = flag('--slug') ?? `${date}-${slugify(title)}`;

if (!packageArg || !existsSync(packageDir)) fail('--package <dir> is required and must exist');
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('--date must be YYYY-MM-DD');
if (!title) fail('--title is required');
if (!description) fail('--description is required');
if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) fail('--duration-seconds is required');
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) fail('--slug must be a lowercase URL-safe slug');

const mp3s = readdirSync(packageDir).filter((f) => f.toLowerCase().endsWith('.mp3'));
if (mp3s.length !== 1) fail(`package dir must contain exactly one MP3, found ${mp3s.length}`);
const mp3Path = join(packageDir, mp3s[0]);
const scriptPath = join(packageDir, 'script.txt');
if (!existsSync(scriptPath)) fail('package dir must contain script.txt');
const sourcesPath = join(packageDir, 'sources.txt');
if (!existsSync(sourcesPath)) console.warn('warning: no sources.txt in package dir');

const audioDir = join(root, 'public', 'audio', 'freighter-weekly');
const dataDir = join(root, 'data', 'freighter-weekly');
const episodesPath = join(dataDir, 'episodes.json');
const trackerPath = join(root, 'public', 'great-lakes-freighter-tracking', 'index.html');
let episodes = existsSync(episodesPath) ? JSON.parse(readFileSync(episodesPath, 'utf8')) : [];
if (!Array.isArray(episodes)) fail('episodes.json must contain an array');
if (episodes.some((e) => e.slug === slug)) fail(`episode ${slug} is already in episodes.json`);
if (!existsSync(trackerPath)) fail(`tracker page not found: ${trackerPath}`);
const html = readFileSync(trackerPath, 'utf8');
if (html.includes('<!-- freighter-weekly:paused -->')) fail('Freighter Weekly is paused on this site');

// The normal publishing path is dependency-free. Optional external audio
// must have been uploaded separately; never implicitly provision/upload Blob.
let audioUrl = `/audio/freighter-weekly/${slug}.mp3`;
const external = flag('--audio-url');
if (args.includes('--audio-url') && !external) fail('--audio-url requires a public Blob URL');
if (external) {
  let url;
  try { url = new URL(external); } catch { fail('--audio-url must be a valid public Blob URL'); }
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.public.blob.vercel-storage.com') ||
      url.username || url.password || url.port || url.search || url.hash ||
      !url.pathname.toLowerCase().endsWith('.mp3')) fail('--audio-url must be a public HTTPS Blob MP3 URL');
  audioUrl = url.href;
} else if (process.env.BLOB_READ_WRITE_TOKEN) {
  console.warn('Blob token present; publishing locally. Use --audio-url for pre-uploaded public audio.');
}
const episode = { date, title, slug, durationSeconds, durationLabel: durationLabel(durationSeconds),
  description, audio: audioUrl, transcript: `/audio/freighter-weekly/${slug}-transcript.txt` };
const sorted = [episode, ...episodes].sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug));
// Full archive: every episode stays listed, no four-newest cap.
const retained = sorted;
const start = '<!-- freighter-weekly:start -->';
const end = '<!-- freighter-weekly:end -->';
const anchor = '  <aside class="layup-handoff"';
const block = [start, renderPlayer(retained), end].join('\n').split('\n').map((l) => l ? `  ${l}` : l).join('\n');
const markerPattern = new RegExp(`^ *${escapeRegExp(start)}[\\s\\S]*?${escapeRegExp(end)}[ \\t]*\\n?`, 'm');
if (html.includes(start) !== html.includes(end) || (html.includes(start) && !markerPattern.test(html))) {
  fail('incomplete player markers');
}
const without = html.replace(markerPattern, '');
const at = without.indexOf(anchor);
if (at < 0 || without.indexOf('<section id="live-map"') < 0 || at < without.indexOf('<section id="live-map"')) {
  fail('could not locate the post-map player anchor');
}
const next = without.slice(0, at) + block + '\n\n' + without.slice(at);

// Check the retained archive before mutating any files. Only the new
// episode's files are not expected to exist yet.
const localPrefix = '/audio/freighter-weekly/';
for (const e of retained.filter((e) => e.slug !== slug)) {
  for (const asset of [e.audio, e.transcript]) {
    if (typeof asset !== 'string' || (asset.startsWith(localPrefix) &&
        !existsSync(join(audioDir, asset.slice(localPrefix.length))))) fail(`retained episode asset missing: ${asset}`);
  }
}
mkdirSync(audioDir, { recursive: true });
mkdirSync(dataDir, { recursive: true });
if (!external) cpSync(mp3Path, join(audioDir, `${slug}.mp3`));
cpSync(scriptPath, join(audioDir, `${slug}-transcript.txt`));
writeFileSync(episodesPath, `${JSON.stringify(retained, null, 2)}\n`);
writeFileSync(trackerPath, next);

// No pruning: the archive keeps every episode's audio and transcript.
// Remote audio is never deleted by this publisher either.

console.log(`published "${title}" (${date}, ${durationLabel(durationSeconds)})`);
console.log('changed:');
console.log(`  public/great-lakes-freighter-tracking/index.html`);
console.log(`  data/freighter-weekly/episodes.json`);
if (!external) console.log(`  public/audio/freighter-weekly/${slug}.mp3`);
console.log(`  public/audio/freighter-weekly/${slug}-transcript.txt`);
console.log('next: open a pull request with these files. Never push straight to main.');

function renderPlayer(list) {
  const [latest, ...rest] = list;
  const lines = [];
  lines.push('<section class="content-section freighter-weekly" id="freighter-weekly" aria-labelledby="freighter-weekly-title">');
  lines.push('  <h2 class="section-heading" id="freighter-weekly-title">Great Lakes Freighter Weekly</h2>');
  lines.push('  <p>A short weekly listen on what the boats are doing, where the ice is, and when the Soo Locks open and close. New episodes most Sundays.</p>');
  lines.push('  <article>');
  lines.push(`    <h3>${esc(latest.title)}</h3>`);
  lines.push(`    <p>${esc(latest.date)} &middot; ${esc(latest.durationLabel)}</p>`);
  lines.push(`    <p>${esc(latest.description)}</p>`);
  lines.push(`    <audio controls preload="none" src="${esc(latest.audio)}"></audio>`);
  lines.push(`    <p><a href="${esc(latest.transcript)}">Read the transcript</a></p>`);
  lines.push('  </article>');
  if (rest.length) {
    lines.push('  <h3>Past episodes</h3>');
    lines.push('  <ul>');
    for (const ep of rest) {
      lines.push(`    <li><a href="${esc(ep.audio)}">${esc(ep.title)}</a> &middot; ${esc(ep.date)} &middot; ${esc(ep.durationLabel)} &middot; <a href="${esc(ep.transcript)}">Transcript</a></li>`);
    }
    lines.push('  </ul>');
  }
  lines.push('</section>');
  return lines.join('\n');
}

function durationLabel(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `about ${m} minutes`;
}

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function esc(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}
