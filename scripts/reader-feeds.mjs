// Reader subscriptions. Link to the original page, give reporters their own
// bylines, and never turn the build time into an apparent publication date.
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import fieldbook from './fieldbook-pages.cjs';

const root = resolve(import.meta.dirname,'..');
const text = name => readFileSync(resolve(root,name),'utf8');
const data = name => JSON.parse(text(name));
const origin = 'https://chrisizworski.com';
const esc = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&apos;");
const urlKey = value => {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search ||
      url.hostname.endsWith('.vercel.app')) throw new Error('Check public destination '+value);
  return url.href.replace(/\/$/,'');
};

export function reports(ris) {
  const rows = ris.trim().split(/\r?\n\s*\r?\n/).map(record => {
    const lines = record.split(/\r?\n/);
    const fields = tag => lines.filter(line => line.startsWith(tag+'  - ')).map(line => line.slice(6).trim());
    const one = tag => {
      const values = fields(tag);
      if(values.length!==1 || !values[0]) throw new Error('Check citation field '+tag);
      return values[0];
    };
    const date = one('DA').replaceAll('/','-');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0,10)!==date) throw new Error('Check report date');
    // RIS writes a person as "Family, Given" and an organization as "Name," with nothing after the comma.
    const authors = fields('AU').map(name => name.replace(/^([^,]+), (.+)$/,'$2 $1').replace(/,$/,'').trim());
    const url = one('UR');
    if(!['NEWS','ELEC'].includes(one('TY')) || new URL(url).origin===origin) throw new Error('Expected reporting at its source');
    return {title:one('TI'),url,date,authors,publisher:one('T2')};
  });
  return rows.sort((a,b)=> b.date.localeCompare(a.date));
}

// National tools with their own landing pages outside the Michigan directory.
// Descriptions here double as accessible link labels on the browse page.
export const national = {
  smoke:['Wildfire smoke and air quality','/national-tools/smoke/'],
  waterfalls:['Waterfall timing','/national-tools/waterfalls/'],
  monarch:['Monarch migration','/national-tools/monarch-migration-live'],
  fallMap:['National fall color map','/fall-color/national/'],
  thunderHole:['Thunder Hole tides','/national-tools/coastal/thunder-hole-live/'],
  gauley:['Gauley River releases','/national-tools/gauley-release-live/'],
  blueRidgeColor:['Blue Ridge Parkway fall color','/national-tools/fall-color/blue-ridge-parkway/'],
  blueSpring:['Blue Spring manatees','/national-tools/blue-spring-live/'],
  midwestXC:['Midwest cross-country skiing','https://xcski.chrisizworski.com/midwest/'],
  price:['Melvin Price Locks and Dam','/melvin-price/'],
  madison:['Fort Madison river traffic','/national-tools/fort-madison-live/'],
  platte:['Platte River sandhill cranes','/national-tools/platte-crane-live'],
  elk:['Rocky Mountain elk rut','/national-tools/elk-rut/'],
  bigSur:['Big Sur Highway 1','/national-tools/big-sur-highway-1/'],
  sierra:['Sierra mountain passes','/national-tools/sierra-pass-status/'],
  oregon:['Oregon coast tides and viewpoints','/national-tools/coastal/oregon/'],
  coulee:['Grand Coulee Dam tours','/national-tools/grand-coulee/']
};

export function catalog() {
  const rows = new Map();
  const skip = new Set();
  function add(id,url,title) {
    const key = urlKey(url);
    if (!rows.has(key) && !skip.has(key)) rows.set(key,{id,url,title});
    return rows.get(key);
  }
  for (const tool of data('benchmarks/tool-network-registry.json').tools) {
    if (tool.searchTreatment?.status==='noindex-pilot' || tool.id==='agentbase') {
      skip.add(urlKey(tool.canonical));
      continue;
    }
    add(tool.id,tool.canonical,tool.name);
  }
  for (const p of [...data('config/tool-images.json'),...data('lib/tool-shell-images.json')]) {
    const row = add(p.id,p.canonical,p.short);
    // Keep externally licensed pictures on the credited original pages.
    if(row && new URL(p.image).origin===origin) row.picture=p;
  }
  for(const [id,[label,path]] of Object.entries(national)) add(id,new URL(path,origin).href,label);
  for(const {path,title} of data('config/reading-guides.json')) {
    add('guide-'+path,new URL(path,origin).href,title);
  }
  for (const p of fieldbook.pages) {
    add('worksheet-'+p.slug,new URL(fieldbook.route(p),origin).href,p.title);
  }
  add('square-foot-planner','https://garden.chrisizworski.com/','Square-foot garden planner');
  add('field-code','https://izworskic.github.io/projects/','Code and methods for outdoor projects');
  for(const {name,url} of data('public/sources.json').owned_project_domains) add(url,url,name);
  return [...rows.values()].sort((a,b)=>a.title.localeCompare(b.title,'en'));
}

export function rss({title,path,home,description,rows}) {
  const seen=new Set();
  const items=rows.map(({url,title,date,publisher,authors=[],picture})=>{
    const key=urlKey(url);
    if(!title?.trim() || seen.has(key)) throw new Error('Missing title or duplicate in '+path+' at '+url);
    seen.add(key);
    const fields=['    <item>','      <title>'+esc(title)+'</title>','      <link>'+esc(url)+'</link>',
      '      <guid isPermaLink="true">'+esc(url)+'</guid>'];
    if(path==='/tools/feed.xml') fields.push('      <dc:creator>Chris Izworski</dc:creator>');
    if(publisher) {
      fields.push('      <dc:publisher>'+esc(publisher)+'</dc:publisher>');
      for(const author of authors) fields.push('      <dc:creator>'+esc(author)+'</dc:creator>');
      fields.push('      <dc:date>'+date+'</dc:date>',
        // A staff byline that repeats the outlet's name is shown once.
        '      <description>'+esc([publisher,...authors.filter(a=>a.replace(/^The /,'')!==publisher),date].join(' · '))+'</description>');
    }
    if(picture) fields.push('      <media:thumbnail url="'+esc(picture.image)+'" width="'+picture.width+'" height="'+picture.height+'"/>');
    return [...fields,'    </item>'].join('\n');
  });
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
    '  <channel>','    <title>'+esc(title)+'</title>','    <link>'+origin+home+'</link>',
    '    <atom:link href="'+origin+path+'" rel="self" type="application/rss+xml"/>',
    '    <description>'+esc(description)+'</description>','    <language>en-US</language>',
    ...items,'  </channel>','</rss>',''].join('\n');
}

export function channels() {
  return [
    {title:'Tools and field guides by Chris Izworski',path:'/tools/feed.xml',home:'/tools/',
      description:'Subscribe for additions to the directory. Each link opens the tool where you can check the latest conditions or the guide for your trip.',rows:catalog()},
    {title:'Michigan 911 reporting collected by Chris Izworski',path:'/citations/reporting.xml',home:'/chris-izworski-news-coverage/',
      description:'Reporting on Michigan dispatch, weather warnings and local emergency management. Each item opens the original story at its publisher.',rows:reports(text('public/citations/michigan-911-reporting.ris'))}
  ];
}

export function publishFeeds(check=false) {
  for(const feed of channels()) {
    const xml=rss(feed);
    const file='public'+feed.path;
    if(check) {
      if(text(file)!==xml) throw new Error('Stale RSS '+feed.path);
    } else writeFileSync(resolve(root,file),xml);
    console.log(feed.path+' • '+feed.rows.length+' distinct destinations');
  }
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) publishFeeds(process.argv.includes('--check'));
