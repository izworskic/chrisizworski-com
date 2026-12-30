const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {fields,solve}=require('../public/assets/project-fieldbook.js');
const read=file=>fs.readFileSync(path.join(__dirname,'../public',file),'utf8');
const doc=read('chris-izworski-works/index.html');
const book=doc.slice(doc.indexOf('<details id="fieldbook">'),doc.indexOf('<section aria-labelledby="featured-work">'));
const entries=[...book.matchAll(/<details class="fb-guide" id="fieldbook-([^"]+)" data-topic="([^"]+)" data-plan="([^"]+)">([\s\S]*?)<\/details>/g)];

test('The project index keeps each guide and the author’s connection in HTML',()=>{
  assert.equal(entries.length,50);
  assert.match(book,/rel="author">Chris Izworski/);
  assert.equal(new Set(entries.map(e=>e[1])).size,50);
  assert.equal(new Set(entries.map(e=>e[2])).size,8);
  assert.doesNotMatch(book,/<form|<iframe|<script/);
  const origins=new Set(),urls=new Set();
  for (const [,slug,topic,mode,html] of entries) {
    assert.ok(fields[mode],slug);
    assert.ok(book.includes('value="'+topic+'"'));
    const story=html.match(/<p class="fb-origin">(.*?)<\/p>/)[1];
    assert.match(story,/\bChris\b/);
    origins.add(story);
    const href=html.match(/class="fb-links"><a href="([^"]+)"/)[1];
    const url=new URL(href,'https://chrisizworski.com/');
    assert.match(url.origin,/^https:\/\/(?:[\w-]+\.)?chrisizworski\.com$/);
    assert.equal(url.pathname.split('/').filter(Boolean).pop()||url.hostname.split('.')[0],slug);
    urls.add(url.href);
    assert.ok(html.includes('href="#fieldbook-'+slug+'"'));
  }
  assert.equal(origins.size,50);
  assert.equal(urls.size,50);
  assert.deepEqual(new Set(entries.map(e=>e[3])),new Set(Object.keys(fields)));
});
test('Individual worksheets point to the matching entry',()=>{
  const holders=['heirloom-tomatoes-michigan','soo-locks','sunshine-skyway-bridge','great-lakes-freighter-tracking','gordie-howe-bridge-wait-time','waterfowl-freeze-line','detroit-river-freighters','duluth-canal-park','michigan-maple-sap-run','michigan-seed-libraries','michigan-cross-country-skiing','marquette-ore-dock','heirloom-peppers-michigan','great-lakes-birding'];
  for(const slug of holders){
    assert.ok(read(slug+'/index.html').includes('href="/chris-izworski-works/#fieldbook-'+slug+'"'));
    assert.ok(book.includes('id="fieldbook-'+slug+'"'));
  }
});
test('All plans use complete values, explicit time frames and the correct units',()=>{
  for(const [mode,f] of Object.entries(fields)){
    assert.doesNotMatch(solve(mode,f.examples),/Invalid|NaN|undefined|Check |Enter /);
    for(const i of f.inputs.keys()){
      const vals=f.examples.slice();
      vals[i]='';
      assert.match(solve(mode,vals),/^Enter /);
      vals[i]=f.inputs[i].type==='number'?-1:'2026-02-29';
      assert.match(solve(mode,vals),/^Check /);
    }
  }
  assert.match(solve('germ',[20,17]),/^85%/);
  assert.match(solve('germ',[20,21]),/cannot/);
  assert.match(solve('germ',[10,0]),/^0%/);
  assert.match(solve('watch',['2027-01-01T00:30',30,10,15]),/Dec 31, 2026.*11:35 PM/);
  assert.match(solve('maturity',['2028-02-28',1]),/Feb 29, 2028/);
  assert.match(solve('sow',['2027-05-24']),/Mar 29, 2027.*Apr 12, 2027/);
  assert.match(solve('age',['2027-05-02T12:00','2027-05-02T11:59']),/comes after/);
  assert.match(solve('tour',[1300,10,2]),/162\.5 miles/);
  assert.match(solve('tour',[1300,2,2]),/at least one/);
  assert.match(solve('border',[30,20,40,2]),/Route B saves 8 min/);
  assert.match(solve('border',[40,2,30,20]),/Route A saves 8 min/);
  assert.match(solve('carry',[0.5,2]),/^1.5 miles/);
  assert.match(solve('carry',[0.5,1]),/^0.5 miles/);
  assert.match(solve('overlap',fields.overlap.examples),/20 min in common/);
  assert.match(solve('overlap',fields.overlap.examples.map((x,i)=>i===2?'2027-05-24T15:20':x)),/do not overlap/);
  assert.match(solve('odds',[60,50]),/10 percentage points lower/);
  assert.doesNotMatch(read('assets/project-fieldbook.js'),/\bfetch\(|localStorage|sessionStorage|sendBeacon|\.innerHTML|XMLHttpRequest/);
});
