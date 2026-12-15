'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {calendar:plan,detroitDay}=require('../scripts/growth-next.cjs');
const policy=require('../benchmarks/seasonal-investment.json');
const registry=require('../benchmarks/tool-network-registry.json');
const protectedFiles=require('../benchmarks/name-serp-protection.json').protectedPaths.map(r=>r.path);
const queue=fs.readFileSync(require.resolve('../docs/GROWTH_QUEUE.md'),'utf8');
// Workflow changes should not break calendar simulations when real items ship.
const open=policy.work.map(w=>'| '+w.id+' | test | paths | task | agent | open | | |').join('\n');
const calendar=(date,spent,source=open)=>plan(date,spent,source);

test('calendar funds existing registered tools only, with one row per decision',()=>{
 const all=policy.work.map(w=>w.id);
 assert.equal(all.length,new Set(all).size);
 for(const w of policy.work){
  const row=queue.split('\n').find(s=>s.startsWith('| '+w.id+' |'));
  assert.ok(row && w.area in policy.capacity[0].shares);
  for(const day of [w.start,w.end])assert.equal(new Date('2027-'+day).toISOString().slice(5,10),day);
  for(const path of w.paths){
   assert.ok(registry.tools.some(t=>t.canonical==='https://chrisizworski.com'+path));
   assert.ok(row.includes('`'+path+'`') && !protectedFiles.includes('public'+path+'index.html'));
  }
 }
});
test('time mix shifts from winter to garden to spring shipping without inventing summer targets',()=>{
 for(const [d,expected,id] of [['2026-12-15',[40,30,15,5,10],'G-118'],['2027-01-31',[40,30,15,5,10],'G-118'],
  ['2027-02-01',[20,35,25,15,5],'G-119'],['2027-03-01',[5,25,35,30,5],'G-122'],['2027-04-30',[5,25,35,30,5],'G-122']]){
  const r=calendar(d);
  assert.deepEqual(Object.values(r.capacity),expected);
  assert.equal(r.firstResearch,id);
 }
 assert.equal(calendar('2027-05-01').capacity,null);
 assert.equal(calendar('2027-05-01').firstResearch,null);
 assert.equal(detroitDay(Date.parse('2027-02-01T04:00Z')),'2027-01-31');
});
test('90-day preparation includes the first target day, respects actual effort and skips claims',()=>{
 const get=date=>calendar(date).shortlist.find(w=>w.id==='G-122');
 assert.equal(get('2026-11-30'),undefined);
 assert.equal(get('2026-12-01').startsInDays,90);
 assert.deepEqual(get('2026-12-15').activeDays,[0,0,14,104]);
 assert.equal(get('2027-03-01').stage,'in season');
 assert.equal(calendar('2026-12-15',{winter:2}).firstResearch,'G-119');
 const boats=d=>calendar(d).shortlist.filter(w=>w.area==='freighters').map(w=>w.id);
 assert.deepEqual(boats('2027-01-31'),['G-121','G-122']);
 assert.deepEqual(boats('2027-02-01'),['G-122','G-121']);
 const blocked=open.replace(/^(\| G-118 .+)agent \| open/m,'$1agent | claimed');
 assert.equal(calendar('2026-12-15',{},blocked).firstResearch,'G-007');
 assert.equal(calendar('2026-12-15',{},open.replaceAll('| open |','| shipped |')).firstResearch,null);
 for(const bad of [null,[],{winter:-1},{garden:Infinity},{clicks:9},{winter:'1'}])
  assert.throws(()=>calendar('2026-12-15',bad));
 assert.throws(()=>calendar('2027-02-29'));
});
