// The two journals own photo identity and rights. The tool registry and the
// preview inventory own destinations. Only editorial selections live here.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { existingEntity } from './generate-tool-entity-graph.mjs';
import { addCreatorAttribution, CREATOR_PROFILE_URL } from '../lib/creator-attribution.mjs';

const site = 'https://chrisizworski.com';
const person = { '@id': site + '/#person' };
const works = '/chris-izworski-works/';
const input = file => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8'));
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const local = url => url.startsWith(site + '/') ? url.slice(site.length) : url;
const fileOf = path => 'public' + path + 'index.html';
const required = (ok, label) => { if (!ok) throw Error('Project guide: ' + label); };
const script = nodes => '<script type="application/ld+json">' +
  JSON.stringify({ '@context':'https://schema.org', '@graph':nodes }).replaceAll('<', '\\u003c') + '</script>';

export function originals(read) {
  const pictures = new Map();
  for (const path of ['/outdoor-photo-journal/', '/chris-izworski-photos/']) {
    const source = read(fileOf(path));
    const gallery = [...source.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)]
      .flatMap(m => JSON.parse(m[1])['@graph'] || []).find(n => n.hasPart && n.url === site + path);
    required(gallery, path);
    const outdoors = path === '/outdoor-photo-journal/';
    const images = outdoors ? gallery.image : gallery.hasPart.flatMap(section => section.image);
    for (const image of images) {
      const anchor = new URL(image.url).hash.slice(1);
      const key = anchor.replace(/^frame-/, '');
      const role = outdoors ? 'about' : 'creator';
      // Artwork, uncredited files and unattributed third-party photographs are ineligible.
      if (image[role]?.['@id'] !== person['@id'] || !image.creditText ||
          (outdoors && image.creator) || image.contributor) continue;
      const src = local(image.contentUrl);
      const figure = source.split('id="' + anchor + '"')[1]?.split('</figure>')[0];
      required(!pictures.has(key) && image.url === site + path + '#' + anchor &&
        /^\/assets\/(?:garden|outdoor-journal)\/[\w.-]+$/.test(src) &&
        figure?.includes('src="' + src + '"') && image.name && image.caption &&
        image.width > 0 && image.height > 0, 'original ' + key);
      pictures.set(key, image);
    }
  }
  return pictures;
}

export function plan(guides, pairs, catalog, photos, bytes) {
  const pages = new Map();
  const entry = path => {
    if (!pages.has(path)) pages.set(path, {});
    return pages.get(path);
  };
  const destinations = new Set(), sections = new Set(), hashes = new Set();
  const chapters = guides.map(({id, topic, title, copy}) => {
    required(/^[a-z][a-z-]+$/.test(id) && !sections.has(id), id);
    sections.add(id);
    const tools = [];
    const body = esc(copy).replace(/\[([a-z0-9-]+)\|([^\]]+)\]/g, (_, key, label) => {
      const tool = catalog.get(key);
      required(tool && !destinations.has(tool.canonical), 'unknown or repeated tool ' + key);
      const url = new URL(tool.canonical);
      required(url.protocol === 'https:' && !url.search && !url.hash && !url.username && !url.password, key);
      destinations.add(tool.canonical);
      tools.push(tool);
      // Never write to an extracted application, proxy route or subdomain.
      if (tool.file && tool.file !== 'shell') {
        required(url.origin === site && tool.file === fileOf(url.pathname), key);
        entry(url.pathname).chapter = { id, title };
      }
      return '<a href="' + esc(local(tool.canonical)) + '">' + label + '</a>';
    });
    required(tools.length && !/[\[\]]/.test(body), 'unresolved link in ' + id);
    return { id, title, topic, tools, body };
  });
  for (const pair of pairs) {
    required(/^\/[a-z0-9-]+\/$/.test(pair.path) && !entry(pair.path).pair && pair.frames.length === 2, pair.path);
    if (pair.comparison) {
      const { frame, label } = pair.comparison;
      required(pair.frames.includes(frame) && /^[a-z-]+$/.test(frame) &&
        typeof label === 'string' && label.trim(), 'check photograph comparison on ' + pair.path);
    }
    const images = pair.frames.map(key => {
      const image = photos.get(key);
      required(image, 'unapproved frame ' + key);
      const hash = createHash('sha256').update(bytes('public' + local(image.contentUrl))).digest('hex');
      required(!hashes.has(hash), 'repeated photograph ' + key);
      hashes.add(hash);
      return image;
    });
    entry(pair.path).pair = { ...pair, images };
  }
  return { pages, chapters };
}

function photoBlock(pair, graph) {
  const { title, note, images, path, comparison } = pair;
  const figures = images.map(pic => {
    const compare = comparison && pic.url.endsWith('#' + comparison.frame)
      ? ' <a href="/outdoor-photo-composition/#' + comparison.frame + '">' + esc(comparison.label) + '</a>'
      : '';
    return '<figure><a href="' + esc(local(pic.url)) + '"><img src="' + esc(local(pic.contentUrl)) +
      '" alt="' + esc(pic.name) + '" width="' + pic.width + '" height="' + pic.height +
      '" loading="lazy" decoding="async"></a><figcaption>' + esc(pic.caption) + compare + '</figcaption></figure>';
  }).join('\n');
  const by = images[0].creator ? (images[0].about ? 'Chris Izworski · Freighter View Farms' : 'Photographs by Chris Izworski') : 'Chris Izworski collection';
  const level = path === works ? 'h4' : 'h2';
  required(!!images[0].creator === !!images[1].creator, 'mixed credits ' + path);
  graph.push({ '@type':'WebPageElement', '@id':site + path + '#field-photographs', name:title,
    description:note, author:person, image:images, isPartOf:{ '@type':'WebPage', url:site + path } });
  return '<section class="field-pair" id="field-photographs" aria-labelledby="field-pair-title">' +
    '<' + level + ' id="field-pair-title">' + esc(title) + '</' + level + '><p>' + esc(note) + '</p><div>' + figures +
    '</div><p class="field-source"><a href="' + CREATOR_PROFILE_URL + '">' + by +
    '</a> · <a href="' + esc(local(images[0].url).split('#')[0]) + '">' +
    (images[0].creator ? 'Freighter View Farms photographs' : 'Outdoor photo journal') + '</a></p></section>';
}

function projectIndex(chapters, read, graph, pair) {
  const jumps = chapters.map(c => '<a href="#' + c.id + '">' + esc(c.topic) + '</a>').join('\n');
  const articles = chapters.map(c => {
    const mentions = c.tools.map(tool => {
      // A catalog URL is sufficient for a link. Only reuse an observed ID.
      const entity = tool.file && tool.file !== 'shell' && existingEntity(read(tool.file), tool.canonical);
      // A typed Dataset here would publish a second, incomplete dataset on Works.
      // Keep its canonical identity and leave the definition on its landing page.
      if (entity && [].concat(entity.type).includes('Dataset')) {
        return { '@id':entity.id, url:tool.canonical };
      }
      return entity ? { '@id':entity.id, '@type':entity.type, url:tool.canonical } :
        { '@type':'WebPage', url:tool.canonical };
    });
    graph.push({ '@type':'WebPageElement', '@id':site + works + '#' + c.id, name:c.title,
      isPartOf:{ '@id':site + works }, author:person, mentions });
    return '<section id="' + c.id + '"><h3>' + esc(c.title) + '</h3><p>' + c.body + '</p>' +
      (c.id === 'garden-season' ? photoBlock(pair, graph) : '') + '</section>';
  });
  return '<section id="project-guide" aria-labelledby="project-guide-title">' +
    '<h2 id="project-guide-title">Which tool should I open first?</h2>' +
    '<p>A foot of new snow sounds promising for a ski trip. How much stayed on the trail? Start with a question and see which of Chris Izworski’s tools to check next.</p>' +
    '<nav aria-label="Questions by topic">' + jumps + '</nav>' + articles.join('\n') +
    '<a href="#project-guide">Back to the questions</a></section>';
}

const marker = /<!-- field:(?:style|jump|content) -->[^]*?<!-- \/field -->/g;
const mark = (key, html) => '<!-- field:' + key + ' -->' + html + '<!-- /field -->';
function insert(html, anchor, text) {
  const at = html.indexOf(anchor);
  required(at >= 0 && at === html.lastIndexOf(anchor), 'ambiguous or missing ' + anchor);
  return html.slice(0, at) + text + html.slice(at);
}

export function render(html, path, entry, chapters, read) {
  const clean = html.replace(marker, '');
  const url = site + path;
  const canonical = [...clean.matchAll(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)];
  required(canonical.length === 1 && canonical[0][1] === url &&
    !/<meta\b(?=[^>]*name=["'](?:robots|googlebot)["'])[^>]*\b(?:noindex|noimageindex|nofollow|none)\b/i.test(clean), 'check canonical or robots on ' + path);
  const graph = [];
  let page = clean, content = '';
  const { pair, chapter } = entry;
  if (path === works) {
    page = insert(page, '</header>', mark('jump',
      '<p class="guide-jump"><a href="#project-guide">Choose a tool by question</a> · <a href="#publications-list">Sites and publications</a></p>'));
    content = projectIndex(chapters, read, graph, pair) + '<span id="publications-list"></span>';
  } else {
    if (chapter) {
      // Fill only absent credits. Preserve the page's existing author, title and lead picture.
      page = addCreatorAttribution(page);
    }
    if (pair) content = photoBlock(pair, graph);
    if (chapter) content += '<p class="guide-jump"><a href="' + works + '#' + chapter.id + '">' +
      esc(chapter.title) + '</a></p>';
  }
  if (pair) {
    for (const photo of pair.images) required(!page.includes('src="' + local(photo.contentUrl) + '"'), 'duplicate image on ' + path);
  }
  if (graph.length) {
    // Some article templates have only a reference to their author.
    graph.push({ '@type':'Person', ...person, name:'Chris Izworski', url:site+'/' });
    content += script(graph);
  }
  const css = read('scripts/project-guides.css');
  const [linkStyle, photoStyle, guideStyle] = css.split('/* section */');
  required(linkStyle && photoStyle && guideStyle, 'missing styles');
  page = insert(page, '</head>', mark('style', '<style>' + linkStyle + (pair ? photoStyle : '') +
    (path === works ? guideStyle : '') + '</style>'));
  const anchor = path === works ? '<h2 class="section-heading">More tools, sites, and publications</h2>' :
    path === '/soo-locks/' ? '<div class="footer">' :
    path === '/michigan-seed-libraries/' ? '<div class="fvf-block">' :
    page.match(/<footer\b[^>]*>/i)?.[0] || (page.includes('</main>') ? '</main>' : '</body>');
  required(anchor, 'missing placement on ' + path);
  return insert(page, anchor, mark('content', content));
}

export function publishGuides({ read, write, bytes, previews, inspect, addImage }) {
  const catalog = new Map(input('benchmarks/tool-network-registry.json').tools.map(t => [t.id, t]));
  for (const tool of previews) {
    const prior = catalog.get(tool.id);
    if (!prior || prior.canonical === tool.canonical) catalog.set(tool.id, tool);
  }
  const { pages, chapters } = plan(input('config/project-guides.json'), input('config/field-photographs.json'),
    catalog, originals(read), bytes);
  for (const [path, entry] of pages) {
    const file = fileOf(path), html = read(file);
    const next = render(html, path, entry, chapters, read);
    if (html !== next) {
      required(!inspect, 'stale content on ' + path);
      write(file, next);
    }
    for (const photo of entry.pair?.images || []) addImage(site + path, photo.contentUrl);
  }
  console.log('Verified ' + chapters.length + ' project questions across ' + pages.size + ' published pages.');
}
