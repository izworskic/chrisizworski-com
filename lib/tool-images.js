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

function attachPrimary(head, spec) {
  const { canonical, image, alt, width, height } = spec;
  const photo = { '@type':'ImageObject', url:image, contentUrl:image, width, height, caption:alt, representativeOfPage:true };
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
  const page = pages.find(n => same(n.url || n['@id']?.split('#')[0],canonical)) ||
    pages.find(n => !n.url && !n['@id']);
  const current = page?.primaryImageOfPage;
  if (current && !spec.replacePrimary) return head;
  if (page) {
    const primary = nodes.find(n => current?.['@id'] && n['@id'] === current['@id'] && n['@type']==='ImageObject');
    if (primary) Object.assign(primary, photo, { encodingFormat:spec.type });
    else page.primaryImageOfPage = photo;
    return blocks.reduce((h, b) => b.before === json(b.data) ? h :
      h.replace(b.tag, () => b.tag.slice(0,b.start)+json(b.data)+b.tag.slice(b.end)),head);
  }
  // Reuse the source identity graph. Do not repurpose a Person's portrait or an article illustration.
  if (nodes.some(n => n.primaryImageOfPage)) return head;
  const node = { '@context':'https://schema.org', '@type':'WebPage', url:canonical, author:person, publisher:person, primaryImageOfPage:photo };
  return head+'\n<script type="application/ld+json">'+json(node)+'</script>';
}

function picture(p) {
  const credit = p.kind === 'map' ? 'Regional map · Natural Earth data' :
    p.kind === 'view' ? 'Example screen · December 23, 2026' :
    p.kind === 'art' ? 'AI-assisted illustration directed by Chris Izworski' :
    p.kind === 'garden' ? 'Freighter View Farms · Chris Izworski' :
    p.kind === 'journal' ? 'From the outdoor journal of Chris Izworski' : 'Reference image';
  return '<figure data-tool-picture style="display:block;box-sizing:border-box;width:92%;max-width:30rem;margin:1.5rem auto;text-align:left">'+
    '<img src="'+escape(p.image)+'" alt="'+escape(p.alt)+'" width="'+p.width+'" height="'+p.height+'" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;max-height:18rem;object-fit:contain">'+
    '<figcaption style="display:block;margin:.55rem 0;font:normal .9rem/1.5 system-ui;color:inherit">'+escape(p.short)+'<br>'+escape(credit)+(['map','view'].includes(p.kind)?' · Tool by Chris Izworski':'')+'</figcaption></figure>';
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
  head = attachPrimary(head,p);
  const visible = tail.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const shown = [...visible.matchAll(/<img\b[^>]*>/gi)].some(([tag])=>{
    try { return new URL(attr(tag,'src'),canonical).href===new URL(p.image).href; } catch { return false; }
  });
  if (shown && ['heirloom-melons-michigan','herbs-michigan','heirloom-peppers-michigan'].includes(p.id)) {
    tail = tail.replace(/<img class="gn-photo"[^>]+>/g, tag =>
      new URL(attr(tag,'src'),canonical).href===p.image ? tag.replace('alt=""',()=> 'alt="'+escape(p.alt)+'"') : tag);
  }
  if (!shown) {
    const anchors = [...tail.matchAll(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>|<footer\b[^>]*>|<\/body\s*>/gi)];
    const footers = anchors.filter(([tag])=>/^<footer\b/i.test(tag));
    const anchor = footers.length===1 ? footers[0] : anchors.find(([tag])=>/^<\/body/i.test(tag));
    if (anchor) tail = tail.slice(0,anchor.index)+picture(p)+tail.slice(anchor.index);
  }
  return head+tail;
}
module.exports = {applyToolImage, picture};
