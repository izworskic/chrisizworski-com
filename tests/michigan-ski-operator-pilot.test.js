'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {parse,classifyParsed}=require('../lib/michigan-ski/official-reports');
const renderSource=fs.readFileSync('public/assets/michigan-ski.js','utf8');
function load(){
 const ctx={document:{querySelector:()=>({getAttribute:()=>null}),getElementById:()=>null,
  querySelectorAll:()=>[],documentElement:{classList:{add(){}}},addEventListener(){},readyState:'loading'},
  window:{addEventListener(){}}};
 vm.runInNewContext(renderSource.replace(/\}\)\(\);\s*$/, 'globalThis.pilot=pilotFields;globalThis.expire=expireOperatorReports;})();'),ctx);
 return ctx;
}
const fixture={official:{reportUpdatedAt:'2026-12-03',status:'OPEN_PER_OPERATOR',lifts:{open:2,total:5},trails:{open:4,total:27}},driveMinutes:{detroit:210,grandRapids:80},adultDayPrice2026:{sat:80,sun:70}};
test('operator comparison uses explicit observed counts and selected drive origin',()=>{
 const {pilot}=load();
 assert.equal(pilot(fixture,'detroit').counts,'2 of 5 lifts · 4 of 27 runs');
 assert.match(pilot(fixture,'grandRapids').trip,/Grand Rapids: 1h 20m.*Published adult ticket/);
 assert.match(pilot(fixture,'detroit').date,/date only; time not published/);
 assert.equal(pilot({...fixture,official:{...fixture.official,trails:null}},'detroit').counts,'2 of 5 lifts · Runs not verified');
});
test('expired and unavailable data do not populate current counts',()=>{
 const {pilot,expire}=load();
 const stale=JSON.parse(JSON.stringify(fixture));
 assert.equal(expire({resorts:[stale]},Date.parse('2026-12-05T00:00:00Z')),true);
 assert.equal(pilot(stale,'detroit').counts,'No current counts verified');
 assert.match(pilot(stale,'detroit').date,/Operator report/);
 assert.equal(pilot(null,'detroit').counts,'No current counts verified');
 assert.equal(pilot(null,'detroit').trip,'');
 for(const status of ['UNVERIFIED','NOT_CONNECTED'])assert.equal(pilot({...fixture,official:{...fixture.official,status}},'detroit').counts,'No current counts verified');
 const closed={...fixture,official:{...fixture.official,status:'CLOSED_PER_OPERATOR',lifts:{open:0,total:5},trails:{open:0,total:27}}};
 assert.match(pilot(closed,'detroit').counts,/^0 of 5 lifts · 0 of 27 runs$/);
});
test('Caberfae report data survive common CMS punctuation encodings without inventing timestamps',()=>{
 const html='<h2>Daily resort conditions</h2><p>Today&#x2019;s Date: DECEMBER 1, 2026</p><p>LIFTS OPEN &ndash; 0/5 | SLOPES OPEN &#8212; 0/27</p>';
 const x=parse('caberfae-peaks',html);
 assert.equal(x.reportUpdatedAt,'2026-12-01');
 assert.deepEqual(x.lifts,{open:0,total:5});
 assert.deepEqual(x.trails,{open:0,total:27});
 assert.equal(classifyParsed(x,Date.parse('2026-12-01T12:00:00Z')).status,'CLOSED_PER_OPERATOR');
 assert.equal(classifyParsed(x,Date.parse('2026-12-03T00:00:00Z')).status,'STALE_REPORT');
});
test('generated pilot keeps static fallback and precedes the weather shortlist',()=>{
 const g=fs.readFileSync('scripts/generate-michigan-ski-pages.mjs','utf8');
 assert.match(g,/\['caberfae-peaks','nubs-nob','ski-brule'\]/);
 assert.match(g,/Report not verified here yet/);
 assert.match(g,/esc\(SOURCES\[slug\].url\)/);
 assert.ok(g.indexOf(' operatorPilot()+')<g.indexOf('id="ski-decision"'));
});
