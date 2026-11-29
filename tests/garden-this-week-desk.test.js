'use strict';
// /michigan-gardening/ this-week desk: search, this month's garden jobs and starred
// garden tools sit under the title, then the questions, then the photo welcome.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'public/michigan-gardening/index.html'),'utf8');
const hub=fs.readFileSync(path.join(root,'public/assets/garden-tools/garden-hub.js'),'utf8');

test('desk order: title, search, month jobs, starred tools, questions, welcome, planner, suite',()=>{
  const at=m=>{const i=html.indexOf(m);assert.ok(i>0,`missing ${m}`);return i;};
  const order=['<h1>','<div class="garden-desk">','id="garden-find-wrap"','<section class="garden-month" data-garden-month','<section class="starred-tools" data-tool-stars',
    'id="garden-questions"','<section class="garden-welcome"','id="plant-now"','id="gardening-tools-suite"'].map(at);
  assert.deepEqual(order,[...order].sort((a,b)=>a-b));
});

test('the search box is no longer inside the questions section',()=>{
  const door=html.slice(html.indexOf('id="garden-questions"'),html.indexOf('<section class="garden-welcome"'));
  assert.doesNotMatch(door,/id="garden-find"/);
});

test('month jobs come from the planner list and stay hidden without it',()=>{
  assert.match(html,/<section class="garden-month" data-garden-month[^>]* hidden>/);
  assert.match(html,/<ul id="pnJobs">/);
  assert.match(hub,/#pnJobs li\[data-months\]/);
  assert.match(hub,/timeZone:'America\/Detroit'/);
});

test('garden guide cards are starred by link, saved locally',()=>{
  assert.match(html,/data-cards="article\.guide-card" data-title="h3 a" data-id="href"/);
  assert.match(html,/<script defer src="\/assets\/tool-stars\.js\?v=\w+"><\/script>/);
  const js=fs.readFileSync(path.join(root,'public/assets/tool-stars.js'),'utf8');
  assert.match(js,/section\.dataset\.id==='href'/);
});

// Run the real garden-hub.js month box against a small DOM for a given month.
function monthBox(month){
  const vm=require('node:vm');
  const jobs=[...html.slice(html.indexOf('<ul id="pnJobs">'),html.indexOf('</ul>',html.indexOf('<ul id="pnJobs">'))).matchAll(/<li data-months="([^"]+)">([\s\S]*?)<\/li>/g)]
    .map(m=>({months:m[1],text:m[2].replace(/<[^>]+>/g,'')}));
  const shown=[];const h2={textContent:''};const box={hidden:true,querySelector:s=>s==='h2'?h2:list};
  const list={appendChild:i=>shown.push(i.text)};
  const lis=jobs.map(j=>({text:j.text,getAttribute:()=>j.months,cloneNode(){return{text:j.text,removeAttribute(){}}}}));
  const document={getElementById:()=>null,querySelector:s=>s==='[data-garden-month]'?box:null,querySelectorAll:s=>s.startsWith('#pnJobs')?lis:[]};
  const when=new Date(Date.UTC(2027,month-1,15,17));
  class FixedDate extends Date{constructor(...a){super(...(a.length?a:[when.getTime()]))}}
  vm.runInNewContext(hub,{document,window:{addEventListener(){}},location:{hash:''},Date:FixedDate,Intl,Number,String,Array});
  return {shown,heading:h2.textContent,hidden:box.hidden};
}

test('every month of the year has garden jobs, including December through February',()=>{
  for(let m=1;m<=12;m++){
    const r=monthBox(m);
    assert.equal(r.hidden,false,`month ${m} box stays hidden`);
    assert.ok(r.shown.length>=1&&r.shown.length<=5,`month ${m} shows ${r.shown.length}`);
  }
  assert.match(monthBox(12).shown.join('|'),/heirloom varieties/);
  assert.match(monthBox(1).heading,/Garden jobs for January/);
  assert.doesNotMatch(monthBox(1).shown.join('|'),/garlic|bulbs|cover my plants/);
});

test('the planner job sorter understands ranges that wrap past December',()=>{
  const at=html.indexOf("var ul=el('pnJobs')");assert.ok(at>0);
  const src=html.slice(at,html.indexOf('ul.replaceChildren',at));
  assert.match(src,/mo>=a\[0\]\|\|mo<=b/);
});
