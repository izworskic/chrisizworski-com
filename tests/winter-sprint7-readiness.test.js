'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const read=path=>readFileSync(join(__dirname,'..',path),'utf8');
const snow=read('public/snowmobile/index.html');
const snowCss=read('public/assets/snowmobile.css');
const snowGen=read('scripts/generate-snowmobile-region-pages.mjs');
const skiGen=read('scripts/generate-michigan-ski-pages.mjs');
const ski=read('public/michigan-ski-hills/index.html');
const skiCss=read('public/assets/michigan-ski.css');
const skiClient=read('public/assets/michigan-ski-decision.js');
const xc=read('public/michigan-cross-country-skiing/index.html');
const xcCss=read('public/assets/michigan-xc-skiing.css');
const winterMap=read('public/sitemap-winter.xml');
const mainMap=read('public/sitemap.xml');
const {RESORTS}=require('../lib/michigan-ski/resorts.js');
const regionIds=['eastern-up','keweenaw-copper-country','central-western-up','grayling-gaylord','northeast-sunrise','northwest-michigan','west-michigan'];
test('official Michigan snowmobile window, permit and distinct evidence are discoverable without live APIs',async()=>{
 const {FACTS,SOURCES}=await import('../lib/snowmobile/rules.mjs');
 assert.equal(FACTS.permit.fee,'$65');
 assert.equal(FACTS.season.opens,'Dec. 1');
 assert.equal(FACTS.season.closes,'Mar. 31');
 assert.ok(SOURCES.permits.url.includes('/permits-and-requirements'));
 assert.ok(snow.includes('id="snowmobile-departure-check"'));
 assert.ok(snow.includes('2026–27 trail permit: $65'));
 assert.ok(snow.includes('https://www.michigan.gov/dnr/things-to-do/snowmobiling/trail-reports'));
 assert.ok(snow.includes('https://www.michigan.gov/dnr/things-to-do/snowmobiling/where'));
 assert.ok(snow.includes('The DNR says third-party reports'));
 assert.ok(snow.includes('weather')&&snow.includes('/lake-effect-snow/'));
 assert.ok(snow.includes('/michigan-winter-weekends/#weekend-desk'));
});
test('all seven indexed riding regions retain evidence hierarchy and no unverified groomed claims',()=>{
 for(const key of regionIds){
  const h=read('public/snowmobile/regions/'+key+'.html');
  assert.ok(h.includes('id="s7-region-title"'),key);
  assert.ok(h.includes('href="#local-planning-title"'),key);
  assert.ok(h.includes('https://www.michigan.gov/dnr/things-to-do/snowmobiling/where'),key);
  assert.ok(h.includes('Club reports are manual evidence'),key);
  assert.ok(h.includes('not a guarantee of opening or grooming'),key);
  assert.ok(h.includes('/michigan-winter-weekends/#weekend-desk'),key);
  assert.ok(h.includes('data-source-name=')&&h.includes('id="routePlanner"'),key);
  const expected='2026-12-19'; // Regional map, access and restriction handoffs.
  assert.ok(h.includes('"dateModified":"'+expected+'"'),key);
  assert.ok(winterMap.includes('https://chrisizworski.com/snowmobile/regions/'+key+'.html</loc><lastmod>'+expected+'</lastmod>'),key);
 }
 assert.ok(snowGen.includes('s7-region-check'));
 assert.ok(snowGen.includes("dateModified: '2026-12-19'"));
 assert.ok(snowCss.includes('.s7-readiness-steps'));
 assert.ok(snowCss.includes('@media(max-width:750px)'));
});
test('ski source generator ships operator checks on index and every original resort page',()=>{
 assert.equal(RESORTS.length,18);
 assert.ok(skiGen.includes('const readinessHtml=readiness?'));
 assert.ok(skiGen.includes('Read the official resort or trail report'));
 assert.ok(skiGen.includes('Verify tickets at the resort'));
 assert.ok(skiGen.includes('const today=\'2026-12-10\''));
 assert.ok(skiGen.includes('s7-ski-readiness'));
 assert.ok(skiGen.includes('Three checks before you buy or drive'),'generated hub retains readiness checklist');
 assert.ok(skiGen.includes('hill’s official mountain report'));
 assert.ok(skiGen.includes('MDOT MiDrive'));
 assert.ok(ski.includes('id="s7-ski-title"'));
 assert.ok(ski.includes('hill’s official mountain report'));
 assert.ok(ski.includes('weather with a bad-weather backup') || ski.includes('weekend with a bad-weather backup'));
 assert.ok(skiCss.includes('.s7-ski-steps'));
 assert.ok(skiCss.includes('@media(max-width:760px)'));
});
test('stale snow forecast and unknown resort opening can never be labeled an operating ski shortlist',()=>{
 assert.ok(skiClient.includes('snapshotAge>2*3600000'));
 assert.ok(skiClient.includes('snapshotAge < -60000'));
 assert.ok(skiClient.includes('stale||(offSeason&&S.goal===\'powder\')?[]:candidates()'));
 assert.ok(skiClient.includes('Weather snapshot stale · no recommendation'));
 assert.ok(skiClient.includes('Forecast comparison · verify resort lifts'));
 assert.ok(!skiClient.includes('In-season comparison · verify resort operations'));
 assert.ok(!skiClient.includes('October forecast does not imply'));
 assert.ok(skiClient.includes('Operator report dated')); // Dated evidence now exists; old blanket undated claim is incorrect.
 assert.ok(skiClient.includes('Official hill / lift report'));
 assert.ok(skiClient.includes('No independently parsed resort operating report'));
});
test('XC snow, official grooming and actual parking remain distinct specialist ownership',()=>{
 assert.ok(xc.includes('Weather is not a grooming report.'));
 assert.ok(xc.includes('https://www.michigan.gov/dnr/things-to-do/winter/xc-skiing'));
 assert.ok(xc.includes('Only the trail operator or land manager can confirm current grooming, hours, parking and access.'));
 assert.doesNotMatch(xc,/MiDrive|parkingPlanner|routePlanner/,'the thin search page does not duplicate road/parking planning');
 assert.ok(xc.includes('https://xcski.chrisizworski.com/'));
 assert.ok(!xc.includes('/michigan-snowshoe-conditions/'));
 assert.ok(xcCss.includes('.xc-summary-panel'));
 assert.ok(xcCss.includes('.xc-evidence-grid'));
 assert.ok(xcCss.includes('@media(max-width:760px)'));
});
test('preserve original canonical pages and truthful release dates',()=>{
 for(const [html,url] of [[snow,'/snowmobile/'],[ski,'/michigan-ski-hills/'],[xc,'/michigan-cross-country-skiing/']]){
  assert.ok(html.includes('https://chrisizworski.com'+url));
  assert.ok(html.includes('https://chrisizworski.com/#person'));
  const stamp=(html.match(/"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})"/)||[])[1];
  assert.ok(stamp && stamp>='2026-11-11' && stamp<=new Date().toISOString().slice(0,10),url);
  assert.ok(winterMap.includes('<loc>https://chrisizworski.com'+url+'</loc><lastmod>'+stamp+'</lastmod>'),url);
 }
 const skiStamp=(ski.match(/"dateModified":"(\d{4}-\d{2}-\d{2})"/)||[])[1];
 assert.equal(skiStamp,'2026-12-10','natural-snow verdict editorial stamp on the materially changed ski hub');
 assert.ok(mainMap.includes('<loc>https://chrisizworski.com/michigan-ski-hills/</loc><lastmod>'+skiStamp+'</lastmod>'));
 assert.ok(skiGen.includes('dateModified:today'),'generated ski hub and resort pages use the current editorial stamp');
 assert.equal((ski.match(/data-ski-operator-pilot=/g)||[]).length,3,'static ski fallback contains the three operator links');
 for(const r of RESORTS){
  const path='https://chrisizworski.com/michigan-ski-hills/'+r.slug+'/';
  assert.ok(winterMap.includes('<loc>'+path+'</loc><lastmod>2026-12-10</lastmod>'),r.slug);
  assert.ok(mainMap.includes('<loc>'+path+'</loc><lastmod>2026-12-10</lastmod>'),r.slug);
 }
 assert.equal((snow.match(/adsbygoogle\.js/g)||[]).length,1);
 assert.ok(snow.includes('id="region-list"')&&snow.includes('id="state-map"'));
});

test('all seven regional pages open with a single usable trail map before the long route controls and evidence panels',()=>{
 for(const key of regionIds){
  const h=read('public/snowmobile/regions/'+key+'.html');
  const actions=h.match(/<nav class="trail-actions" aria-label="Plan this ride">([\s\S]*?)<\/nav>/);
  assert.ok(actions&&actions.index<h.indexOf('id="map"'),key+' must present ride shortcuts on entry');
  assert.deepEqual([...actions[1].matchAll(/href="#([^"]+)"/g)].map(m=>m[1]),
    ['ride-plan','parkingPlanner','ride-reports','ride-alerts']);
  for(const target of ['map','parkingPlanner','snow-town-guide-title','local-planning-title','ride-plan','ride-reports','ride-alerts']){
   assert.ok(h.includes('href="#'+target+'"')&&h.includes('id="'+target+'"'),key+' needs a working '+target+' shortcut');
  }
  assert.ok(h.includes('<div id="segment-notices" hidden></div>'),key+' missing notice container');
  const start=h.indexOf('<section class="route-planner" id="routePlanner"');
  const picker=h.indexOf('id="k-town"');
  assert.ok(start>actions.index&&picker>start&&picker<h.indexOf('id="map"'),key+' must put the picker above the map');
  const lead=h.slice(start,picker);
  if(key==='keweenaw-copper-country'){
   const preMap=lead.match(/<section class="panel" id="keweenawFieldCheck"[^>]*>([\s\S]*?)<\/section>/);
   assert.ok(preMap,'Only the compact Keweenaw check and shortcuts precede the map');
   assert.equal((preMap[1].match(/<p(?:\s|>)/g)||[]).length,5,'Brief is bounded to five short rows');
   assert.match(preMap[1],/href="#map"[^>]*>Jump to trail map<\/a>/);
   assert.doesNotMatch(preMap[1],/<section\b|id="localClubDesk"|id="parkingPlanner"/,'Long evidence and staging remain after the map');
   assert.equal((lead.match(/<section\b/g)||[]).length,2,key+' only the compact club brief may precede the picker');
  }else{
   assert.equal((lead.match(/<section\b/g)||[]).length,1,key+' no extra panel before the picker');
  }
  const map=h.indexOf('id="map"');
  assert.equal((h.match(/id="map"/g)||[]).length,1,key);
  const frame=h.slice(h.indexOf('id="trail-frame"'),h.indexOf('id="trail-screen"'));
  assert.ok(frame.includes('id="map"')&&frame.includes('id="map-expand"'),key);
  for(const id of ['mapMoveToggle','toggleSnowDepth','map-reset','map-share']){
   assert.ok(frame.indexOf('id="'+id+'"')>frame.indexOf('id="map"'),key+' must keep '+id+' in the toolbar directly under the map');
  }
  for(const id of ['routeModeToggle','junctionSearch','loopFinder','routeResult','parkingPlanner','s7-region-title','trustReceipt','outlook72']){
   assert.ok(h.indexOf('id="'+id+'"')>map,key+': '+id);
   assert.equal((h.match(new RegExp('id="'+id+'"','g'))||[]).length,1,key+': '+id);
  }
  assert.ok(h.includes('draws the one you choose on the map above'));
  const expected='2026-12-19'; // Regional map, access and restriction handoffs.
  assert.ok(winterMap.includes('/snowmobile/regions/'+key+'.html</loc><lastmod>'+expected+'</lastmod>'),key);
 }
});
