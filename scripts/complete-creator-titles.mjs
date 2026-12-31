// Name the maker in the published title of every page built here.
//
// Owner decisions, December 30, 2026: every tool and field guide, and then
// every page under them, carries "| Chris Izworski" in its <title>, as every
// tool page did in June 2026. Generators and hand-written pages keep writing
// the query-first title to fit 60 characters. Where that title has no room for
// the byline, this step adds it to the built page, so the published title can
// run past 60.
//
// Runs after every generator. The tool catalog also scopes creator metadata
// to tools and their child guides. Other pages get search text only.
import {creditMetadata, completeSearchTags} from '../lib/creator-metadata.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import {readHead, routeOf} from './complete-page-previews.mjs';
import {creator, creditTitle} from '../lib/creator-title.mjs';

export {creator, creditTitle};
// These public reference, share and embed pages are deliberately noindex.
// Keep those rules in place. Unpublished drafts and redirects are excluded.
const utility = new Map([
  ['embed/keweenaw/index.html', 'Explore the Keweenaw snowmobile trail map by Chris Izworski for Michigan’s Copper Country.'],
  ['michigan-paddling-map/trips/index.html', 'Review your saved Michigan paddling trips in the map and planning tool by Chris Izworski.'],
  ['flight-tracker/share/index.html', 'View a shared flight pickup update from the flight tracking tool by Chris Izworski.'],
  ...['rockhounding-lab', 'rockhounding-conditions', 'ais-map', 'great-lakes-winter-field-desk',
    'porcupine-mountains', 'john-day-lock', 'winter-hike-snowshoe-lab', 'for-publishers',
    'labs/pictured-rocks-planner', 'national-tools/niagara-rainbow/best-time-today'].map(dir => [dir + '/index.html', '']),
]);
const origin = 'https://chrisizworski.com';
const same = (a, b) => typeof a === 'string' && a.replace(/\/$/, '') === b.replace(/\/$/, '');
const bare = route => route.length > 1 ? route.replace(/\/$/, '') : route;
const fileOf = route => (route.endsWith('.html') ? route : route.replace(/\/?$/, '/index.html')).replace(/^\//, '');

// A public route can be served from another folder of this site through an exact rewrite.
function localRoutes(rewrites) {
  const map = new Map();
  for (const {source, destination} of rewrites) {
    if (typeof source !== 'string' || typeof destination !== 'string') continue;
    if (/[:*(]/.test(source) || !destination.startsWith('/') || destination.startsWith('/api/') || destination.includes('?')) continue;
    if (!map.has(bare(source))) map.set(bare(source), destination);
  }
  return map;
}

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else if (entry.name.endsWith('.html')) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

// rows: the Tools feed catalog, excluding off-site hosts when selecting sections.
// rewrites: vercel.json rewrites.
export function publishTitles({publicDir, rows = [], rewrites = [], check = false}) {
  const sections = new Set(['tools','guides','lake-huron-water-temperature','michigan-trout-streams']);
  for (const row of rows) {
    const url = new URL(row.url);
    if (url.origin === origin && url.pathname !== '/') sections.add(url.pathname.split('/')[1]);
  }
  const metadata = [];
  const local = localRoutes(rewrites);
  const served = new Map();
  for (const [route, destination] of local) if (!served.has(fileOf(destination))) served.set(fileOf(destination), route);
  const changed = [];
  for (const file of walk(publicDir).sort()) {
    const full = path.join(publicDir, file);
    const html = fs.readFileSync(full, 'utf8');
    const canonical = readHead(html)?.canonical;
    const own = routeOf(file.split('/').join(path.sep));
    const moved = served.get(file);
    // Leave redirect stubs and alternates of another address alone.
    const route = same(canonical, origin + own) ? own : moved && same(canonical, origin + moved) ? moved : null;
    const reference = file.startsWith('upper-peninsula-waterfalls/');
    const publicUtility = reference || utility.has(file);
    if (!route && !publicUtility) continue;
    const excluded = /\b(?:noindex|none)\b/i.test(readHead(html)?.metas.get('robots')?.content || '');
    if (excluded && !publicUtility) continue;
    const titled = creditTitle(html);
    const tool = route && sections.has(route.split('/')[1]);
    const credited = tool ? creditMetadata(titled) : titled;
    const search = completeSearchTags(credited, utility.get(file));
    // A missing description can now supply the social fields on the first build.
    const next = tool && search !== credited ? creditMetadata(search) : search;
    if (next === html) continue;
    if (titled !== html) changed.push(new URL(canonical).pathname);
    if (next !== titled) metadata.push(own);
    if (!check) fs.writeFileSync(full, next);
  }
  const elsewhere = [];
  for (const row of rows) {
    const url = new URL(row.url);
    if (url.origin !== origin) continue;
    const pathname = decodeURIComponent(url.pathname);
    const moved = local.get(bare(pathname));
    if (!fs.existsSync(path.join(publicDir, fileOf(pathname))) && !(moved && fs.existsSync(path.join(publicDir, fileOf(moved)))))
      elsewhere.push(pathname);
  }
  if (check && changed.length) throw Error('Built pages do not name ' + creator + ' in the title: ' +
    changed.slice(0, 12).join(', ') + (changed.length > 12 ? ' and ' + (changed.length - 12) + ' more' : ''));
  if (check && metadata.length) throw Error('Incomplete page metadata on ' + metadata.slice(0,12).join(', '));
  return {changed, metadata, elsewhere};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(import.meta.dirname, '..');
  const check = process.argv.includes('--check');
  const {catalog} = await import('./reader-feeds.mjs');
  const rewrites = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).rewrites || [];
  const {changed, metadata, elsewhere} = publishTitles({publicDir: path.join(root, 'public'), rows: catalog(), rewrites, check});
  console.log(check ? 'Every page built here names ' + creator + ' in its title.' :
    creator + ' added to the title of ' + changed.length + ' pages. Creator metadata completed on ' + metadata.length + ' pages. ' + elsewhere.length + ' tools are published by other apps.');
}
