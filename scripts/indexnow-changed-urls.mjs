#!/usr/bin/env node
// Lists the chrisizworski.com pages that changed between two production commits,
// for an IndexNow submission after each production deploy.
//
// A URL is submitted only when it is in a live sitemap on chrisizworski.com (so
// each candidate also passes a direct HTML and canonical check) and either:
//   - its committed HTML file under public/ changed between the two commits, or
//   - its <lastmod> in a committed sitemap changed, or it was newly added there.
//
// Usage:
//   node scripts/indexnow-changed-urls.mjs --base <sha> --head <sha> [--live] [--out file]
//   node scripts/indexnow-changed-urls.mjs --urls "<url> <url>" --live [--out file]
// The --urls form sends pages on request (manual workflow run); each must be in a
// live hub sitemap, and any that are not are listed and left out.
// Without --live the committed sitemaps at --head stand in for the live ones
// (used by tests and local dry runs). Prints the IndexNow payload as JSON.

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inspectPage } from './production-search-discovery-clearance.mjs';

export const HOST = 'chrisizworski.com';
export const KEY = 'b7f82e4d6c3a49a1bd6f7e2085c94e13';
export const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
export const MAX_URLS = 10000; // IndexNow limit per request

const decode = value => value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");

export function parseSitemapEntries(xml = '') {
  const entries = [];
  for (const [, block] of String(xml).matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/g)) {
    const loc = block.match(/<loc>\s*([^<]+?)\s*<\/loc>/);
    if (!loc) continue;
    const lastmod = block.match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/);
    entries.push({ loc: decode(loc[1]), lastmod: lastmod ? lastmod[1] : '' });
  }
  return entries;
}

export function parseSitemapIndex(xml = '') {
  return [...String(xml).matchAll(/<sitemap\b[^>]*>[\s\S]*?<loc>\s*([^<]+?)\s*<\/loc>[\s\S]*?<\/sitemap>/g)].map(match => decode(match[1]));
}

export function isHubUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.origin === `https://${HOST}` && parsed.href === url &&
      !parsed.username && !parsed.password && !parsed.search && !parsed.hash &&
      !url.includes('?') && !url.includes('#');
  } catch {
    return false;
  }
}

// public/foo/index.html -> /foo/ (and /foo); public/foo/bar.html -> /foo/bar.html (and /foo/bar)
export function pathCandidatesForFile(file) {
  if (!file.startsWith('public/') || !file.endsWith('.html')) return [];
  // These deployment copies have a different public path. Still require live
  // sitemap membership and the page's own canonical before notifying IndexNow.
  const rel = file.slice('public'.length).replace(/^\/synced-national-tools\//, '/national-tools/');
  if (rel === '/index.html') return ['/'];
  if (rel.endsWith('/index.html')) {
    const dir = rel.slice(0, -'index.html'.length);
    return [dir, dir.slice(0, -1)];
  }
  return [rel, rel.slice(0, -'.html'.length)];
}

const pathKey = url => {
  const parsed = new URL(url);
  return parsed.pathname + parsed.search;
};

export function selectChangedUrls({ changedFiles = [], baseSitemaps = {}, headSitemaps = {}, liveUrls = [] }) {
  const live = new Map();
  for (const url of liveUrls) if (isHubUrl(url)) live.set(pathKey(url), url);

  const changedPaths = new Set();
  for (const file of changedFiles) for (const candidate of pathCandidatesForFile(file)) changedPaths.add(candidate);

  for (const [name, xml] of Object.entries(headSitemaps)) {
    const before = new Map(parseSitemapEntries(baseSitemaps[name] || '').map(entry => [entry.loc, entry.lastmod]));
    for (const entry of parseSitemapEntries(xml)) {
      if (!isHubUrl(entry.loc)) continue;
      if (!before.has(entry.loc) || before.get(entry.loc) !== entry.lastmod) changedPaths.add(pathKey(entry.loc));
    }
  }

  const urls = new Set();
  for (const path of changedPaths) if (live.has(path)) urls.add(live.get(path));
  return [...urls].sort().slice(0, MAX_URLS);
}

export function selectRequestedUrls(requested = [], liveUrls = []) {
  const live = new Map();
  for (const url of liveUrls) if (isHubUrl(url)) live.set(pathKey(url), url);
  const accepted = new Set();
  const rejected = [];
  for (const raw of requested) {
    const url = String(raw).trim();
    if (!url) continue;
    let key = null;
    try { if (isHubUrl(url)) key = pathKey(url); } catch { key = null; }
    if (key && live.has(key)) accepted.add(live.get(key));
    else rejected.push(url);
  }
  return { accepted: [...accepted].sort().slice(0, MAX_URLS), rejected };
}

export function buildPayload(urlList) {
  return { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList };
}

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });

export function committedSitemapFiles(ref, cwd) {
  return git(['ls-tree', '-r', '--name-only', ref, '--', 'public'], cwd)
    .split('\n')
    .filter(file => /(^|\/)[^/]*sitemap[^/]*\.xml$/.test(file) && !/image-sitemap/.test(file) && !/sitemap-index\.xml$/.test(file));
}

function showFile(ref, file, cwd) {
  try { return git(['show', `${ref}:${file}`], cwd); } catch { return ''; }
}

export function readCommitted({ base, head, cwd = process.cwd() }) {
  const changedFiles = git(['diff', '--name-only', base, head, '--', 'public'], cwd).split('\n').filter(Boolean);
  const headSitemaps = {};
  const baseSitemaps = {};
  for (const file of committedSitemapFiles(head, cwd)) {
    headSitemaps[file] = showFile(head, file, cwd);
    baseSitemaps[file] = showFile(base, file, cwd);
  }
  return { changedFiles, headSitemaps, baseSitemaps };
}

// Reads every hub sitemap listed in the live sitemap index. Each request is retried;
// a sitemap that still fails makes the whole read fail, so the run fails visibly and
// the next run starts again from the last commit that was fully processed.
export async function fetchLiveUrls(fetchImpl = fetch, { attempts = 3, wait = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const get = async url => {
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        const response = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(15000),
          headers: { 'user-agent': 'chrisizworski-indexnow/1.0' } });
        if (response.ok) {
          const xml = await response.text();
          const index = url === `https://${HOST}/sitemap-index.xml`;
          const valid = index
            ? /<sitemapindex\b[\s\S]*<\/sitemapindex>/.test(xml) && parseSitemapIndex(xml).some(isHubUrl)
            : /<urlset\b[\s\S]*<\/urlset>/.test(xml) && parseSitemapEntries(xml).some(e => isHubUrl(e.loc));
          if (!valid) throw new Error(`Invalid or empty sitemap: ${url}`);
          return xml;
        }
        lastError = new Error(`${url} returned ${response.status}`);
      } catch (error) {
        lastError = error;
      }
      if (attempt < attempts) await wait(attempt * 5000);
    }
    throw lastError;
  };
  const children = parseSitemapIndex(await get(`https://${HOST}/sitemap-index.xml`)).filter(isHubUrl);
  const urls = [];
  for (const child of children) for (const entry of parseSitemapEntries(await get(child))) urls.push(entry.loc);
  return urls;
}

// A sitemap is a discovery hint, not evidence that the live route is indexable.
// Use the production inspector, never follow redirects, and fail transient errors
// before POST so the next deployment retries from the same successful base.
export async function checkLiveCandidates(urls, fetchImpl = fetch) {
  const accepted = [], excluded = [];
  for (let i = 0; i < urls.length; i += 4) {
    const batch = await Promise.all(urls.slice(i, i + 4).map(async url => {
      if (!isHubUrl(url)) throw new Error(`Invalid hub URL: ${url}`);
      const response = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(20000),
        headers: { 'user-agent': 'chrisizworski-indexnow/1.0' } });
      if (response.status === 429 || response.status >= 500 || [401, 403, 408].includes(response.status)) {
        throw new Error(`Could not verify ${url}: HTTP ${response.status}`);
      }
      return inspectPage(url, response, response.status === 200 ? await response.text() : '');
    }));
    for (const { url, problems, status } of batch) {
      if (problems.length) excluded.push({ url, problems, status });
      else accepted.push(url);
    }
  }
  return { accepted, excluded };
}

async function main(argv) {
  const arg = name => { const index = argv.indexOf(name); return index >= 0 ? argv[index + 1] : undefined; };
  const out = arg('--out');
  const requested = arg('--urls');
  let urlList;
  if (requested !== undefined) {
    if (!argv.includes('--live')) throw new Error('--urls needs --live');
    const { accepted, rejected } = selectRequestedUrls(requested.split(/[\s,]+/), await fetchLiveUrls());
    for (const url of rejected) console.error(`Left out (not a page in a live chrisizworski.com sitemap): ${url}`);
    urlList = accepted;
    console.error(`IndexNow: ${urlList.length} requested URL(s) accepted.`);
  } else {
    const base = arg('--base');
    const head = arg('--head');
    if (!base || !head) throw new Error('--base and --head are required');
    const committed = readCommitted({ base, head });
    const liveUrls = argv.includes('--live')
      ? await fetchLiveUrls()
      : Object.values(committed.headSitemaps).flatMap(xml => parseSitemapEntries(xml).map(entry => entry.loc));
    urlList = selectChangedUrls({ ...committed, liveUrls });
    console.error(`IndexNow: ${urlList.length} changed URL(s) between ${base.slice(0, 7)} and ${head.slice(0, 7)}.`);
  }
  if (argv.includes('--live')) {
    const { accepted, excluded } = await checkLiveCandidates(urlList);
    for (const row of excluded) console.error(`::warning::Excluded ${row.url} (HTTP ${row.status}, ${row.problems.join(', ')})`);
    if (urlList.length && !accepted.length) throw new Error('No candidate passed live page checks');
    urlList = accepted;
  }
  const json = JSON.stringify(buildPayload(urlList));
  if (out) writeFileSync(out, json);
  else process.stdout.write(`${json}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exit(1); });
}
