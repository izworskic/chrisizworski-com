#!/usr/bin/env node
// Explicit, read-only production audit. Never run on build or mutate sitemap state.
import { pathToFileURL } from 'node:url';
const ORIGIN = 'https://chrisizworski.com';
const INDEX = ORIGIN + '/sitemap-index.xml';
const ROBOTS = ORIGIN + '/robots.txt';
const ALERT_ROUTES = ['/', '/about/', '/national-tools/', '/national-tools/planting/',
  '/niagara-border-crossing/', '/lake-superior-circle-tour/', '/michigan-snow-totals/',
  '/national-tools/aurora/', '/national-tools/frost/', '/national-tools/rivers/',
  '/national-tools/fall-color/', '/national-tools/white-christmas/'];
const decode = value => value.replace(/&(?:amp|quot|apos|lt|gt);/g, x =>
  ({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'})[x]);
const locs = xml => [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map(x => decode(x[1]));
const attrs = tag => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
  .map(m => [m[1].toLowerCase(), decode(m[2] ?? m[3] ?? m[4])]));
const noindex = value => /(?:^|[\s,;:])(?:noindex|none)(?:$|[\s,;])/i.test(value || '');
export function inspectPage(url, response, html) {
  const type = response.headers.get('content-type') || '';
  const xrobots = response.headers.get('x-robots-tag') || '';
  const base = { url, status: response.status, location: response.headers.get('location'), contentType: type, xrobots };
  if (response.status >= 300 && response.status < 400) return { ...base, problems: ['REDIRECT'] };
  if (response.status !== 200) return { ...base, problems: ['HTTP_STATUS'] };
  if (!/^text\/html\b/i.test(type)) return { ...base, problems: ['NOT_HTML'] };
  const head = html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>/gi, '').split(/<\/head\s*>/i)[0];
  const tags = [...head.matchAll(/<(?:meta|link)\b[^>]*>/gi)].map(x => attrs(x[0]));
  const canonicals = tags.filter(t => (t.rel || '').toLowerCase().split(/\s+/).includes('canonical')).map(t => t.href || '');
  const robots = tags.filter(t => /^(robots|bingbot|googlebot)$/i.test(t.name || '')).map(t => t.content || '');
  const problems = [];
  if (canonicals.length !== 1 || canonicals[0] !== url) problems.push('CANONICAL_MISMATCH');
  if (noindex(xrobots) || robots.some(noindex)) problems.push('NOINDEX');
  const image = tags.find(t => t.property === 'og:image')?.content || null;
  const imageType = tags.find(t => t.property === 'og:image:type')?.content || null;
  return { ...base, canonicals, robots, image, imageType, problems };
}
function rootUrl(value) {
  try {
    const u = new URL(value);
    return u.origin === ORIGIN && !u.username && !u.password && !u.search && !u.hash && u.href === value;
  } catch { return false; }
}
async function get(fetcher, url) {
  return fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(20000),
    headers: { 'user-agent': 'ProductionSearchDiscoveryAudit/1.0 (+https://chrisizworski.com/)' } });
}
export async function auditProduction(fetcher = fetch) {
  const maps = [], issues = [], excludedExternalMaps = [], pages = new Map(), seen = new Set();
  const queue = [INDEX];
  const addMap = url => {
    if (rootUrl(url)) queue.push(url);
    else excludedExternalMaps.push(url);
  };
  try {
    const response = await get(fetcher, ROBOTS);
    if (response.status !== 200) throw Error('HTTP ' + response.status);
    for (const m of (await response.text()).matchAll(/^Sitemap:\s*(\S+)/gim)) addMap(m[1]);
  } catch (error) { issues.push({ url: ROBOTS, problem: 'ROBOTS_UNVERIFIED', error: String(error) }); }
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    try {
      const response = await get(fetcher, url);
      if (response.status !== 200) throw Error('HTTP ' + response.status);
      const xml = await response.text();
      const index = /<sitemapindex\b/i.test(xml);
      if (!index && !/<urlset\b/i.test(xml)) throw Error('Not a sitemap document');
      const urls = locs(xml);
      maps.push({ url, type: index ? 'index' : 'urlset', entries: urls.length });
      if (!urls.length) issues.push({url, problem:'EMPTY_SITEMAP'});
      if (new Set(urls).size !== urls.length) issues.push({url, problem:'DUPLICATE_SITEMAP_ENTRY'});
      for (const entry of urls) {
        if (index) {
          if (!rootUrl(entry)) issues.push({url, entry, problem:'INVALID_CHILD_SITEMAP'});
          else addMap(entry);
        } else if (!rootUrl(entry)) {
          // Other hosts belong to their own audit, never silently count as root coverage.
          issues.push({url, entry, problem:'NON_ROOT_OR_NONCANONICAL_ENTRY'});
        } else {
          if (!pages.has(entry)) pages.set(entry, []);
          pages.get(entry).push(url);
        }
      }
    } catch (error) { issues.push({url, problem:'SITEMAP_UNVERIFIED', error:String(error)}); }
  }
  const probes = [...new Set([...pages.keys(), ...ALERT_ROUTES.map(path => ORIGIN + path)])];
  const results = [];
  const directoryTools = new Set();
  for (let i = 0; i < probes.length; i += 6) {
    results.push(...await Promise.all(probes.slice(i, i + 6).map(async url => {
      const submittedIn = pages.get(url) || [];
      try {
        const response = await get(fetcher, url);
        const html = response.status === 200 ? await response.text() : '';
        if (url === ORIGIN + '/tools/' || url === ORIGIN + '/national-tools/') {
          // Check the actual cards as well as the files that have made it into
          // the sitemap. The two directories use different markup.
          const cards = url === ORIGIN + '/tools/'
            ? /class="tool-title">\s*(<a\b[^>]*>)/gi
            : /(<a\b[^>]*class="primary-action"[^>]*>)/gi;
          const matches = [...html.matchAll(cards)];
          if (!matches.length) issues.push({url, problem:'NO_DIRECTORY_CARDS'});
          for (const [, tag] of matches) {
            const href = attrs(tag).href;
            if (!href) { issues.push({url, problem:'EMPTY_TOOL_LINK'}); continue; }
            const target = new URL(href, url);
            if (target.origin === ORIGIN) directoryTools.add(target.href);
          }
        }
        return { ...inspectPage(url, response, html), submittedIn };
      } catch (error) { return { url, submittedIn, problems:['FETCH_UNVERIFIED'], error:String(error) }; }
    })));
  }
  // Melvin Price's national entry uses an intentional alias. Confirm its
  // canonical is in the sitemap, without submitting the alias itself.
  for (const url of directoryTools) {
    const owner = url === ORIGIN + '/national-tools/melvin-price-live/' ? ORIGIN + '/melvin-price/' : url;
    if (!pages.has(owner)) issues.push({ url, problem: 'TOOL_MISSING_FROM_SITEMAPS' });
  }
  // A redirect on a known alias outside the submitted inventory is an observation,
  // not a submitted-canonical error. Never certify Google indexing from HTTP alone.
  const submittedProblems = results.filter(x => x.submittedIn.length && x.problems.length);
  return { observedAt: new Date().toISOString(), maps, uniqueRootPages: pages.size,
    excludedExternalMaps: [...new Set(excludedExternalMaps)], issues, results,
    submittedProblems, directoryTools: directoryTools.size, bingIndexing: 'NOT_VERIFIED', googleIndexing: 'NOT_VERIFIED',
    clearance: issues.length || submittedProblems.length ? 'BLOCKED' : 'HTTP_CHECKS_ONLY' };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await auditProduction();
  console.log(JSON.stringify(report, null, 2));
  if (report.clearance === 'BLOCKED') process.exitCode = 1;
}
