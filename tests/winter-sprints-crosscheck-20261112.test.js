'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const script=read('public/assets/michigan-snow-totals.js');
const snow=read('public/michigan-snow-totals/index.html');
const weekend=read('public/michigan-winter-weekends/index.html');
const homepage=read('public/index.html');
const sitemap=read('public/sitemap.xml');
const reputationSitemap=read('public/sitemap-reputation.xml');

test('original NWS product URL is allowlisted to HTTPS Iowa Mesonet or weather.gov only',()=>{
 const fragment=script.slice(script.indexOf('function originalReportUrl(raw) {'),script.indexOf('\n  function color('));
 const allow=new Function(fragment+'\nreturn originalReportUrl;')();
 const good=['https://mesonet.agron.iastate.edu/p.php?pid=202611061522-KMQT-NWUS53-LSRMQT','https://forecast.weather.gov/product.php?site=MQT','https://www.weather.gov/mqt/'];
 for(const url of good)assert.equal(allow(url),url);
 for(const bad of ['javascript:alert(1)','data:text/html,oh','http://mesonet.agron.iastate.edu/p.php','https://mesonet.agron.iastate.edu.evil.example/p.php','https://fakeweather.gov.test/','https://example.com/','//mesonet.agron.iastate.edu/p.php','not a url',null,{},''])
  assert.equal(allow(bad),'',String(bad));
});
test('storm shortcut has a real source link in its selected town/nearby results',()=>{
 const town=script.slice(script.indexOf('function reportLine('),script.indexOf('function nearLines('));
 assert.match(town,/originalReportUrl\(r\.productUrl\)/);
 assert.match(town,/Original NWS report/);
 assert.match(town,/noopener noreferrer/);
 assert.match(script.slice(script.indexOf('function popup('),script.indexOf('function renderMap(')),/originalReportUrl\(r\.productUrl\)/);
 assert.match(script.slice(script.indexOf('function renderTable('),script.indexOf('function loadPlaces(')),/originalReportUrl\(r\.productUrl\)/);
 assert.match(snow,/original NWS report text when the archive provides a link/);
 assert.match(snow,/michigan-snow-totals\.js\?v=\d{8}-[a-z0-9]+/);
});
const allSitemaps=require('node:fs').readdirSync(require('node:path').join(__dirname,'..','public')).filter(f=>/^sitemap.*\.xml$/.test(f)).map(f=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..','public',f),'utf8')).join('\n');
test('edited sprint pages retain their indexable canonicals, truthful review dates, 12 guides',()=>{
 for(const [html,slug] of [[snow,'michigan-snow-totals'],[weekend,'michigan-winter-weekends']]){
  assert.ok(html.includes('rel="canonical" href="https://chrisizworski.com/'+slug+'/'));
  if(slug==='michigan-snow-totals'){
   const date=html.match(/"dateModified": "(\d{4}-\d{2}-\d{2})"/)?.[1];
   assert.ok(date && date >= '2026-11-24' && date <= new Date().toISOString().slice(0,10));
   assert.ok(sitemap.includes('<loc>https://chrisizworski.com/michigan-snow-totals/</loc>\n    <lastmod>'+date+'</lastmod>'));
  }else{
   // Property, not a literal: no older than the Nov 12 selector release, not in the future,
   // and agreeing with its sitemap lastmod. The literal pin broke on the next legitimate edit.
   const date=html.match(/"dateModified":\s*"(\d{4}-\d{2}-\d{2})"/)?.[1];
   assert.ok(date && date >= '2026-11-12' && date <= new Date().toISOString().slice(0,10));
   assert.match(allSitemaps,new RegExp('<loc>https://chrisizworski.com/michigan-winter-weekends/</loc>\\s*<lastmod>'+date+'</lastmod>'));
  }
  assert.ok(!html.includes('noindex'));
 }
 assert.equal((weekend.match(/<article class="wf-story" id="stop-\d+"/g)||[]).length,12);
 assert.match(weekend,/Base-town routes reviewed October 28, 2026; weekend selector updated November 12, 2026/);
});

test('homepage November 11 edits have truthful matching JSON-LD and sitemap dates',()=>{
 // Asserts the property (page date and both sitemaps agree) rather than the literal 2026-11-11,
 // which broke on the next legitimate homepage edit (December 5 redesign).
 const stamp=homepage.match(/"dateModified": "(\d{4}-\d{2}-\d{2})"/);
 assert.ok(stamp,'homepage dateModified present');
 assert.ok(stamp[1]>='2026-11-11','homepage date never moves backwards');
 for(const map of [sitemap,reputationSitemap])assert.ok(map.includes('<loc>https://chrisizworski.com/</loc>\n    <lastmod>'+stamp[1]+'</lastmod>'));
});
