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
test('canonical and guide identity preserved; native chapter navigation is before separate editorial sections',()=>{
 const hrefs=['#weekend-desk','#early-snow','#winter-activities','#explore'];
 const hero=html.slice(html.indexOf('<section class="wf-shell wkd-opening"'),html.indexOf('<section class="wf-shell wkd-desk"'));
 for(const href of hrefs)assert.ok(hero.includes('href="'+href+'"'),href);
 assert.ok(html.indexOf('id="weekend-desk"')<html.indexOf('class="wf-shell wkd-winter-scenes"'));
 assert.ok(html.indexOf('id="explore"')<html.indexOf('id="early-snow"'));
 assert.ok(html.indexOf('id="early-snow"')<html.indexOf('id="doors"'));
 assert.match(html,/<details class="wf-shell wkd-field-notes"/);
 assert.ok(html.indexOf('id="winter-activities"')<html.indexOf('id="doors"'));
 assert.match(html,/rel="canonical" href="https:\/\/chrisizworski\.com\/michigan-winter-weekends\//);
 assert.match(html,/https:\/\/chrisizworski\.com\/#person/);
 assert.equal((html.match(/data-door="/g)||[]).length,4);
 assert.equal((html.match(/data-blueprint="/g)||[]).length,4);
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
});
