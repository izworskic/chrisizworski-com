// Finish link previews on pages that already publish under a reviewed tool.
// Runs after every generator and after publish-tool-images.mjs. It only reads
// and writes the document head. No requests, no new images, no body changes.
//
// 1. A page that names an og:image but no twitter:image gets the same picture
//    for the second tag, with the alt text it already wrote.
// 2. A page with no picture, published under a parent listed in
//    config/page-previews.json, uses the parent's reviewed picture and alt text.
// 3. The routes listed under largeImagePreview opt in to max-image-preview:large.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const origin = 'https://chrisizworski.com';
const token = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<(?:link|meta)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const attr = (tag, name) => {
  const m = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(tag);
  return m ? (m[1] ?? m[2]) : undefined;
};
// Attribute values are copied exactly as written, so escaping is never applied twice.
const quote = value => value.includes('"') ? "'" + value + "'" : '"' + value + '"';

export function readHead(html) {
  const end = html.search(/<\/head\s*>/i);
  if (end < 0) return null;
  const metas = new Map();
  let canonical;
  for (const m of html.slice(0, end).matchAll(token)) {
    const tag = m[0];
    if (/^<link\b/i.test(tag)) {
      if ((attr(tag, 'rel') || '').toLowerCase() === 'canonical' && canonical === undefined) canonical = attr(tag, 'href');
      continue;
    }
    if (!/^<meta\b/i.test(tag)) continue;
    const key = (attr(tag, 'property') || attr(tag, 'name') || '').toLowerCase();
    const content = attr(tag, 'content');
    if (key && content !== undefined && !metas.has(key)) metas.set(key, {tag, content, index: m.index});
  }
  return {end, metas, canonical};
}

const indexable = head => !/\b(?:noindex|none)\b/i.test(head.metas.get('robots')?.content || '');

export function previewOf(html) {
  const head = readHead(html);
  if (!head || !indexable(head)) return null;
  const get = key => head.metas.get(key)?.content;
  const image = get('og:image');
  if (!image) return null;
  return {image, width: get('og:image:width'), height: get('og:image:height'), type: get('og:image:type'), alt: get('og:image:alt')};
}

// parent: the preview of a reviewed parent page, or null. large: opt in to large image previews.
export function completePreview(html, {parent = null, large = false} = {}) {
  const head = readHead(html);
  if (!head || !indexable(head)) return html;
  const has = key => head.metas.has(key);
  const get = key => head.metas.get(key)?.content;
  const add = [];
  const edits = [];
  const meta = (kind, key, value) => add.push('<meta ' + kind + '="' + key + '" content=' + quote(value) + '>');
  const largeCard = () => {
    const card = head.metas.get('twitter:card');
    if (!card) meta('name', 'twitter:card', 'summary_large_image');
    else if (card.content.trim().toLowerCase() === 'summary')
      edits.push([card, card.tag.replace(/(\scontent\s*=\s*)(?:"[^"]*"|'[^']*')/i, '$1"summary_large_image"')]);
  };
  if (!has('og:image') && !has('twitter:image') && parent?.image) {
    meta('property', 'og:image', parent.image);
    if (parent.type) meta('property', 'og:image:type', parent.type);
    if (parent.width && parent.height) {
      meta('property', 'og:image:width', parent.width);
      meta('property', 'og:image:height', parent.height);
    }
    if (parent.alt && !has('og:image:alt')) meta('property', 'og:image:alt', parent.alt);
    meta('name', 'twitter:image', parent.image);
    if (parent.alt && !has('twitter:image:alt')) meta('name', 'twitter:image:alt', parent.alt);
    largeCard();
  } else if (has('og:image') && !has('twitter:image')) {
    meta('name', 'twitter:image', get('og:image'));
    if (has('og:image:alt') && !has('twitter:image:alt')) meta('name', 'twitter:image:alt', get('og:image:alt'));
    if (!has('twitter:card')) meta('name', 'twitter:card', 'summary_large_image');
  }
  if (large) {
    const robots = head.metas.get('robots');
    if (!robots) meta('name', 'robots', 'max-image-preview:large');
    else if (!/max-image-preview\s*:/i.test(robots.content)) {
      const next = robots.content.trim().replace(/,\s*$/, '') + ',max-image-preview:large';
      edits.push([robots, robots.tag.replace(/(\scontent\s*=\s*)(?:"[^"]*"|'[^']*')/i, '$1' + quote(next))]);
    }
  }
  if (!add.length && !edits.length) return html;
  let out = html.slice(0, head.end);
  // Apply from the end of the head so earlier offsets stay valid.
  for (const [found, replacement] of edits.sort((a, b) => b[0].index - a[0].index))
    out = out.slice(0, found.index) + replacement + out.slice(found.index + found.tag.length);
  return out + (add.length ? add.join('\n') + '\n' : '') + html.slice(head.end);
}

// '/a/b/' for a/b/index.html and '/a/b.html' for a/b.html, relative to the public folder.
export const routeOf = file => {
  const p = '/' + file.split(path.sep).join('/');
  return p.endsWith('/index.html') ? p.slice(0, -'index.html'.length) : p;
};

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else if (entry.name.endsWith('.html')) out.push(path.relative(base, full));
  }
  return out;
}

export function publishPreviews({publicDir, config, check = false}) {
  const parents = new Map();
  for (const route of config.inheritFrom) {
    if (!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\/$/.test(route)) throw Error('Check parent route ' + route);
    const file = path.join(publicDir, route, 'index.html');
    const html = fs.readFileSync(file, 'utf8');
    const preview = previewOf(html);
    if (readHead(html)?.canonical !== origin + route || !preview?.alt?.trim())
      throw Error('Parent preview needs its own canonical, picture and alt text: ' + route);
    parents.set(route, preview);
  }
  const large = new Set(config.largeImagePreview);
  const seenLarge = new Set();
  const changed = [];
  for (const file of walk(publicDir).sort()) {
    const route = routeOf(file);
    const full = path.join(publicDir, file);
    const html = fs.readFileSync(full, 'utf8');
    const head = readHead(html);
    // Leave drafts, redirect stubs and alternates of another address alone.
    if (!head || head.canonical !== origin + route) continue;
    const parentRoute = [...parents.keys()].filter(p => route.startsWith(p) && route !== p)
      .sort((a, b) => b.length - a.length)[0];
    if (large.has(route)) seenLarge.add(route);
    const next = completePreview(html, {parent: parents.get(parentRoute) || null, large: large.has(route)});
    if (next === html) continue;
    changed.push(route);
    if (!check) fs.writeFileSync(full, next);
  }
  const missing = [...large].filter(route => !seenLarge.has(route));
  if (missing.length) throw Error('Listed for a large image preview but not published at its own address: ' + missing.join(', '));
  if (check && changed.length) throw Error('Previews are incomplete in the built pages: ' + changed.slice(0, 12).join(', ') +
    (changed.length > 12 ? ' and ' + (changed.length - 12) + ' more' : ''));
  return changed;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(import.meta.dirname, '..');
  const check = process.argv.includes('--check');
  const config = JSON.parse(fs.readFileSync(path.join(root, 'config/page-previews.json'), 'utf8'));
  const changed = publishPreviews({publicDir: path.join(root, 'public'), config, check});
  console.log(check ? 'Page previews are complete in the built pages.' :
    'Page previews completed on ' + changed.length + ' pages.');
}
