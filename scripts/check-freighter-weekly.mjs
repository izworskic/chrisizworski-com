// Validate the Great Lakes Freighter Weekly player state in a repo copy.
//
// Checks:
//   - data/freighter-weekly/episodes.json parses, is newest-first,
//     has unique slugs, and every episode has date, title, slug,
//     durationSeconds, description, audio, and transcript.
//   - Every episode audio and transcript that lives in the repo
//     (/audio/freighter-weekly/...) actually exists, and each MP3 is
//     under 25 MB (the GitHub web-upload limit).
//   - The tracker page carries the freighter-weekly markers and shows
//     the latest episode (title + audio src).
//
// Usage (from the repo root): node scripts/check-freighter-weekly.mjs
// Exits 0 when everything passes, 1 with the failures listed.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? process.cwd());
const failures = [];
const ok = (msg) => console.log(`ok: ${msg}`);

const trackerPath = join(root, 'public', 'great-lakes-freighter-tracking', 'index.html');
if (existsSync(trackerPath)) {
  const html = readFileSync(trackerPath, 'utf8');
  if (html.includes('<!-- freighter-weekly:paused -->')) {
    if (/freighter-weekly:(?:start|end)|id=["']freighter-weekly["']|\/audio\/freighter-weekly\//i.test(html)) {
      failures.push('paused podcast still appears on the tracker');
    }
    if (existsSync(join(root, 'public', 'audio', 'freighter-weekly'))) {
      failures.push('paused podcast files are still in the public tree');
    }
    done();
    process.exit(0);
  }
}

const episodesPath = join(root, 'data', 'freighter-weekly', 'episodes.json');
if (!existsSync(episodesPath)) fail('episodes.json is missing');
let episodes;
try {
  episodes = JSON.parse(readFileSync(episodesPath, 'utf8'));
} catch (err) {
  fail(`episodes.json does not parse: ${err.message}`);
}
if (!Array.isArray(episodes) || episodes.length === 0) fail('episodes.json is empty');
if (failures.length) done();

const slugs = new Set();
let prevDate = '9999-99-99';
for (const [i, ep] of episodes.entries()) {
  const where = `episodes[${i}] (${ep.slug ?? 'no slug'})`;
  for (const field of ['date', 'title', 'slug', 'durationSeconds', 'description', 'audio', 'transcript']) {
    if (ep[field] === undefined || ep[field] === '') failures.push(`${where} is missing ${field}`);
  }
  if (ep.slug) {
    if (slugs.has(ep.slug)) failures.push(`duplicate slug: ${ep.slug}`);
    slugs.add(ep.slug);
  }
  if (ep.date && ep.date > prevDate) failures.push(`episodes.json is not newest-first at ${ep.slug}`);
  prevDate = ep.date ?? prevDate;
  for (const rel of [ep.audio, ep.transcript]) {
    if (typeof rel === 'string' && rel.startsWith('/audio/freighter-weekly/')) {
      // Site path /audio/... lives in the repo at public/audio/...
      const local = join(root, 'public', rel.slice(1));
      if (!existsSync(local)) {
        failures.push(`${where} references missing file: ${rel}`);
      } else if (rel.endsWith('.mp3')) {
        const size = statSync(local).size;
        if (size >= 25 * 1024 * 1024) failures.push(`${where} MP3 is over 25 MB: ${rel}`);
      }
    }
  }
}
if (!failures.length) ok(`episodes.json: ${episodes.length} episode(s), newest first, all files present`);

if (!existsSync(trackerPath)) {
  failures.push('tracker page is missing');
} else {
  const html = readFileSync(trackerPath, 'utf8');
  const start = '<!-- freighter-weekly:start -->';
  const end = '<!-- freighter-weekly:end -->';
  if (!html.includes(start) || !html.includes(end)) {
    failures.push('tracker page is missing the freighter-weekly markers');
  } else {
    ok('tracker page has the freighter-weekly markers');
    const latest = episodes[0];
    const section = html.slice(html.indexOf(start), html.indexOf(end));
    if (latest.title && !section.includes(escapeHtml(latest.title))) {
      failures.push(`player section does not show the latest episode title: ${latest.title}`);
    } else {
      ok(`player section shows latest episode: ${latest.title}`);
    }
    if (latest.audio && !section.includes(`src="${latest.audio}"`)) {
      failures.push(`player section does not link the latest episode audio: ${latest.audio}`);
    } else {
      ok('player section links the latest episode audio');
    }
  }
}

done();

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fail(message) {
  failures.push(message);
  done();
}

function done() {
  if (failures.length) {
    for (const f of failures) console.error(`FAIL: ${f}`);
    process.exit(1);
  }
  console.log('freighter-weekly check passed');
}
