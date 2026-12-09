// Publish one Great Lakes Freighter Weekly episode into the site repo.
//
// What it does:
//   1. Copies the episode MP3 to public/audio/freighter-weekly/<slug>.mp3
//      (or uploads it to Vercel Blob when BLOB_READ_WRITE_TOKEN is set,
//      and uses the Blob URL instead). Every episode's audio stays in
//      place permanently: the archive is the full episode list in
//      episodes.json plus every MP3 and transcript in
//      public/audio/freighter-weekly/, and the player lists them all
//      under Past episodes. Nothing is ever pruned, so an old
//      episode's link never breaks. Cost is about 6 MB of repo per
//      episode (roughly 300 MB a year); Blob storage is the long-term
//      answer when a BLOB_READ_WRITE_TOKEN is set.
//   2. Copies script.txt next to it as <slug>-transcript.txt.
//   3. Prepends the episode to data/freighter-weekly/episodes.json.
//   4. Re-renders the player section on
//      public/great-lakes-freighter-tracking/index.html between the
//      <!-- freighter-weekly:start --> and <!-- freighter-weekly:end -->
//      markers. On the first run it inserts the section right before
//      <section id="live-map">. It never touches ads, the map, or AIS code.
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
import { basename, dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = undefined) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
};

const packageDir = resolve(flag('--package') ?? '');
const date = flag('--date') ?? '';
const title = flag('--title') ?? '';
const description = flag('--description') ?? '';
const durationSeconds = Number(flag('--duration-seconds') ?? '0');
const root = resolve(flag('--root') ?? process.cwd());
const slug = flag('--slug') ?? `${date}-${slugify(title)}`;

if (!packageDir || !existsSync(packageDir)) fail('--package <dir> is required and must exist');
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('--date must be YYYY-MM-DD');
if (!title) fail('--title is required');
if (!description) fail('--description is required');
if (!durationSeconds || durationSeconds <= 0) fail('--duration-seconds is required');

const mp3s = readdirSync(packageDir).filter((f) => f.toLowerCase().endsWith('.mp3'));
if (mp3s.length !== 1) fail(`package dir must contain exactly one MP3, found ${mp3s.length}`);
const mp3Path = join(packageDir, mp3s[0]);
const scriptPath = join(packageDir, 'script.txt');
if (!existsSync(scriptPath)) fail('package dir must contain script.txt');
const sourcesPath = join(packageDir, 'sources.txt');
if (!existsSync(sourcesPath)) console.warn('warning: no sources.txt in package dir');

const audioDir = join(root, 'public', 'audio', 'freighter-weekly');
const dataDir = join(root, 'data', 'freighter-weekly');
mkdirSync(audioDir, { recursive: true });
mkdirSync(dataDir, { recursive: true });

// 1. Audio: Vercel Blob when a token is set, repo file otherwise.
let audioUrl = `/audio/freighter-weekly/${slug}.mp3`;
const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
if (blobToken) {
  const { put } = await import('@vercel/blob');
  const blob = await put(`freighter-weekly/${slug}.mp3`, readFileSync(mp3Path), {
    access: 'public',
    contentType: 'audio/mpeg',
  });
  audioUrl = blob.url;
  console.log(`uploaded MP3 to Blob: ${audioUrl}`);
} else {
  cpSync(mp3Path, join(audioDir, `${slug}.mp3`));
  console.log(`copied MP3 to public/audio/freighter-weekly/${slug}.mp3`);
}

// 2. Transcript next to the audio. Old episodes are never deleted:
//    the archive is every MP3 and transcript in this directory plus
//    the full list in episodes.json.
cpSync(scriptPath, join(audioDir, `${slug}-transcript.txt`));

// 3. episodes.json, newest first.
const episodesPath = join(dataDir, 'episodes.json');
let episodes = [];
if (existsSync(episodesPath)) episodes = JSON.parse(readFileSync(episodesPath, 'utf8'));
if (episodes.some((e) => e.slug === slug)) fail(`episode ${slug} is already in episodes.json`);
episodes.unshift({
  date,
  title,
  slug,
  durationSeconds,
  durationLabel: durationLabel(durationSeconds),
  description,
  audio: audioUrl,
  transcript: `/audio/freighter-weekly/${slug}-transcript.txt`,
});
writeFileSync(episodesPath, `${JSON.stringify(episodes, null, 2)}\n`);

// 4. Re-render the player section on the tracker page.
const trackerPath = join(root, 'public', 'great-lakes-freighter-tracking', 'index.html');
if (!existsSync(trackerPath)) fail(`tracker page not found: ${trackerPath}`);
const html = readFileSync(trackerPath, 'utf8');
const section = renderPlayer(episodes);
const start = '<!-- freighter-weekly:start -->';
const end = '<!-- freighter-weekly:end -->';
// Indent the whole block two spaces to match the page's sections.
const block = [start, section, end].join('\n').split('\n').map((l) => (l ? `  ${l}` : l)).join('\n');
let next;
if (html.includes(start) && html.includes(end)) {
  next = html.replace(
    new RegExp(`${escapeRegExp(start)}[\\s\\S]*?${escapeRegExp(end)}`),
    () => block,
  );
} else {
  const anchor = '<section id="live-map"';
  const at = html.indexOf(anchor);
  if (at < 0) fail('could not find the live-map section to insert the player before');
  const lineStart = html.lastIndexOf('\n', at) + 1;
  const indent = html.slice(lineStart, at);
  next = `${html.slice(0, lineStart)}${block}\n\n${indent}${html.slice(at)}`;
}
writeFileSync(trackerPath, next);

console.log(`published "${title}" (${date}, ${durationLabel(durationSeconds)})`);
console.log('changed:');
console.log(`  public/great-lakes-freighter-tracking/index.html`);
console.log(`  data/freighter-weekly/episodes.json`);
console.log(`  public/audio/freighter-weekly/${slug}.mp3`);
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
