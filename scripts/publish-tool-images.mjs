import fieldbookFigures from './fieldbook-figures.cjs';
import {connect} from './related-reading.mjs';
import {publishReadingGuides} from './reading-guides.mjs';
import {publishFeeds} from './reader-feeds.mjs';
import { publishGuides } from './project-guides.mjs';
import {categoryLinks, linkCategory} from './tool-category-links.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import xPreview from '../lib/x-preview.js';
import {applyToolImage} from '../lib/tool-images.js';

const root = path.resolve(import.meta.dirname, '..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const write = (file,s) => fs.writeFileSync(path.join(root,file),s);
const registry = JSON.parse(read('benchmarks/tool-network-registry.json'));
const pages = JSON.parse(read('config/tool-images.json'));
const proxy = JSON.parse(read('lib/tool-shell-images.json'));
const inspect = process.argv.includes('--check');
const categories = categoryLinks(read('public/tools/index.html'), read('public/michigan-gardening/index.html'));
const urls = new Set(), images = new Set(), hashes = new Set();
const entities = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
let sitemap = read('public/image-sitemap.xml');
for (const p of [...pages,...proxy]) {
  if (urls.has(p.canonical) || images.has(p.image) || hashes.has(p.hash)) throw Error('Repeated page or picture '+p.id);
  const url = new URL(p.image);
  if (!p.alt?.trim() || !p.width || !p.height || !p.type.startsWith('image/') || url.protocol!=='https:' ||
      new URL(p.canonical).origin!=='https://chrisizworski.com') throw Error('Invalid image record '+p.id);
  urls.add(p.canonical);images.add(p.image);hashes.add(p.hash);
  if (url.origin==='https://chrisizworski.com') {
    const file = path.join(root,'public',decodeURIComponent(url.pathname));
    if (createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==p.hash) throw Error('Check new image bytes for '+p.id);
  }
  if(p.file!=='shell') {
    const html=read(p.file);
    const preview=inspect?html:applyToolImage(html,[p]);
    const output=connect(linkCategory(preview,categories.get(p.canonical)),p.id,registry);
    if (inspect && output!==html) throw Error('Missing category link on '+p.id);
    for(const tag of ['og:image','twitter:image']) {
      const tags=output.match(new RegExp('<meta (?:property|name)="'+tag+'"[^>]*>', 'gi'))||[];
      // The final metadata pass writes the X card after the original image.
      const card = tag === 'twitter:image' && xPreview(p.canonical);
      const expected = card && (inspect || tags[0]?.includes(card.image)) ? card.image : p.image;
      if(tags.length!==1 || !tags[0].includes('content="'+entities(expected)+'"')) throw Error('Check '+tag+' on '+p.id);
    }
    if(!output.includes('data-tool-preview="1"') || !output.includes('primaryImageOfPage')) throw Error('Incomplete picture on '+p.id);
    if (!inspect && output!==html) write(p.file,output);
  }
  addImage(p.canonical, p.image);
}

function addImage(canonical, image) {
  // Preserve editorial images, including photography outside the tool directory.
  const loc='<loc>'+entities(canonical)+'</loc>';
  const pic='<image:loc>'+entities(image)+'</image:loc>';
  const add='    <image:image>\n      '+pic+'\n    </image:image>';
  const i=sitemap.indexOf(loc);
  if (i<0) sitemap=sitemap.replace('</urlset>',()=> '  <url>\n    '+loc+'\n'+add+'\n  </url>\n</urlset>');
  else {
    const j=sitemap.indexOf('</url>',i);
    if(j<0) throw Error('Invalid image sitemap');
    if(!sitemap.slice(i,j).includes(pic)) sitemap=sitemap.slice(0,j).trimEnd()+'\n'+add+'\n  '+sitemap.slice(j);
  }
}

// Preserve the social file, and list the separate visible teaching figure.
for (const item of JSON.parse(read('config/fieldbook-planners.json'))) {
  addImage('https://chrisizworski.com/'+item.slug+'/planner/',fieldbookFigures.visual(item).image.contentUrl);
}
// Only pre-existing, already routed city pages. Release the owner site first.
for (const [, city] of read('public/sitemap-white-christmas.xml').matchAll(/<loc>(https:\/\/chrisizworski\.com\/national-tools\/white-christmas\/cities\/[a-z0-9-]+\/)<\/loc>/g)) {
  addImage(city, city+'december-25-snow-cover.svg');
}
publishReadingGuides({read,write,inspect});
publishGuides({
  read, write, inspect, addImage, previews: pages,
  bytes: file => fs.readFileSync(path.join(root, file)),
});
// Publish the branded card alongside each tool's existing image entries.
// Never add a page or change its canonical just to list a share card.
for (const [, canonical] of sitemap.matchAll(/<loc>(https:\/\/chrisizworski\.com\/[^<]+)<\/loc>/g)) {
  const card = xPreview(canonical);
  if (card) addImage(canonical, card.image);
}
if (inspect && sitemap!==read('public/image-sitemap.xml')) throw Error('Tool image sitemap is incomplete');
if (!inspect) write('public/image-sitemap.xml',sitemap);
console.log('Canonical tool previews checked for '+pages.length+' static pages and '+proxy.length+' shell records.');

publishFeeds(inspect);
