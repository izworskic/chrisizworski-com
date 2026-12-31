// Name the maker in the published title of every tool and field guide.
//
// Owner decision, December 30, 2026: each page listed in the Tools feed carries
// "| Chris Izworski" in its <title>, as every tool page did in June 2026.
// Generators and hand-written pages keep writing the query-first title to fit
// 60 characters. Where that title has no room for the byline, this step adds
// it to the built page, so the published title can run past 60.
//
// Runs after every generator. It changes the text inside <title> and nothing
// else: no social titles, no headings, no body copy, no requests.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import {readHead} from './complete-page-previews.mjs';

const origin = 'https://chrisizworski.com';
export const creator = 'Chris Izworski';
const suffix = ' | ' + creator;
// Comments, scripts and styles are skipped so a title written inside one is never read as the page title.
const token = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi;

const indexable = head => !/\b(?:noindex|none)\b/i.test(head.metas.get('robots')?.content || '');

// The page title as written, with its position, or null when the head has none.
export function titleOf(html) {
  const head = readHead(html);
  if (!head) return null;
  for (const m of html.slice(0, head.end).matchAll(token)) {
    if (!/^<title\b/i.test(m[0])) continue;
    const open = m[0].indexOf('>') + 1;
    return {text: m[1], start: m.index + open, end: m.index + open + m[1].length, head};
  }
  return null;
}

// Returns the page with the creator's name at the end of its title, or the page unchanged.
export function creditTitle(html) {
  const title = titleOf(html);
  if (!title || !indexable(title.head)) return html;
  const written = title.text.replace(/\s+$/, '');
  if (!written.trim() || /izworski/i.test(written)) return html;
  return html.slice(0, title.start) + written + suffix + html.slice(title.end);
}

const fileFor = (publicDir, pathname) => pathname.endsWith('.html')
  ? path.join(publicDir, pathname)
  : path.join(publicDir, pathname, 'index.html');
const same = (a, b) => typeof a === 'string' && a.replace(/\/$/, '') === b.replace(/\/$/, '');

// rows: the Tools feed catalog. Pages published by another app have no file here and are counted, not changed.
export function publishTitles({publicDir, rows, check = false}) {
  const changed = [];
  const elsewhere = [];
  for (const row of rows) {
    const url = new URL(row.url);
    if (url.origin !== origin) continue;
    const pathname = decodeURIComponent(url.pathname);
    const file = fileFor(publicDir, pathname);
    if (!fs.existsSync(file)) { elsewhere.push(pathname); continue; }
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
  const {changed, elsewhere} = publishTitles({publicDir: path.join(root, 'public'), rows: catalog(), check});
  console.log(check ? 'Every tool page built here names ' + creator + ' in its title.' :
    creator + ' added to the title of ' + changed.length + ' tool pages. ' + elsewhere.length + ' tools are published by other apps.');
}
