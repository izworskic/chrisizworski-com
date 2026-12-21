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
test('effort covers the year, and work changes within a month',()=>{
 for (let month=1;month<=12;month++){
  const rows=policy.capacity.filter(r=>r.months.includes(month));
  assert.equal(rows.length,1);
  const weights=Object.values(rows[0].shares);
  assert.ok(weights.every(n=>Number.isInteger(n)&&n>=0));
  assert.equal(weights.reduce((a,b)=>a+b,0),100);
 }
 for(const [d,expected,id] of [['2026-12-15',[40,30,15,5,0,0,10],'G-118'],
  ['2027-01-31',[40,30,15,5,0,0,10],'G-007'], ['2027-02-01',[20,35,25,15,0,0,5],'G-119'],
  ['2027-03-01',[5,25,35,30,0,0,5],'G-122'],['2027-04-30',[5,25,35,30,0,0,5],'G-122']]){
  const r=calendar(d);
  assert.deepEqual(Object.values(r.capacity),expected);
  assert.equal(r.firstResearch,id);
 }
 for(const [date,work] of [['02-11','G-120'],['05-01','G-130'],['05-11','G-127'],
  ['06-17','G-127'],['06-18','G-126'],['07-30','G-126'],['08-01','G-128'],
  ['09-14','G-128'],['10-21','G-128'],['10-22','G-129'],['11-01','G-131'],['11-15','G-118']])
  assert.equal(calendar('2027-'+date).firstResearch,work,date);
 assert.equal(detroitDay(Date.parse('2027-02-01T04:00Z')),'2027-01-31');
});
test('a rolling seven-day review preserves live work and next-season preparation',()=>{
 const ahead=calendar('2027-08-01').weekly;
 assert.equal(ahead.current,'G-126');
 assert.equal(ahead.prepare,'G-128');
 assert.ok(ahead.finish.includes('G-128'));
 assert.ok(calendar('2027-06-10').weekly.startNow.includes('G-128'));
 assert.ok(calendar('2027-09-13').weekly.startNow.includes('G-118'));
 assert.ok(calendar('2027-08-26').weekly.starts.includes('G-128'));
 assert.ok(calendar('2027-10-16').weekly.focusChanges.includes('G-129'));
 assert.ok(calendar('2027-11-05').weekly.ends.includes('G-128'));
 assert.ok(calendar('2027-10-28').weekly.maintenanceOnly.includes('G-128'));
 const shipped=open.replace(/^(\| G-128 .+)agent \| open/m,'$1agent | shipped');
 const r=calendar('2027-08-26',{},shipped);
 assert.ok(r.weekly.revisit.includes('G-128'));
 assert.ok(!r.shortlist.some(w=>w.id==='G-128'));
 assert.equal(calendar('2027-12-29').weekly.nextReview,'2028-01-05');
 assert.equal(calendar('2028-02-29').weekly.nextReview,'2028-03-07');
 assert.equal(calendar('2027-03-12').weekly.through,'2027-03-18');
});
test('every day has a current decision across a regular and a leap year with an open queue',()=>{
 const seen=new Set();
 for (let t=Date.parse('2027-01-01'); t<Date.parse('2029-01-01'); t+=86400000) {
  const day=new Date(t).toISOString().slice(0,10);
  const plan=calendar(day);
  assert.ok(plan.firstResearch && plan.weekly.current,day);
  for(const w of plan.shortlist){
   assert.ok(w.startsInDays<=90 && w.activeDays[3]>0);
   if(w.inFocus)seen.add(w.id);
  }
 }
 for(const w of policy.work.filter(w=>w.focusWindow))assert.ok(seen.has(w.id),w.id);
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
