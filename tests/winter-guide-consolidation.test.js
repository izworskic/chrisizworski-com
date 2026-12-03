'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const path='public/michigan-winter-weekends/index.html';
const html=fs.readFileSync(path,'utf8');
const base='96d211bfa154e5340807c86ca3a965e21e756843';
const old=execFileSync('git',['show',base+':'+path],{encoding:'utf8'});
const cards=s=>[...s.matchAll(/<article class="wf-story"[^>]*>[\s\S]*?<\/article>/g)].map(m=>m[0]);
test('keep all original weekend profiles byte-for-byte',()=>assert.deepEqual(cards(html),cards(old)));
test('consolidate every source choice exactly once, with real links and qualified access',()=>{
 for(const [prefix,count,sourcePath] of [['early-snow',12,'public/michigan-first-snow-adventures/index.html'],['winter-activity',18,'public/michigan-winter-activities/index.html']]){
  const oldSource=execFileSync('git',['show',base+':'+sourcePath],{encoding:'utf8'});
  assert.equal(fs.readFileSync(sourcePath,'utf8'),oldSource,'source stays live until replacement is verified');
  const sourceCards=cards(oldSource);
  for(let i=1;i<=count;i++){
   const id=prefix+'-'+i;
   const re=new RegExp('<li id="'+id+'"[^>]*>[\\s\\S]*?<\\/li>','g');
   const matches=[...html.matchAll(re)];assert.equal(matches.length,1,id);
   const src=sourceCards[i-1].match(/data-(?:source|evidence)="([^"]+)"/)[1];
   assert.ok(matches[0][0].includes('href="'+src+'"'),id+' official source preserved');
   assert.match(matches[0][0],/href="\/(?!\/)/);
  }
 }
 assert.equal((html.match(/class="wkd-consolidated-entry"/g)||[]).length,30);
 assert.match(html,/never rely on this guide to establish safe ice/i);
});
test('one editorial journey, all canonical fragments and identity preserved',()=>{
 const nav=html.slice(html.indexOf('<nav class="ed-shell ed-chapter-nav"'),html.indexOf('<section class="ed-shell ed-destinations"'));
 for(const href of ['#explore','#winter-activities','#early-snow'])assert.ok(nav.includes('href="'+href+'"'),href);
 assert.match(html,/id="weekend-desk"/);
 assert.ok(html.indexOf('id="explore"')<html.indexOf('id="early-snow"'));
 assert.equal((html.match(/data-base="stop-\d+"/g)||[]).length,12);
 assert.doesNotMatch(html,/data-door=|data-blueprint=|wkd-ledger-grid|id="wkd-desk-form"/);
 assert.match(html,/rel="canonical" href="https:\/\/chrisizworski\.com\/michigan-winter-weekends\//);
 assert.match(html,/https:\/\/chrisizworski\.com\/#person/);
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
});
