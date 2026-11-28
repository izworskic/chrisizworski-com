import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTool} from '../scripts/lib/garden-tool-harness.mjs';
const open=(today,search='')=>loadTool('public/zone-6a-planting-calendar/index.html',{today,search});
const years=p=>{p.click('icsBtn');return [...new Set([...p.doc.downloads.at(-1).matchAll(/DTSTART;VALUE=DATE:(\d{4})/g)].map(m=>m[1]))]};
test('all dated references export into the same named planting season',()=>{
 for(const [today,year] of [['2026-05-05','2026'],['2026-07-31','2026'],['2026-11-28','2027']]){
  const p=open(today);assert.match(p.text('calendarSeason'),new RegExp(year));assert.deepEqual(years(p),[year]);
 }
});
test('custom date validates the calendar and preserves its year on export',()=>{
 const p=open('2026-11-28','?lf=2028-05-20');assert.match(p.text('cropSteps'),/Mar 25/);
 assert.match(p.text('cropBadge'),/Planning reference/);assert.deepEqual(years(p),['2028']);
 for(const bad of ['2028-04-31','2027-02-29','2028-12-20']){p.set('customLF',bad);assert.match(p.text('customFrostNote'),/Invalid/);assert.deepEqual(years(p),['2027']);}
});
test('weekly desk includes approaching sourced windows and conditional outdoor tasks',()=>{
 const p=open('2026-03-01');assert.equal(p.$('soonTitle').hidden,false);assert.match(p.text('weekSoon'),/Start indoors/);
 const warm=open('2026-06-01','?crop=green-beans');assert.match(warm.text('cropNow'),/above 60°F/);assert.match(warm.text('weekWhy'),/conditional/);
 warm.set('cropSel','Tomatoes');assert.equal(warm.text('cropBadge'),'Check outdoor conditions');
});
test('regional frost reference changes the dates and missing fall evidence stays unknown',()=>{
 const p=open('2026-04-15');const a=p.text('cropSteps');p.set('citySel','grayling');assert.notEqual(p.text('cropSteps'),a);
 p.set('citySel','adrian');assert.match(p.text('frostFacts'),/Not reported/);
});
test('shared herb crop is represented in the same timeline category',()=>{
 const p=open('2026-04-15','?crop=basil');assert.match(p.text('cropTitle'),/Basil/);assert.match(p.svgText('timeline'),/Basil/);
});
