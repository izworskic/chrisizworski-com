'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const js=fs.readFileSync(path.join(root,'public/assets/michigan-snow-totals.js'),'utf8');
const html=fs.readFileSync(path.join(root,'public/michigan-snow-totals/index.html'),'utf8');
const start=js.indexOf('  function seasonFirstAnswer('),end=js.indexOf('  function renderSeason()',start);
assert.ok(start>=0&&end>start);
const answer=vm.runInNewContext(js.slice(start,end)+'\nseasonFirstAnswer');
const station=(extra={})=>({name:'Herman',total:8,first:{date:'2026-10-14',inches:1.2},...extra});
const packet=(stations,extra={})=>({ok:true,season:{start:'2026-07-01',through:'2026-12-01',stations,...extra}});
test('dated positive station proof answers seasonal intent without claiming statewide first',()=>{
 const text=answer(packet([station(),station({name:'Earlier',first:{date:'2026-10-12',inches:0.4}})]),true);
 assert.match(text,/^Yes\. Earlier reported 0\.4 in\. on Oct 12, 2026/);
 assert.match(text,/earliest measurable snow in the available station records through Dec 1, 2026/);
 assert.doesNotMatch(text,/first snow (?:in|anywhere in) Michigan/);
});
test('partial, empty, zero and malformed records never prove statewide no snow',()=>{
 for(const p of [packet([]),packet([station({total:0,first:null,missing:50})]),packet([station({total:0,first:null,missing:0})]),packet([null]),packet([station({first:{date:'2026-02-30',inches:1}})]),packet([station({first:{date:'2026-12-02',inches:1}})]),packet([station({total:0.2,first:{date:'2026-10-14',inches:1}})])]){
  const t=answer(p,true);assert.doesNotMatch(t,/^Yes\.|^No measurable snow/);assert.match(t,/unavailable|not established/);
 }
});
test('expired or failed packet cannot display positive evidence',()=>{
 assert.match(answer(packet([station()]),false),/unavailable or outdated/);assert.match(answer({...packet([station()]),ok:false},true),/unavailable/);assert.match(answer(null,true),/unavailable/);
});
test('first answer is static fallback with existing freshness and error handling',()=>{
 assert.match(html,/Has it snowed in Michigan yet this season\?/);
 assert.ok(html.indexOf('id="seasonFirstAnswer"')<html.indexOf('id="season-title"'));
 assert.match(html,/href="#season"/);assert.match(html,/id="seasonFirstAnswer" class="summary" aria-live="polite"/);
 assert.match(js,/seasonFirstAnswer\(s, !seasonExpired && seasonIsFresh\(s\)\)/);
 assert.match(js,/\$\('seasonFirstAnswer'\)\.textContent = 'Current-season station data did not load\.'/);
 assert.doesNotMatch(js,/No measurable snow yet this season<\/strong> at any/);
 assert.equal((js.match(/fetch\('\/api\/michigan-snow-totals\?view=season'/g)||[]).length,1);
});
