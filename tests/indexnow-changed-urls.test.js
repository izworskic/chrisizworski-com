import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  KEY, KEY_LOCATION, MAX_URLS, buildPayload, checkLiveCandidates, fetchLiveUrls, parseSitemapEntries, parseSitemapIndex,
  pathCandidatesForFile, readCommitted, selectChangedUrls, selectRequestedUrls,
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

test('requested pages are sent only when they are in a live hub sitemap', () => {
  const live = [`${H}/welland-canal/`, `${H}/two-harbors-ore-dock/`, 'https://picturedrocks.chrisizworski.com/'];
  assert.deepEqual(selectRequestedUrls([`${H}/welland-canal/`, ` ${H}/two-harbors-ore-dock/ `, '', `${H}/welland-canal/`, `${H}/noindex-pilot/`, 'https://picturedrocks.chrisizworski.com/', 'not a url', `http://chrisizworski.com/welland-canal/`], live), {
    accepted: [`${H}/two-harbors-ore-dock/`, `${H}/welland-canal/`],
    rejected: [`${H}/noindex-pilot/`, 'https://picturedrocks.chrisizworski.com/', 'not a url', 'http://chrisizworski.com/welland-canal/'],
  });
});

test('payload uses the hub host, the committed key and its live location', () => {
  assert.deepEqual(buildPayload([`${H}/a/`]), { host: 'chrisizworski.com', key: KEY, keyLocation: KEY_LOCATION, urlList: [`${H}/a/`] });
});

test('live sitemap read follows the index, stays on the hub host and retries a failing sitemap', async () => {
  const pages = {
    [`${H}/sitemap-index.xml`]: `<sitemapindex><sitemap><loc>${H}/sitemap.xml</loc></sitemap><sitemap><loc>https://example.com/evil.xml</loc></sitemap></sitemapindex>`,
    [`${H}/sitemap.xml`]: sitemap([[`${H}/welland-canal/`, '2026-12-09']]),
  };
  const requested = [];
  let failuresLeft = 2;
  const fakeFetch = async url => {
    requested.push(url);
    if (url.endsWith('/sitemap.xml') && failuresLeft-- > 0) return { ok: false, status: 503, text: async () => '' };
    return pages[url] ? { ok: true, status: 200, text: async () => pages[url] } : { ok: false, status: 404, text: async () => '' };
  };
  assert.deepEqual(await fetchLiveUrls(fakeFetch, { wait: async () => {} }), [`${H}/welland-canal/`]);
  assert.equal(requested.filter(url => url.endsWith('/sitemap.xml')).length, 3);
  assert.ok(!requested.includes('https://example.com/evil.xml'));
});

test('a sitemap that keeps failing fails the read instead of silently dropping its pages', async () => {
  const index = `<sitemapindex><sitemap><loc>${H}/sitemap.xml</loc></sitemap><sitemap><loc>${H}/broken.xml</loc></sitemap></sitemapindex>`;
  const fakeFetch = async url => url.endsWith('sitemap-index.xml')
    ? { ok: true, status: 200, text: async () => index }
    : url.endsWith('/sitemap.xml') ? { ok: true, status: 200, text: async () => sitemap([[`${H}/a/`, '2026-12-09']]) } : { ok: false, status: 503, text: async () => '' };
  await assert.rejects(fetchLiveUrls(fakeFetch, { wait: async () => {} }), /broken\.xml returned 503/);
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
  // Match both observed environment names, with no wildcard for sibling projects.
  const deployGuard = workflow.split('    if: >-')[1].split('    runs-on:')[0];
  assert.deepEqual([...deployGuard.matchAll(/github\.event\.deployment\.environment == '([^']+)'/g)].map(m => m[1]),
    ['Production', 'Production – chrisizworski-com']);
  assert.doesNotMatch(deployGuard, /startsWith|contains/i);
  assert.match(workflow, /PRODUCTION_ENVIRONMENT: \$\{\{ github\.event\.deployment\.environment \}\}/);
  assert.ok(workflow.includes('gh api --method GET "repos/$REPO/deployments" -f environment="$PRODUCTION_ENVIRONMENT"'));
  assert.match(workflow, /github\.event\.deployment\.creator\.login == 'vercel\[bot\]'/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /contents: read/);
  assert.doesNotMatch(workflow, /contents: write|secrets\./);
  assert.match(workflow, /scripts\/indexnow-changed-urls\.mjs/);
  assert.match(workflow, /--live/);
  // A manual run sends listed pages; its input reaches the shell only through an environment variable.
  assert.match(triggers, /\n\s+workflow_dispatch:/);
  assert.match(workflow, /REQUESTED_URLS: \$\{\{ inputs\.urls \}\}/);
  assert.match(workflow, /--urls "\$REQUESTED_URLS"/);
  assert.doesNotMatch(workflow.replace(/REQUESTED_URLS: \$\{\{ inputs\.urls \}\}/, ''), /inputs\.urls/);
  // Preserve queued production and manual runs while serializing submissions.
  assert.match(workflow, /concurrency:\s*\n\s+group: indexnow-hub\s*\n\s+cancel-in-progress: false\s*\n\s*# [^\n]*\n\s+queue: max/);
  // Base is the last commit this workflow fully processed, so a failed run's pages are retried next time.
  assert.match(workflow, /actions\/workflows\/indexnow-hub\.yml\/runs\?event=deployment_status&status=success/);
  assert.match(workflow, new RegExp(KEY));
});
test('a successful HTTP response with empty or broken XML cannot advance the deployment cursor', async () => {
  const index = `<sitemapindex><sitemap><loc>${H}/sitemap.xml</loc></sitemap></sitemapindex>`;
  for (const xml of ['<html>challenge</html>', '<urlset></urlset>', '<urlset><url><loc>' + H + '/</loc></url>']) {
    await assert.rejects(fetchLiveUrls(async url => new Response(url.endsWith('index.xml') ? index : xml), { attempts: 1 }), /Invalid or empty sitemap/);
  }
  await assert.rejects(fetchLiveUrls(async () => new Response('<sitemapindex/>'), { attempts: 1 }), /Invalid or empty sitemap/);
});

test('mirrored national pages resolve to their public sitemap paths', () => {
  assert.deepEqual(pathCandidatesForFile('public/synced-national-tools/space-coast-launch/index.html'),
    ['/national-tools/space-coast-launch/', '/national-tools/space-coast-launch']);
});

test('manual submission rejects alternate origins, credentials, state and fragments even in malformed sitemaps', () => {
  const invalid = [H + ':444/tools/', H + '/tools/?saved=1', H + '/tools/#map', 'https://visitor@chrisizworski.com/tools/'];
  assert.deepEqual(selectRequestedUrls(invalid, [H + '/tools/', ...invalid]), { accepted: [], rejected: invalid });
});

test('last mile check excludes redirects, mismatched canonicals, robots exclusions and missing pages', async () => {
  const urls = ['valid', 'redirect', 'alias', 'blocked', 'bing', 'missing', 'json'].map(p => H + '/' + p + '/');
  const result = await checkLiveCandidates(urls, async (url, options) => {
    assert.equal(options.redirect, 'manual');
    const headers = { 'content-type': url === urls[6] ? 'application/json' : 'text/html' };
    if (url === urls[3]) headers['x-robots-tag'] = 'noindex';
    const robots = url === urls[4] ? '<meta content="noindex, follow" name="bingbot">' : '';
    const canonical = url === urls[2] ? urls[0] : url;
    const status = url === urls[1] ? 308 : url === urls[5] ? 404 : 200;
    return new Response(`<head>${robots}<link rel="canonical" href="${canonical}"></head>`, { status, headers });
  });
  assert.deepEqual(result.accepted, [urls[0]]);
  assert.deepEqual(result.excluded.map(x => x.problems[0]),
    ['REDIRECT', 'CANONICAL_MISMATCH', 'NOINDEX', 'NOINDEX', 'HTTP_STATUS', 'NOT_HTML']);
  for (const status of [403, 429, 503]) {
    await assert.rejects(checkLiveCandidates([urls[0]], async () => new Response('', { status })), /Could not verify/);
  }
  await assert.rejects(checkLiveCandidates(['https://example.org/'], () => assert.fail('outside host')), /Invalid hub URL/);
});
test('each indexable hub tool in the registry has a page sitemap declared by the public index', () => {
  const read = path => readFileSync(path, 'utf8');
  const maps = parseSitemapIndex(read('public/sitemap-index.xml'))
    .filter(url => url.startsWith(H + '/') && !url.includes('image-sitemap'));
  const pages = new Set(maps.flatMap(url => {
    const file = 'public' + new URL(url).pathname;
    // The fall and dark sky child sitemaps are hosted by their owning projects.
    if (['public/fall-color/destinations-sitemap.xml', 'public/national-tools/dark-sky/sitemap.xml'].includes(file)) return [];
    return parseSitemapEntries(read(file)).map(e => e.loc);
  }));
  const { tools } = JSON.parse(read('benchmarks/tool-network-registry.json'));
  const hub = tools.filter(tool => tool.canonical.startsWith(H + '/'));
  assert.ok(hub.length > 0);
  for (const tool of hub) {
    assert.equal(pages.has(tool.canonical), tool.searchTreatment.status !== 'noindex-pilot', tool.canonical);
  }
});
