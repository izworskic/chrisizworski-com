'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {test} = require('node:test');
const ads = require('../lib/adsense-eligibility');
const audit = require('../lib/adsense-audit');
const registry = require('../benchmarks/tool-network-registry.json');

const host = 'https://chrisizworski.com';
const routes = ['saginaw-river-ship-watch', 'marquette-ore-dock', 'mackinac-bridge-ship-watch', 'sturgeon-bay-ship-watch', 'two-harbors-ore-dock', 'rogers-city-freighter-watch', 'toledo-freighter-watch','thunder-bay-freighter-watch','hamilton-freighter-watch','milwaukee-freighter-watch','green-bay-freighter-watch','calumet-freighter-watch','cuyahoga-freighter-watch'];
const sitemap = fs.readFileSync('public/sitemap.xml', 'utf8');
const directory = fs.readFileSync('public/tools/index.html', 'utf8');
const schema = JSON.parse(directory.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const itemList = schema['@graph'].find(n => n['@id'] === host+'/tools/#toollist').itemListElement;
const content = slug => fs.readFileSync('public/'+slug+'/index.html', 'utf8');

for (const slug of routes) test(slug+' has one canonical listing and standard Auto ads eligibility', () => {
  const id = ({'calumet-freighter-watch':'calumet-river-watch','cuyahoga-freighter-watch':'cuyahoga-river-watch'})[slug] || slug;
  const url = host+'/'+slug+'/';
  const html = content(slug);
  assert.equal((html.match(/<link[^>]+rel="canonical"[^>]+>/gi)||[]).length, 1);
  assert.ok(html.includes('rel="canonical" href="'+url+'"'));
  assert.equal(registry.tools.find(t=>t.id===id).searchTreatment.status, 'active');
  const entry = sitemap.split('<url>').filter(s=>s.includes('<loc>'+url+'</loc>'));
  assert.equal(entry.length, 1);
  assert.equal(entry[0].match(/<lastmod>([^<]+)<\/lastmod>/)?.[1], html.match(/"dateModified"\s*:\s*"([^"]+)"/)?.[1]);
  assert.equal(directory.split('data-tool-id="'+id+'"').length-1, 1);
  const card = directory.match(new RegExp('<div class="tool-card"[^>]+data-tool-id="'+id+'"[^>]+data-tags="([^"]+)"'));
  assert.ok(card, 'Ship Watch has a directory card with topic tags');
  for (const topic of ['boating', 'planning']) {
    assert.ok(card[1].split(/\s+/).includes(topic), 'Ship Watch appears in the '+topic+' topic');
  }
  assert.equal(itemList.filter(row=>row.item?.url===url).length, 1);
  const built = ads.applyAdSettings(html, '/'+slug+'/');
  const twice = ads.applyAdSettings(built, '/'+slug+'/');
  assert.equal(audit.classify(twice,url).state, 'standard-code');
  assert.equal(twice.split(ads.LOADER_SRC).length-1, 1);
  assert.equal(ads.hasPlacer(twice), false);
});

test('other noindex pilots stay excluded from search and ads', () => {
  for(const slug of ['john-day-lock']){
    const html = content(slug), url = host+'/'+slug+'/';
    assert.equal(ads.eligible(html, '/'+slug+'/'),false);
    assert.equal(audit.classify(ads.applyAdSettings(html,'/'+slug+'/'),url).state,'excluded-document');
    assert.ok(!sitemap.includes('<loc>'+url+'</loc>'));
  }
});
