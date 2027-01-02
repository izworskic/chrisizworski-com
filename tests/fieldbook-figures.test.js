'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync:read}=require('node:fs'),path=require('node:path');
const {pages,render,route}=require('../scripts/fieldbook-pages.cjs');
const {visual,svg,series}=require('../scripts/fieldbook-figures.cjs');
const file=f=>read(path.join(__dirname,'../public',f),'utf8');
test('50 static teaching images follow the calculator and preserve the correct credit',()=>{
 const map=file('image-sitemap.xml');
 for(const p of pages){
  const html=render(p), {image,pic}=visual(p);
  const graph=JSON.parse(html.match(/application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
  assert.equal(graph[0].primaryImageOfPage['@id'],image['@id']);
  assert.deepEqual(graph[2],image);
  assert.equal((html.match(/data-fieldbook-figure/g)||[]).length,1);
  assert.ok(html.indexOf('data-fieldbook-figure')>html.lastIndexOf('</output>'));
  assert.ok(html.includes('src="'+pic.src+'" width="'+pic.width+'" height="'+pic.height+'"'));
  const section=map.split('<loc>https://chrisizworski.com'+route(p)+'</loc>')[1]?.split('</url>')[0];
  assert.ok(section?.includes('<image:loc>'+pic.src+'</image:loc>'),p.slug);
  const src=new URL(pic.src);
  assert.equal(src.origin,'https://chrisizworski.com');
  if(pic.kind==='chart')assert.equal(file(src.pathname),svg(p));
  else {
    const origin=new URL(pic.source);
    if(origin.origin===src.origin) assert.ok(file(origin.pathname+'index.html').includes('id="'+origin.hash.slice(1)+'"'));
  }
  if(pic.kind==='subject')assert.ok(image.about&&!image.creator);
  if(pic.kind==='photo')assert.equal(image.creator['@id'],'https://chrisizworski.com/#person');
  if(pic.kind==='licensed')assert.ok(image.license&&image.creator.name==='Acroterion');
 }
});
test('examples reflect the original inputs, including dates across midnight',()=>{
 for(const [id,expected] of Object.entries({'sunshine-skyway-bridge':[32,59,63,55],'meteor-shower':[90,80],'rainbow-bridge-wait-times':[49,46,41,49],'michigan-maple-sap-run':[1.5,1.2],'michigan-ice-report':[270,45],'michigan-cross-country-skiing':[105,170]})){
  assert.deepEqual(series(pages.find(p=>p.slug===id)).rows.map(x=>x.value),expected,id);
 }
});
