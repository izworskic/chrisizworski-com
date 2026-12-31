// The site build and the public tool shell use the same final, server-side metadata.
// The caller selects first-party tool URLs. Never assign authorship to a source,
// a picture or a linked publication. Never slice a description through a qualifier.
import {creator} from './creator-title.mjs';
import xPreview from './x-preview.js';

const personId = 'https://chrisizworski.com/#person';
const profile = 'https://chrisizworski.com/chris-izworski/';
const named = value => /\bChris(?:\s|&nbsp;|&#160;)+Izworski\b/i.test(value);
const titled = value => named(value) ? value : value.trimEnd() + ' | ' + creator;
const credited = value => named(value) ? value :
  value.trimEnd() + (/[.!?…]$/.test(value.trimEnd()) ? ' By ' : ' — ') + creator + '.';
const decode = value => value.replace(/&quot;/gi,'"').replace(/&#(?:39|x27);/gi,"'")
  .replace(/&nbsp;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&amp;/gi,'&');
const json = value => JSON.stringify(value).replaceAll('<','\\u003c');
const tokens = /<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>|<title\b[^>]*>([\s\S]*?)<\/title\s*>|<(meta|link)\b(?:[^>"']|"[^"]*"|'[^']*')*>|<\/head\s*>/gi;
const attrs = tag => Object.fromEntries([...tag.matchAll(/\s([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
  .map(([,key,d,s,u]) => [key.toLowerCase(),d ?? s ?? u]));
const ld = /<!--[\s\S]*?-->|<(?:style|template|noscript)\b[^>]*>[\s\S]*?<\/(?:style|template|noscript)\s*>|<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;

// Reuse each page's own graph. Top-level page/app nodes alone may receive
// author information. Never rewrite nested images, quoted works or datasets.
function creditGraph(html, canonical, description, nextDescription) {
  let defined = false, linked = false, pageSeen = false;
  const updated = html.replace(ld, (tag, source) => {
    if (!source) return tag;
    let data;
    try { data = JSON.parse(source); } catch { return tag; }
    let changed = false;
    const nodes = [].concat(data).flatMap(item => item?.['@graph'] || item);
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      for (const who of [node, node.author, node.creator, node.publisher].flat()) {
        if (who?.['@id'] === personId && who.name === creator && who['@type'] === 'Person') defined = true;
      }
      const types = [].concat(node['@type']);
      if (!types.some(type => ['WebPage','CollectionPage','WebApplication','SoftwareApplication','Article'].includes(type))) continue;
      const url = node.url || (typeof node['@id'] === 'string' && node['@id'].split('#')[0]);
      if (url && (typeof url !== 'string' || url.replace(/\/$/,'') !== canonical.replace(/\/$/,''))) continue;
      pageSeen = true;
      if (node.author?.['@type'] === 'Person' && node.author.name === creator &&
          !node.author['@id'] && /^https:\/\/chrisizworski\.com\/?$/.test(node.author.url)) {
        node.author['@id'] = personId;
        node.author.url = 'https://chrisizworski.com/';
        changed = true;
      }
      if ([node.author,node.creator].flat().some(who => who?.['@id'] === personId)) linked = true;
      if (!node.author && !node.creator && !linked) {
        node.author = {'@id':personId};
        if (!node.publisher) node.publisher = {'@id':personId};
        linked = changed = true;
      }
      // Keep identical published app summaries and snippets in sync.
      if (types.includes('WebApplication') && node.description && node.description === description && description !== nextDescription) {
        node.description = nextDescription;
        changed = true;
      }
    }
    return changed ? tag.replace(source, () => json(data)) : tag;
  });
  const graph = [];
  if (!defined) graph.push({'@type':'Person','@id':personId,name:creator,url:'https://chrisizworski.com/'});
  if (!pageSeen) graph.push({'@type':'WebPage','@id':canonical + '#webpage',url:canonical,
    author:{'@id':personId},publisher:{'@id':personId}});
  if (!graph.length) return updated;
  for (const m of updated.matchAll(tokens)) {
    if (m[2] === undefined) continue;
    const at = m.index + m[0].length;
    return updated.slice(0,at) + '\n<script type="application/ld+json">' +
      json({'@context':'https://schema.org','@graph':graph}) + '</script>' + updated.slice(at);
  }
  return updated;
}

export function creditMetadata(html) {
  const tags = new Map();
  let title, titleEnd, canonical, hasAuthorLink, end;
  for (const m of html.matchAll(tokens)) {
    const [tag,,text,kind] = m;
    if (/^<\/head/i.test(tag)) { end = m.index; break; }
    if (text !== undefined) { if (!title) { title = text.trim(); titleEnd = m.index + tag.length; } continue; }
    if (!kind) continue;
    const a = attrs(tag);
    if (kind.toLowerCase() === 'link') {
      if (/^canonical$/i.test(a.rel)) canonical ??= a.href;
      if (/^author$/i.test(a.rel) && a.href) hasAuthorLink = true;
      continue;
    }
    const key = (a.property || a.name || '').toLowerCase();
    if (/^(robots|googlebot)$/.test(key) && /\b(noindex|none)\b/i.test(a.content)) return html;
    if (key === 'author' && a.content && !named(a.content)) return html;
    if (!tags.has(key)) tags.set(key, {tag, index:m.index, value:a.content || ''});
  }
  if (!title || end === undefined || !canonical?.startsWith('https://chrisizworski.com/')) return html;
  const get = key => tags.get(key)?.value.trim();
  const description = get('description') || get('og:description') || get('twitter:description');
  if (!description) return html;
  const nextDescription = credited(description);
  const fields = {
    author:creator, creator,
    description:nextDescription,
    'og:site_name':titled(get('og:site_name') || creator),
    'og:title':titled(get('og:title') || title),
    'og:description':credited(get('og:description') || description),
    'twitter:title':titled(get('twitter:title') || get('og:title') || title),
    'twitter:description':credited(get('twitter:description') || get('og:description') || description),
  };
  if (get('keywords') && !named(get('keywords'))) fields.keywords = get('keywords') + ', ' + creator;
  if (!get('twitter:card')) fields['twitter:card'] = get('twitter:image') ? 'summary_large_image' : 'summary';
  const preview = xPreview(canonical);
  if (preview) {
    fields['twitter:card'] = 'summary_large_image';
    fields['twitter:image'] = preview.image;
    fields['twitter:image:alt'] = preview.alt.replaceAll('&','&amp;');
    if (tags.has('twitter:image:src')) fields['twitter:image:src'] = preview.image;
  }
  const additions = [], edits = [];
  for (const [key,value] of Object.entries(fields)) {
    const found = tags.get(key);
    if (found?.value === value) continue;
    const quoted = '"' + value.replaceAll('"','&quot;').replaceAll('<','&lt;') + '"';
    if (!found) {
      additions.push('<meta ' + (key.startsWith('og:') ? 'property' : 'name') + '="' + key + '" content=' + quoted + '>');
    } else {
      const tag = found.tag.replace(/\scontent\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, () => ' content=' + quoted);
      edits.push({...found, next:tag});
    }
  }
  if (!hasAuthorLink) additions.push('<link rel="author" href="' + profile + '">');
  if (additions.length) edits.push({tag:'',index:titleEnd,next:'\n' + additions.join('\n')});
  let head = html.slice(0,end);
  for (const {tag,index,next} of edits.sort((a,b) => b.index-a.index))
    head = head.slice(0,index) + next + head.slice(index+tag.length);
  return creditGraph(head + html.slice(end),canonical,decode(description),decode(nextDescription));
}

// Page listings use two text fields only. They must not assign authorship to
// a cited work, change any robots directive, or touch the tool's social card.
export function completeSearchTags(html, fallback = '') {
  let title, description, end;
  for (const match of html.matchAll(tokens)) {
    const [tag,,label,kind] = match;
    if (/^<\/head/i.test(tag)) { end = match.index; break; }
    if (label !== undefined && !title) title = {tag, label, index: match.index};
    if (kind?.toLowerCase() !== 'meta') continue;
    const a = attrs(tag);
    if (/^refresh$/i.test(a['http-equiv'])) return html;
    if (!description && /^description$/i.test(a.name)) description = {tag, value: a.content, index: match.index};
  }
  if (!title?.label.trim() || end === undefined) return html;
  const edits = [];
  if (!named(title.label)) {
    const at = title.index + title.tag.indexOf('>') + 1;
    edits.push([at, title.label.length, titled(title.label)]);
  }
  const original = description?.value?.trim();
  if (!named(original || '')) {
    const value = original ? credited(original) : fallback || titled(title.label);
    const meta = '<meta name="description" content="' +
      value.replaceAll('"','&quot;').replaceAll('<','&lt;') + '">';
    if (description) edits.push([description.index, description.tag.length, meta]);
    else edits.push([title.index + title.tag.length, 0, '\n' + meta]);
  }
  for (const [at, length, value] of edits.sort((a,b) => b[0] - a[0]))
    html = html.slice(0, at) + value + html.slice(at + length);
  return html;
}
