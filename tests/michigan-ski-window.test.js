'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fetchOfficial,SOURCES}=require('../lib/michigan-ski/official-reports');
const {evaluate}=require('../public/assets/michigan-ski-window');
const {impact}=require('./platform/contracts.cjs');
const {at,bulletin,cell,report}=require('./platform/lift-cases.cjs');
const now=at('19:30');

test('December 21 introduction allows the named shift but cannot override exceptions',async()=>{
  const checked=Date.parse('2026-12-21T11:44:30Z');
  const html=bulletin.replace('12/20/26','12/21/26');
  const intro='We are open for skiing and riding!';
  const read=(prefix,body=html)=>report(body.replace('The Green',prefix+'\n\nThe Green'),checked);
  for(const prefix of ['More terrain is open today!',intro]){
    const official=await read(prefix);
    assert.equal(evaluate(official,checked,{arrival:'14:30'}).available,120);
    assert.equal(evaluate(official,checked,{arrival:'14:31'}).available,119);
  }
  for(const prefix of ['Wind hold. '+intro,intro+' Delayed opening.',intro+' Tomorrow:',intro+' '+intro])
    assert.equal(evaluate(await read(prefix),checked).status,'unknown');
  for(const body of [bulletin,html.replace('open-icon','closed-icon'),html.replace('p.m.','p.m. Now on hold.'),
    html.replace('p.m.','p.m. 10 a.m. to 2 p.m.')])
    assert.equal(evaluate(await read(intro,body),checked).status,'unknown');
});

test('a matching day, chairs and table are mandatory even with a dated count',async()=>{
  for(const html of [
    bulletin.replace('12/20','12/19'),bulletin.replace('12/20','12/21'),
    bulletin.replace('open-icon','closed-icon'),bulletin.replace('>4<','>0<'),
    bulletin+cell('Comments:','Extra hours'),bulletin+cell('Date:','12/20/26'),
    bulletin.replace('Delayed Opening','Open'),bulletin.replace('>2<','>3<'),
    bulletin.replace('4:30','4:76'),bulletin.replace('9 a.m.','9 p.m.'),
    bulletin.replace('p.m.','p.m. Update, both are down.'),bulletin.replace('p.m.','p.m. 2 to 3 p.m.'),
    '<!--'+bulletin+'-->',bulletin.replace('p.m.','p.m. No skiing today.'),
    bulletin.replace('p.m.','p.m. On hold for wind.'),
    bulletin.replace('Green and Purple Chairlifts will run from 9 a.m. to 4:30 p.m.',
      'Purple opens at noon. Green opens tomorrow at 9 a.m.'),
    bulletin.replace('Purple Lift','Red Lift')
  ])assert.equal(evaluate(await report(html),now).status,'unknown',html);
  const zero=await report(bulletin.replace('>2<','>0<'));
  assert.equal(evaluate(zero,now).status,'zero');
  assert.equal(evaluate(await report(bulletin.replace('p.m.','p.m. Trivia starts at 2 p.m.')),now).status,'fits');
});

test('changed hours, daylight, the personal deadline and the live clock are independent limits',async()=>{
  const source=await report(), original=structuredClone(source);
  const before=at('12:50');
  const morning=evaluate(await report(bulletin,before),before);
  assert.equal(morning.startMs,at('14:00'));
  assert.equal(morning.available,450);
  assert.equal(evaluate(await report(bulletin.replace('4:30','4:00')),now).available,90);
  const late=evaluate(await report(bulletin.replace('4:30','8:30')),now);
  assert.equal(late.limit,'daylight');
  assert.ok(late.endMs>at('21:30')&&late.endMs<at('22:30'));
  assert.equal(evaluate(source,now,{home:'17:30',travel:'60'}).latestMs,now);
  const back=evaluate(source,now,{home:'17:30',travel:'61'});
  assert.deepEqual([back.status,back.available,back.limit],['short',119,'return']);
  assert.equal(evaluate(source,now,{arrival:'14:31',goal:90}).status,'fits');
  assert.equal(evaluate(source,now,{arrival:'16:31'}).available,0);
  assert.equal(evaluate(source,now,{arrival:'12:00'}).available,120);
  assert.equal(evaluate(source,now+1).available,119);
  for(const plan of [{arrival:'24:00'},{goal:0},{home:'16:00'},{travel:'0'},
    {home:'17:15',travel:'-1'},{home:'17:15',travel:'1.5'}])
    assert.equal(evaluate(source,now,plan).status,'input');
  assert.deepEqual(source,original);
});

test('elapsed, expired, midnight, unsupported versions and corrupt bounds never revive the plan',async()=>{
  const last=await report(bulletin,at('21:15'));
  assert.equal(evaluate(last,at('21:30')).status,'elapsed');
  assert.equal(evaluate(await report(bulletin,at('22:00')),at('22:05')).status,'elapsed');
  const night=await report(bulletin,Date.parse('2026-12-21T04:50Z'));
  assert.equal(evaluate(night,Date.parse('2026-12-21T05:00Z')).status,'expired');
  const source=await report();
  assert.equal(evaluate(source,at('20:20'),{invalid:true}).status,'expired');
  assert.equal(evaluate(source,at('19:19')).status,'unknown');
  for(const patch of [{version:2},{expiresMs:at('21:20')},{startMs:at('08:00')},
    {endMs:at('23:00')},{endMs:null},{date:'2026-12-19'}])
    assert.equal(evaluate({...source,liftWindow:{...source.liftWindow,...patch}},now).status,'unknown');
  assert.equal(evaluate({...source,url:SOURCES['caberfae-peaks'].url},now).status,'unknown');
});

test('one response per source, no personal data, redirects and disable switch preserve the count',async t=>{
  const old=process.env.SKI_LIFT_WINDOW_DISABLED;
  t.after(()=>{if(old===undefined)delete process.env.SKI_LIFT_WINDOW_DISABLED;else process.env.SKI_LIFT_WINDOW_DISABLED=old;});
  let requests=0;
  const read=slug=>fetchOfficial(slug,async url=>{requests++;return {ok:true,url,text:()=>bulletin};},now);
  const result=await read('nubs-nob');
  assert.equal(result.liftWindow.status,'published');
  assert.equal(requests,1);
  assert.doesNotMatch(JSON.stringify(result),/conditions-cell|arrival|returnMinutes|travel|home|goal/);
  assert.equal((await read('caberfae-peaks')).liftWindow,undefined);
  const redirect=await fetchOfficial('nubs-nob',async()=>({ok:true,url:'https://example.org/',text:()=>bulletin}),now);
  assert.equal(redirect.liftWindow,undefined);
  process.env.SKI_LIFT_WINDOW_DISABLED='1';
  const disabled=await read('nubs-nob');
  assert.equal(disabled.status,'OPEN_PER_OPERATOR');
  assert.equal(disabled.liftWindow,undefined);
  assert.equal(evaluate(disabled,now).status,'unknown');
  assert.deepEqual(impact('lib/michigan-ski/lift-window.js').pages,['michigan-ski-hills/nubs-nob']);
  assert.ok(impact('public/assets/daylight-core.js').affected.includes('ski-visit@1'));
});
