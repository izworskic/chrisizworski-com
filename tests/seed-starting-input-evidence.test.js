import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTool } from '../scripts/lib/garden-tool-harness.mjs';
const f='public/seed-starting-guide/index.html';
test('seed calendar rejects malformed shared inputs and distinguishes illustrative dates',()=>{
 const p=loadTool(f,{search:'?zone=constructor&tab=constructor&lf=2027-02-31'});
 assert.match(p.text('ssDateNote'),/Invalid frost date/);
 assert.match(p.text('ssFacts'),/illustrative/);
 assert.match(p.text('tableArea'),/Tomatoes/);
 assert.match(p.doc.replaced.at(-1),/zone=6a/);
 assert.doesNotMatch(p.doc.replaced.at(-1),/lf=|constructor/);
 p.set('ssLF','2027-05-16');assert.match(p.text('ssTitle'),/May 16/);
 assert.match(p.text('ssFacts'),/Not calculated from a custom spring date alone/);
 assert.match(p.doc.replaced.at(-1),/lf=2027-05-16/);
 const leap=loadTool(f,{search:'?zone=6a&lf=2028-02-29'});
 assert.equal(leap.$('ssLF').value,'2028-02-29');
});
