import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTool } from '../scripts/lib/garden-tool-harness.mjs';
const f='public/when-to-plant-tomatoes-michigan/index.html';
const open=(q)=>loadTool(f,{today:'2027-05-25',search:'?station=bay-city&date=2027-05-25'+q});
test('tomato decision refuses impossible readings, accepts only valid warm evidence',()=>{
 for(const q of ['&soil=999&low=999','&soil=19&low=55','&soil=65&low=91']) assert.equal(open(q).text('tBadge'),'Check your inputs');
 assert.equal(open('&soil=65&low=55').text('tBadge'),'Plant today');
 assert.equal(open('&soil=65&low=50').text('tBadge'),'Getting close');
 assert.equal(open('&soil=65').text('tBadge'),'In the window');
 const p=open('&soil=999&low=55');p.set('tSoil','65','input');assert.equal(p.text('tBadge'),'Plant today');
});
test('tomato calendar refuses impossible dates and historical risk is bounded by published evidence',()=>{
 const p=loadTool(f,{today:'2027-05-25',search:'?station=bay-city&date=2027-02-31&soil=65&low=55'});
 assert.equal(p.text('tBadge'),'Check your inputs');assert.doesNotMatch(p.doc.replaced.at(-1),/date=/);
 p.set('tDate','2027-05-25');assert.equal(p.text('tBadge'),'Plant today');
 assert.match(p.text('tSteps'),/exact risk not reported/);assert.match(p.text('tSteps'),/does not establish zero risk/);
 const missing=loadTool(f,{today:'2027-08-01',search:'?station=adrian&date=2027-08-01'});
 assert.equal(missing.text('tBadge'),'Fall reference not reported');
});
