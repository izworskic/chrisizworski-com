import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  KEY, KEY_LOCATION, MAX_URLS, buildPayload, fetchLiveUrls, parseSitemapEntries, parseSitemapIndex,
  pathCandidatesForFile, readCommitted, selectChangedUrls,
} from '../scripts/indexnow-changed-urls.mjs';

const sitemap = entries => `<?xml version="1.0"?><urlset>${entries.map(([loc, lastmod]) => `<url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('\n')}</urlset>`;
const H = 'https://chrisizworski.com';

test('the key file the workflow names is committed and holds the key', () => {
  assert.equal(readFileSync(`public/${KEY}.txt`, 'utf8').trim(), KEY);
  assert.equal(KEY_LOCATION, `${H}/${KEY}.txt`);
});

test('sitemap parsing reads loc and lastmod, including one-line entries and escapes', () => {
  assert.deepEqual(parseSitemapEntries(`<urlset><url><loc>${H}/a/</loc><lastmod>2026-12-09</lastmod></url>\n<url>\n <loc> ${H}/b/?x=1&amp;y=2 </loc>\n</url></urlset>`), [
    { loc: `${H}/a/`, lastmod: '2026-12-09' },
    { loc: `${H}/b/?x=1&y=2`, lastmod: '' },
  ]);
  assert.deepEqual(parseSitemapIndex(`<sitemapindex><sitemap><loc>${H}/sitemap.xml</loc></sitemap><sitemap><loc>${H}/s2.xml</loc></sitemap></sitemapindex>`), [`${H}/sitemap.xml`, `${H}/s2.xml`]);
});

test('public HTML files map to their page paths; other files map to nothing', () => {
  assert.deepEqual(pathCandidatesForFile('public/index.html'), ['/']);
  assert.deepEqual(pathCandidatesForFile('public/welland-canal/index.html'), ['/welland-canal/', '/welland-canal']);
  assert.deepEqual(pathCandidatesForFile('public/guides/old-page.html'), ['/guides/old-page.html', '/guides/old-page']);
  for (const file of ['public/assets/site.css', 'public/sitemap.xml', 'scripts/x.html', 'docs/page.html']) assert.deepEqual(pathCandidatesForFile(file), []);
});

test('only changed pages that are in a live hub sitemap are submitted', () => {
  const urls = selectChangedUrls({
    changedFiles: ['public/welland-canal/index.html', 'public/noindex-pilot/index.html', 'public/assets/site.css'],
    baseSitemaps: { 'public/sitemap.xml': sitemap([[`${H}/tools/`, '2026-12-01'], [`${H}/soo-locks/`, '2026-12-01']]) },
    headSitemaps: { 'public/sitemap.xml': sitemap([[`${H}/tools/`, '2026-12-09'], [`${H}/soo-locks/`, '2026-12-01'], [`${H}/two-harbors-ore-dock/`, '2026-12-09'], ['https://picturedrocks.chrisizworski.com/', '2026-12-09']]) },
    liveUrls: [`${H}/tools/`, `${H}/soo-locks/`, `${H}/two-harbors-ore-dock/`, `${H}/welland-canal/`, 'https://picturedrocks.chrisizworski.com/', 'http://chrisizworski.com/insecure/'],
  });
  // noindex-pilot is not in a live sitemap; soo-locks did not change; the subdomain is another host.
  assert.deepEqual(urls, [`${H}/tools/`, `${H}/two-harbors-ore-dock/`, `${H}/welland-canal/`]);
});

test('nothing changed means nothing is submitted, and the list is capped', () => {
  const same = sitemap([[`${H}/a/`, '2026-12-01']]);
  assert.deepEqual(selectChangedUrls({ changedFiles: [], baseSitemaps: { s: same }, headSitemaps: { s: same }, liveUrls: [`${H}/a/`] }), []);
  const many = Array.from({ length: MAX_URLS + 5 }, (_, i) => `${H}/p${i}/`);
  const capped = selectChangedUrls({ headSitemaps: { s: sitemap(many.map(loc => [loc, '2026-12-09'])) }, liveUrls: many });
  assert.equal(capped.length, MAX_URLS);
});

test('payload uses the hub host, the committed key and its live location', () => {
  assert.deepEqual(buildPayload([`${H}/a/`]), { host: 'chrisizworski.com', key: KEY, keyLocation: KEY_LOCATION, urlList: [`${H}/a/`] });
});

test('live sitemap read follows the index, stays on the hub host and survives one bad child', async () => {
  const pages = {
    [`${H}/sitemap-index.xml`]: `<sitemapindex><sitemap><loc>${H}/sitemap.xml</loc></sitemap><sitemap><loc>${H}/broken.xml</loc></sitemap><sitemap><loc>https://example.com/evil.xml</loc></sitemap></sitemapindex>`,
    [`${H}/sitemap.xml`]: sitemap([[`${H}/welland-canal/`, '2026-12-09']]),
  };
  const requested = [];
  const fakeFetch = async url => { requested.push(url); return pages[url] ? { ok: true, status: 200, text: async () => pages[url] } : { ok: false, status: 404, text: async () => '' }; };
  const originalError = console.error;
  console.error = () => {};
  try {
    assert.deepEqual(await fetchLiveUrls(fakeFetch), [`${H}/welland-canal/`]);
  } finally { console.error = originalError; }
  assert.ok(!requested.includes('https://example.com/evil.xml'));
});

test('committed changes are read from git between two commits', () => {
  const cwd = mkdtempSync(path.join(tmpdir(), 'indexnow-'));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = message => { git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', message); return git('rev-parse', 'HEAD'); };
  try {
    git('init', '-q');
    mkdirSync(path.join(cwd, 'public/tools'), { recursive: true });
    writeFileSync(path.join(cwd, 'public/tools/index.html'), 'v1');
    writeFileSync(path.join(cwd, 'public/sitemap.xml'), sitemap([[`${H}/tools/`, '2026-12-01']]));
    writeFileSync(path.join(cwd, 'public/image-sitemap.xml'), sitemap([[`${H}/tools/`, '2026-12-01']]));
    const base = commit('base');
    writeFileSync(path.join(cwd, 'public/tools/index.html'), 'v2');
    mkdirSync(path.join(cwd, 'public/fall-color'));
    writeFileSync(path.join(cwd, 'public/fall-color/destinations-sitemap.xml'), sitemap([[`${H}/fall-color/x/`, '2026-12-09']]));
    const head = commit('head');
    const committed = readCommitted({ base, head, cwd });
    assert.deepEqual(committed.changedFiles, ['public/fall-color/destinations-sitemap.xml', 'public/tools/index.html']);
    assert.deepEqual(Object.keys(committed.headSitemaps).sort(), ['public/fall-color/destinations-sitemap.xml', 'public/sitemap.xml']);
    assert.equal(committed.baseSitemaps['public/fall-color/destinations-sitemap.xml'], '');
    assert.deepEqual(selectChangedUrls({ ...committed, liveUrls: [`${H}/tools/`, `${H}/fall-color/x/`] }), [`${H}/fall-color/x/`, `${H}/tools/`]);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('workflow runs only after a successful Vercel production deploy and adds no Vercel resource', () => {
  const workflow = readFileSync('.github/workflows/indexnow-hub.yml', 'utf8');
  const triggers = workflow.split('permissions:')[0];
  assert.match(triggers, /\n\s+deployment_status:/);
  assert.doesNotMatch(triggers, /\n\s+(push|pull_request|pull_request_target|schedule):/);
  assert.match(workflow, /github\.event\.deployment_status\.state == 'success'/);
  assert.match(workflow, /github\.event\.deployment\.environment == 'Production'/);
  assert.match(workflow, /github\.event\.deployment\.creator\.login == 'vercel\[bot\]'/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /contents: read/);
  assert.doesNotMatch(workflow, /contents: write|secrets\./);
  assert.match(workflow, /scripts\/indexnow-changed-urls\.mjs/);
  assert.match(workflow, /--live/);
  assert.match(workflow, new RegExp(KEY));
});
