import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import program from '../scripts/michigan-outdoor-program.cjs';
import pilot from '../scripts/benchmark-munising-pair.cjs';
import {matchLots,returnPlan,nearbyReport,reportAdvice} from '../public/assets/munising-trails.mjs';

const ids=(...args)=>matchLots(...args).map(x=>x.id);
const when=Date.parse('2026-12-18T15:30:00Z');
const point={lat:46.41,lon:-86.64};
const catalog=[{...point,id:'snowshoe-stop-1'}];
const snow={...point,measured:true,inches:3.2,place:'Test station',reportedAt:'2026-12-18T14:00:00Z'};
const packet={generatedAt:'2026-12-18T15:00:00Z',ok:true,reports:[snow]};
const get=p=>nearbyReport(catalog,'snowshoe-stop-1',p,when);

test('outdoor portfolio resolves against both current registries and rejects drift',()=>{
  const db=program.load();
  assert.ok(program.validate(db)>=24);
  const item=JSON.parse(program.main(['--show','munising-pair']));
  assert.ok(item.sources.includes('iem-lsr'));
  assert.ok(item.tools.every(t=>t.startsWith('https://')));
  db.decisions[0].sources.push('invented-source');
  assert.throws(()=>program.validate(db),/invented-source/);
});
test('the season calendar includes 60 and 90 days ahead and can resume or pause a pilot',()=>{
  const db=program.load();
  assert.deepEqual(program.seasons('2026-12-18'),{now:'Winter',prepare:['Winter','Spring']});
  assert.throws(()=>program.seasons('2026-02-29'));
  assert.equal(program.seasons('2027-07-04').now,'Summer');
  const [a,b]=db.queue;
  db.queue=[{...a,state:'pilot'},{...b,state:'repair'}];
  assert.equal(program.plan(db,'2026-12-18').items[0].id,a.id);
  db.queue[0].state='monitor';
  const result=program.plan(db,'2026-12-18');
  assert.equal(result.items[0].id,b.id);
  assert.equal(result.followUp[0].id,a.id);
  db.queue[1].state='hold';
  assert.deepEqual(program.plan(db,'2026-12-18').items,[]);
});
test('ski technique and partner activity change the lot independently',()=>{
  assert.deepEqual(ids('classic','shoe'),['east','lodge']);
  assert.deepEqual(ids('skate','shoe'),['lodge']);
  for(const style of ['classic','skate']) assert.deepEqual(ids(style,'bike'),['upper']);
  assert.deepEqual(ids('unknown','bike'),[]);
  assert.deepEqual(ids('classic','walk'),[]);
});
test('exclude only ruled-out lots and do not substitute another lot at the same system',()=>{
  assert.deepEqual(ids('classic','shoe',['east']),['lodge']);
  assert.deepEqual(ids('skate','shoe',['lodge']),[]);
  assert.deepEqual(ids('classic','bike',['upper']),[]);
  assert.deepEqual(ids('classic','shoe',['east','lodge']),[]);
});
test('both parties must return, with no double counting or overnight rollover',()=>{
  const a=returnPlan('10:00','12:00',70,95);
  assert.deepEqual(a.returns,[670,695]);
  assert.equal(a.slack,25);
  assert.equal(returnPlan('10:00','11:30',95,70).slack,-5);
  assert.equal(returnPlan('10:00','11:35',95,95).slack,0);
  for(const args of [['10:00','',70,95],['10:00','09:59',30,20],['22:00','23:59',120,20],
    ['25:00','26:00',60,30],['00:00','01:00',NaN,60],['10:00','12:00',0,95],['10:00','12:00',30.3,95]])
    assert.ok(returnPlan(...args).issue);
});
test('measured snowfall is distinct from depth, zero, unknown and an unavailable feed',()=>{
  assert.equal(get(packet).amount,3.2);
  assert.equal(get({...packet,reports:[{...snow,inches:0}]}).amount,0);
  assert.equal(nearbyReport(catalog,'xc-valleyspur',packet,when),null);
  for(const v of [null,{...packet,ok:false},{...packet,generatedAt:'2026-12-18T12:30:00Z'},
    {...packet,generatedAt:'2026-12-18T16:00:00Z'}]) assert.equal(get(v),null);
  for(const patch of [{measured:false},{lat:45},{place:''},{inches:-1},
    {reportedAt:'2026-12-18T15:31:00Z'},{reportedAt:'2026-12-17T15:30:00Z'}])
    assert.equal(get({...packet,reports:[{...snow,...patch}]}),null);
});
test('use the most recent eligible report within twenty miles, independent of source order',()=>{
  const later={...snow,lat:46.49,place:'Later',reportedAt:'2026-12-18T14:15:00Z'};
  assert.equal(get({...packet,reports:[snow,later]}).name,'Later');
  assert.equal(get({...packet,reports:[later,snow]}).name,'Later');
});
test('compare Eastern calendar dates and never infer when snow actually fell',()=>{
  assert.match(reportAdvice('2026-12-17',get(packet),when),/dated later/);
  assert.match(reportAdvice('2026-12-18',get(packet),when),/order is unknown/);
  assert.match(reportAdvice('2026-12-17',null,when),/predates today/);
  assert.match(reportAdvice('2026-12-20',null,when),/Check the date/);
  assert.match(reportAdvice('2026-02-30',null,when),/Check the date/);
  assert.match(reportAdvice('2026-12-17',{time:'2026-12-18T02:00:00Z'},when),/order is unknown/);
});
test('the pilot uses the existing area points and preserves no-script guidance',()=>{
  const list=JSON.parse(readFileSync('public/assets/winter-trip-catalog.json','utf8'));
  for(const key of ['snowshoe-stop-1','xc-valleyspur'])assert.ok(list.find(p=>p.id===key));
  const html=readFileSync('public/michigan-winter-trails/index.html','utf8');
  assert.match(html,/id="mp-static"[\s\S]*E\. City Limits Road/);
  assert.match(html,/id="mp-form" hidden/);
  assert.match(html,/src="\/assets\/munising-trails.mjs"/);
});
test('compare against the operator answers including deferrals and reversals',async()=>{
  const result=await pilot.benchmark();
  assert.deepEqual(result.errors,[]);
  assert.equal(result.result,'GAIN_ON_CASES');
});
