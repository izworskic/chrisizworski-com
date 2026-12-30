'use strict';
// Called only for reviewed, public canonical pages. No requests, browser code or dynamic images.
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const decode = value => String(value || '').replace(/&(?:amp|quot|#39|apos|lt|gt|nbsp|#x[0-9a-f]+|#\d+);/gi, s => {
  const key = s.slice(1, -1).toLowerCase();
  if (!key.startsWith('#')) return { amp:'&', quot:'"', apos:"'", lt:'<', gt:'>', nbsp:' ' }[key];
  const n = parseInt(key.slice(key[1] === 'x' ? 2 : 1), key[1] === 'x' ? 16 : 10);
  return n <= 0x10ffff ? String.fromCodePoint(n) : s;
});
const attr = (tag, key) => {
  const m = new RegExp('\\s'+key+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i').exec(tag);
  return decode(m?.[1] ?? m?.[2] ?? m?.[3]);
};
const keyOf = tag => (attr(tag,'property') || attr(tag,'name')).toLowerCase();
const token = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<(?:link|meta)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const json = data => JSON.stringify(data).replaceAll('<', '\\u003c');
const graph = obj => Array.isArray(obj) ? obj.flatMap(graph) : obj?.['@graph'] ? graph(obj['@graph']) : [obj];
const same = (a,b) => { try { return new URL(a).href === new URL(b).href; } catch { return false; } };
const person = { '@id':'https://chrisizworski.com/#person' };

// Only attach a role when this exact file has a reviewed source. A person in
// a photograph and the person who took it can have different identities.
function reviewedImage(spec) {
  const {image, alt, width, height, type, original} = spec;
  const photo = {
    '@type':'ImageObject', url:image, contentUrl:image, width, height,
    encodingFormat:type, caption:alt, representativeOfPage:true,
  };
  if (spec.reference) {
    const {source, credit, link, label, intro} = spec.reference;
    if (original || !credit?.trim() || !label?.trim() || !intro?.trim() ||
        !source?.startsWith('https://commons.wikimedia.org/wiki/File:') ||
        !link?.startsWith('https://chrisizworski.com/') || link === spec.canonical)
      throw Error('Check reference and destination for '+spec.id);
    photo.creditText = credit;
    photo.isBasedOn = source;
  } else if (original) {
    if (!['about','creator','contributor'].includes(original.role) ||
        !/^https:\/\/(?:chrisizworski\.com\/(?:outdoor-photo-journal|chris-izworski-photos)\/|phenology\.chrisizworski\.com\/illustrations)#[\w-]+$/.test(original.url)) {
      throw Error('Check original image source for '+spec.id);
    }
    photo.url = original.url;
    photo.creditText = original.credit;
    photo[original.role] = person;
    if (original.id) photo.sameAs = original.id;
  } else if (spec.kind === 'map') {
    photo.creditText = 'Map data from Natural Earth';
    photo.isBasedOn = 'https://www.naturalearthdata.com/';
  } else if (spec.kind === 'view') {
    photo.caption = alt+' (example from December 23, 2026)';
    photo.isBasedOn = spec.canonical;
  }
  return photo;
}

function attachPrimary(head, spec) {
  const { canonical, image } = spec;
  const photo = reviewedImage(spec);
  const blocks = [], nodes = [];
  for (const [tag] of head.matchAll(token)) {
    if (!/^<script/i.test(tag) || attr(tag,'type') !== 'application/ld+json') continue;
    const start = tag.indexOf('>')+1, end = tag.toLowerCase().lastIndexOf('</script');
    let data;
    try { data = JSON.parse(tag.slice(start,end)); } catch { continue; }
    blocks.push({tag, start, end, data, before: json(data)});
    nodes.push(...graph(data).filter(Boolean));
  }
  const pages = nodes.filter(n => [n['@type']].flat().some(t => /^(?:WebPage|CollectionPage|ItemPage)$/.test(t)));
  let page = pages.find(n => same(n.url || n['@id']?.split('#')[0],canonical)) ||
    pages.find(n => !n.url && !n['@id']);
  const generated = !page;
  if (generated) {
    // Do not repurpose a Person's portrait or an article illustration.
    if (nodes.some(n => n.primaryImageOfPage)) return head;
    page = { '@context':'https://schema.org', '@type':'WebPage', url:canonical, author:person, publisher:person };
  }
  // Only the reviewed static tools opt in. Preserve unrelated author and image credits.
  if (spec.identifyToolAuthor) {
    if (!page.author) page.author = person;
    for (const node of [page, ...nodes.filter(n => n['@type'] === 'WebApplication')]) {
      const a = node.author;
      if (a?.['@type'] === 'Person' && a.name === 'Chris Izworski' && !a['@id']) Object.assign(a, person);
    }
    if (page.author['@id'] === person['@id'] && !nodes.some(n => n['@id'] === person['@id'] && n.name)) {
      const creator = { '@context':'https://schema.org', '@type':'Person', ...person, name:'Chris Izworski', url:'https://chrisizworski.com/' };
      head += '\n<script type="application/ld+json">'+json(creator)+'</script>';
    }
  }
  const current = page?.primaryImageOfPage;
  if (!current || spec.replacePrimary) {
    // Switch the reference, never the bytes behind another artist's credit.
    const existing = nodes.find(n => n['@type']==='ImageObject' && n['@id'] && same(n.contentUrl, image));
    if (existing) page.primaryImageOfPage = { '@id':existing['@id'] };
    else page.primaryImageOfPage = photo;
  }
  // Reuse a reviewed wide crop when the page already has one. Leave a
  // dedicated article photo, portrait or application screenshot intact.
  const primary = page.primaryImageOfPage;
  const ref = primary?.['@id'] ? { '@id':primary['@id'] } :
    (typeof primary === 'string' ? primary : primary?.contentUrl || primary?.url);
  const needsImage = node => !node.image ||
    (spec.replacePrimary && current?.['@id'] && node.image['@id'] === current['@id']);
  if (ref && needsImage(page)) page.image = ref;
  for (const app of nodes) {
    if (app['@type'] !== 'WebApplication' || !same(app.url || app['@id']?.split('#')[0], canonical)) continue;
    if (ref && needsImage(app)) app.image = ref;
    if (spec.kind === 'view' && !app.screenshot) app.screenshot = image;
  }
  head = blocks.reduce((h, b) => b.before === json(b.data) ? h :
    h.replace(b.tag, () => b.tag.slice(0,b.start)+json(b.data)+b.tag.slice(b.end)),head);
  return generated ? head+'\n<script type="application/ld+json">'+json(page)+'</script>' : head;
}

const profile = 'https://chrisizworski.com/chris-izworski/';
const linkedName = '<a rel="author" href="'+profile+'" style="color:inherit;text-decoration:underline">Chris Izworski</a>';

function picture(p, linkCredit = false) {
  const credit = p.kind === 'map' ? 'Regional map · Natural Earth data' :
    p.kind === 'view' ? 'Example screen · December 23, 2026' :
    p.kind === 'art' ? 'AI-assisted illustration directed by Chris Izworski' :
    p.kind === 'garden' ? 'Freighter View Farms · Chris Izworski' :
    p.kind === 'journal' ? 'From the outdoor journal of Chris Izworski' : 'Reference image';
  if (p.reference) {
    const {source,credit,link,label,intro} = p.reference;
    const anchor = (href,text) => '<a style="color:inherit;text-decoration:underline" href="'+escape(href)+'">'+escape(text)+'</a>';
    return '<figure data-tool-picture style="max-width:32rem;width:90%;margin:1.75rem auto">'+
      '<img loading="lazy" decoding="async" style="display:block;width:100%;height:auto" src="'+escape(p.image)+'" alt="'+escape(p.alt)+'" width="'+p.width+'" height="'+p.height+'">'+
      '<figcaption style="margin:.65rem 0;font:normal .95rem/1.5 system-ui;color:inherit">'+escape(p.alt)+'. '+anchor(source,credit)+'.</figcaption>'+
      '<p style="font:normal 1rem/1.55 system-ui;margin:.75rem 0">'+escape(intro)+anchor(link,label)+'.</p></figure>';
  }
  const caption = escape(p.original?.credit || credit)+(['map','view'].includes(p.kind)?' · Tool by Chris Izworski':'');
  const source = p.original ? ' · <a style="color:inherit;text-decoration:underline" href="'+escape(p.original.url)+'">'+
    (p.original.role === 'contributor' ? 'View illustration' : p.original.role === 'about' ? 'View in journal' : 'View in gallery')+'</a>' : '';
  return '<figure data-tool-picture style="display:block;box-sizing:border-box;width:92%;max-width:30rem;margin:1.5rem auto;text-align:left">'+
    '<a href="'+escape(p.image)+'" style="display:block;cursor:zoom-in" aria-label="Open full image: '+escape(p.alt)+'">'+
    '<img src="'+escape(p.image)+'" alt="'+escape(p.alt)+'" width="'+p.width+'" height="'+p.height+'" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;max-height:18rem;object-fit:contain"></a>'+
    '<figcaption style="display:block;margin:.55rem 0;font:normal .9rem/1.5 system-ui;color:inherit">'+escape(p.short)+'<br>'+(linkCredit ? caption.replace('Chris Izworski',linkedName) : caption)+source+'</figcaption></figure>';
}

function applyToolImage(html, catalog) {
  const end = html.search(/<\/head\s*>/i);
  if (end < 0) return html;
  let head = html.slice(0,end), tail = html.slice(end);
  const tags = [...head.matchAll(token)].map(m=>m[0]).filter(t=>/^<(?:link|meta)\b/i.test(t));
  const canonical = attr(tags.find(t=>attr(t,'rel').toLowerCase()==='canonical') || '', 'href');
  const p = catalog.find(o => o.canonical === canonical);
  if (!p || !/^https:\/\//.test(canonical)) return html;
  const policy = tags.filter(t=>/^(?:robots|googlebot|googlebot-image|bingbot)$/.test(keyOf(t)));
  if (policy.some(t=>/\b(?:noindex|none|noimageindex|nofollow)\b|max-image-preview:\s*(?:none|standard)/i.test(attr(t,'content')))) return html;
  if (tags.some(t=>keyOf(t)==='og:image' && attr(t,'data-tool-preview')==='1')) return html;
  const meta = k => attr(tags.find(t=>keyOf(t)===k)||'', 'content');
  const title = meta('og:title') || decode(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1]).trim();
  const description = meta('og:description') || meta('description');
  if (!title || !description) return html;
  const values={
    'og:title':title, 'og:description':description, 'og:type':meta('og:type') || 'website',
    'og:url':canonical, 'og:site_name':meta('og:site_name') || 'Chris Izworski',
    'og:image':p.image, 'og:image:secure_url':p.image, 'og:image:type':p.type,
    'og:image:width':p.width,'og:image:height':p.height,'og:image:alt':p.alt,
    'twitter:card':'summary_large_image','twitter:title':meta('twitter:title')||title,
    'twitter:description':meta('twitter:description')||description,'twitter:image':p.image,'twitter:image:alt':p.alt,
  };
  const robots = meta('robots');
  const hasLarge = /max-image-preview:\s*large/i.test(robots);
  let addedLarge = false;
  head = head.replace(token, tag => {
    if (/^<link/i.test(tag) && attr(tag,'rel')==='image_src') return '<link rel="image_src" href="'+escape(p.image)+'">';
    if (!/^<meta/i.test(tag)) return tag;
    const key = keyOf(tag);
    if (Object.hasOwn(values,key) || /^(?:og:image:url|twitter:image:src)$/.test(key)) return '';
    if (key==='robots' && !hasLarge && !addedLarge) {
      addedLarge = true;
      return '<meta name="robots" content="'+escape([attr(tag,'content'),'max-image-preview:large'].filter(Boolean).join(','))+'">';
    }
    if (key==='thumbnail' || attr(tag,'itemprop')==='image') return tag.replace(/\bcontent\s*=\s*("[^"]*"|'[^']*')/i,()=> 'content="'+escape(p.image)+'"');
    return tag;
  });
  const insert = Object.entries(values).map(([key,value]) =>
    '<meta '+(key.startsWith('og:')?'property':'name')+'="'+key+'" content="'+escape(value)+'"'+(key==='og:image'?' data-tool-preview="1"':'')+'>').join('\n');
  const at = head.search(/<\/title\s*>/i);
  const pos = at<0 ? head.length : head.indexOf('>',at)+1;
  head = head.slice(0,pos)+'\n'+insert+'\n'+(!hasLarge&&!addedLarge?'<meta name="robots" content="max-image-preview:large">\n':'')+head.slice(pos);
  // Reader software can discover the same directory from any participating
  // tool. Keep the publication's own subscription first when one exists.
  if (!tags.some(t=>/^<link/i.test(t) && attr(t,'rel')==='alternate' &&
      /application\/(rss|atom)\+xml/i.test(attr(t,'type')))) {
    head += '\n<link rel="alternate" type="application/rss+xml" title="Tools and field guides by Chris Izworski" href="https://chrisizworski.com/tools/feed.xml">\n';
  }
  head = attachPrimary(head,p);
  const visible = tail.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const shown = [...visible.matchAll(/<img\b[^>]*>/gi)].some(([tag])=>{
    try { return new URL(attr(tag,'src'),canonical).href===new URL(p.image).href; } catch { return false; }
  });
  if (shown) {
    let cover = false;
    tail = tail.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>|<img\b[^>]+>/gi, tag => {
      if (!/^<img\b/i.test(tag)) return tag;
      try { if (new URL(attr(tag,'src'),canonical).href !== p.image) return tag; }
      catch { return tag; }
      if (attr(tag,'class') === 'gn-photo' && p.original) {
        cover = true;
        tag = tag.replace(/\salt=""/, () => ' alt="'+escape(p.alt)+'"');
      }
      if (!attr(tag,'width') && !attr(tag,'height') && !attr(tag,'srcset')) {
        tag = tag.replace(/\s*\/?\s*>$/, ' width="'+p.width+'" height="'+p.height+'">');
      }
      return tag;
    });
    if (cover && !visible.includes(p.original.url)) {
      tail = tail.replace(/<div class="byline">[^]*?<\/div>/i, byline =>
        byline + '<div style="font-size:.9rem;margin-bottom:1rem"><a href="'+escape(p.original.url)+'">'+
          (p.original.role === 'contributor' ? escape(p.original.credit) : 'Cover photo by Chris Izworski')+'</a></div>');
    }
  }
  const linkCredit = p.linkToolCredit && ![...visible.matchAll(/<a\b[^>]*>/gi)].some(([tag])=>{
    try { return new URL(attr(tag,'href'),canonical).href === profile; } catch { return false; }
  });
  if (!shown || linkCredit) {
    const anchors = [...tail.matchAll(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>|<footer\b[^>]*>|<\/body\s*>/gi)];
    const footers = anchors.filter(([tag])=>/^<footer\b/i.test(tag));
    const anchor = footers.length===1 ? footers[0] : anchors.find(([tag])=>/^<\/body/i.test(tag));
    if (anchor) {
      // Pages with an existing editorial picture need only the byline.
      const credit = shown ? '<p style="text-align:center">Tool by '+linkedName+'</p>' : picture(p,linkCredit);
      tail = tail.slice(0,anchor.index)+credit+tail.slice(anchor.index);
    }
  }
  return head+tail;
}
module.exports = {applyToolImage, picture};
