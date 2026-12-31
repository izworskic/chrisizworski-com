// Name the maker in the published title of every tool and field guide.
//
// Owner decision, December 30, 2026: each page listed in the Tools feed carries
// "| Chris Izworski" in its <title>, as every tool page did in June 2026.
// Generators and hand-written pages keep writing the query-first title to fit
// 60 characters. Where that title has no room for the byline, this step adds
// it to the built page, so the published title can run past 60.
//
// Runs after every generator. It changes the text inside <title> and nothing
// else: no social titles, no headings, no body copy, no requests. Tools hosted
// by their own apps get the same title from lib/public-tool-page.js or from
// their own repository.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import {readHead} from './complete-page-previews.mjs';
import {creator, creditTitle} from '../lib/creator-title.mjs';

export {creator, creditTitle};
const origin = 'https://chrisizworski.com';
const same = (a, b) => typeof a === 'string' && a.replace(/\/$/, '') === b.replace(/\/$/, '');
const bare = route => route.length > 1 ? route.replace(/\/$/, '') : route;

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

// rows: the Tools feed catalog. rewrites: vercel.json rewrites.
// Pages published by another app have no file here and are counted, not changed.
export function publishTitles({publicDir, rows, rewrites = [], check = false}) {
  const local = localRoutes(rewrites);
  const fileFor = pathname => {
    const direct = pathname.endsWith('.html') ? path.join(publicDir, pathname) : path.join(publicDir, pathname, 'index.html');
    if (fs.existsSync(direct)) return direct;
    const moved = local.get(bare(pathname));
    if (!moved) return null;
    const file = moved.endsWith('.html') ? path.join(publicDir, moved) : path.join(publicDir, moved, 'index.html');
    return fs.existsSync(file) ? file : null;
  };
  const changed = [];
  const elsewhere = [];
  for (const row of rows) {
    const url = new URL(row.url);
    if (url.origin !== origin) continue;
    const pathname = decodeURIComponent(url.pathname);
    const file = fileFor(pathname);
    if (!file) { elsewhere.push(pathname); continue; }
    const html = fs.readFileSync(file, 'utf8');
    // Leave redirect stubs and alternates of another address alone.
    if (!same(readHead(html)?.canonical, origin + pathname)) continue;
    const next = creditTitle(html);
    if (next === html) continue;
    changed.push(pathname);
    if (!check) fs.writeFileSync(file, next);
  }
  if (check && changed.length) throw Error('Built tool pages do not name ' + creator + ' in the title: ' +
    changed.slice(0, 12).join(', ') + (changed.length > 12 ? ' and ' + (changed.length - 12) + ' more' : ''));
  return {changed, elsewhere};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(import.meta.dirname, '..');
  const check = process.argv.includes('--check');
  const {catalog} = await import('./reader-feeds.mjs');
  const rewrites = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).rewrites || [];
  const {changed, elsewhere} = publishTitles({publicDir: path.join(root, 'public'), rows: catalog(), rewrites, check});
  console.log(check ? 'Every tool page built here names ' + creator + ' in its title.' :
    creator + ' added to the title of ' + changed.length + ' tool pages. ' + elsewhere.length + ' tools are published by other apps.');
}
