// Build links only for tools actually listed in each directory. The title
// link owns membership. A related link inside a card does not.
import { inspectVisibleHtml } from '../lib/creator-attribution.mjs';

const origin = 'https://chrisizworski.com';

export function categoryLinks(tools, garden) {
  const result = new Map();
  function collect(html, path, groups, cards) {
    for (const [, id, section] of html.matchAll(groups)) {
      const heading = section.match(/<h2 [^>]*id="([^"]+)"[^>]*>([^<]+)<\/h2>/);
      if (!heading || heading[1] !== id) throw Error('Missing category heading for ' + path + '#' + id);
      const label = inspectVisibleHtml(heading[2]).text;
      for (const [, href] of section.matchAll(cards)) {
        const target = new URL(href, origin + path);
        if (target.origin !== origin || target.hash || target.search || target.pathname === path) continue;
        // A tool can also appear in the more specific gardening directory.
        const previous = result.get(target.href);
        if (previous?.href.startsWith(path)) throw Error('Ambiguous tool category for ' + target.href);
        result.set(target.href, {href: path + '#' + id, label});
      }
    }
  }
  collect(tools, '/tools/', /<section class="tool-group"[^>]*aria-labelledby="([\w-]+)">([\s\S]*?)<\/section>/g,
    /<div class="tool-title"><a href="([^"]+)"/g);
  collect(garden, '/michigan-gardening/', /<section class="category" aria-labelledby="([\w-]+)">([\s\S]*?)<\/section>/g,
    /<h3><a href="([^"]+)"/g);
  return result;
}

export function linkCategory(html, category) {
  if (!category) return html;
  const { href, label } = category;
  const { anchors, closingTags } = inspectVisibleHtml(html);
  if (anchors.some(a => a.href === href || a.href === origin + href)) return html;
  // Keep navigation separate from photo credits and outside tool controls.
  const body = closingTags.find(c => c.tag === 'body');
  if (!body) throw Error('Cannot place category link to ' + href);
  const title = label.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const footers = closingTags.filter(c => c.tag === 'footer');
  const preview = html.match(/<figure data-tool-picture\b[\s\S]*?<\/figure>/);
  const at = preview ? preview.index + preview[0].length :
    (footers.length === 1 ? footers[0].index : body.index);
  const link = '<p data-tool-category-link style="margin:1rem auto;padding:0 1rem;text-align:center;font:1rem/1.5 system-ui">' +
    '<a href="' + href + '" style="color:inherit;text-decoration:underline">Browse ' + title + '</a></p>\n';
  return html.slice(0,at) + link + html.slice(at);
}
