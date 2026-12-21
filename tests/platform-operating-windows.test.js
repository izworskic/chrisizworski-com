'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ski=require('../lib/michigan-ski/official-reports');
const solar=require('../public/assets/daylight-core');
const pilot=import('./platform/operating-windows.mjs');
const minute=60000;
const summer='2026-06-21';
const sunset=Math.floor(solar.riseSet(summer,48.591016,-86.290157,'America/Toronto').set);
const at=hm=>Date.parse('2026-12-20T'+hm+'Z');
const stamp=ms=>new Date(ms).toISOString();
const query=(remaining=120)=>({
  nowMs:sunset-remaining*minute,arrivalMs:sunset-remaining*minute,returnByMs:sunset+20*minute,
  returnMinutes:20,preferences:{minutes:120,effort:'moderate',vibe:'coast'}
});
const entry=req=>({date:summer,basis:'simulation',scope:'hattie-cove-road',state:'ranges',
  checkedMs:req.nowMs,ranges:[{startMs:req.nowMs,endMs:req.returnByMs}]});
async function fixture(req,changes={}) {
  const {SOURCES,DAY_HIKES}=await import('../lib/pukaskwa/trail-registry.mjs');
  const {contentFingerprint}=await import('../lib/pukaskwa/condition-monitor.mjs');
  const checkedAt=stamp(req.nowMs-2*minute);
  const names=['Hattie Cove Parking Lot',...DAY_HIKES.map(t=>t.sourceName).filter(Boolean)];
  const snapshot={park:'pukaskwa',sourceUrl:SOURCES.conditions,retrievedAt:checkedAt,
    sourceRecords:names.map(name=>({name,status:'open',issuedOn:summer,...changes[name]}))};
  return {park:'pukaskwa',schemaVersion:1,health:'ok',consecutiveFailures:0,checkedAt,
    lastSuccessAt:checkedAt,snapshot,fingerprint:contentFingerprint(snapshot)};
}

test('Pukaskwa uses the same eight itineraries, verified parking, trail status, daylight and return margin',async t=>{
  t.mock.method(global,'fetch',()=>{throw Error('No online requests');});
  const {pukaskwa}=await pilot;
  const page=fs.readFileSync(path.join(__dirname,'../public/pukaskwa-national-park/index.html'),'utf8');
  assert.ok(page.includes('48.591016%2C-86.290157'));
  const {DAY_HIKES}=await import('../lib/pukaskwa/trail-registry.mjs');
  assert.equal(DAY_HIKES.length,8);
  for(const remaining of [120,95,94,85,80,79]) {
    const req=query(remaining), feed=await fixture(req);
    const input=structuredClone(feed);
    const result=pukaskwa(req,feed,entry(req));
    assert.equal(result.browse[0],'southern-headland');
    assert.equal(result.id,remaining>=95?'southern-headland':remaining>=80?'manito-miikana':'boardwalk-beach');
    assert.equal(result.windows[0].endMs,Math.min(sunset,req.arrivalMs+120*minute));
    assert.deepEqual(feed,input);
  }
  const req=query(85);
  const closed=await fixture(req,{'Manito Miikana Trail':{status:'closed'}});
  assert.equal(pukaskwa(req,closed,entry(req)).id,'beach');
  const fresh=await fixture(req);
  const shortened={...req,returnByMs:req.arrivalMs+79*minute};
  assert.equal(pukaskwa(shortened,fresh,entry(req)).id,'boardwalk-beach');
  assert.equal(pukaskwa(req,fresh,{...entry(req),ranges:[
    {startMs:req.nowMs,endMs:req.nowMs+44*minute},
    {startMs:req.nowMs+45*minute,endMs:req.returnByMs}
  ]}).id,undefined);
});

test('Pukaskwa retains browsing when access is unknown and never treats office hours as road access',async()=>{
  const {pukaskwa}=await pilot;
  const req=query(), feed=await fixture(req);
  for (const road of [null,{...entry(req),scope:'kiosk'},{...entry(req),scope:'visitor-centre'},
    {...entry(req),date:'2026-06-22'},{...entry(req),checkedMs:req.nowMs-60*minute},
    {...entry(req),checkedMs:req.nowMs+1},{...entry(req),ranges:[]}]) {
    const r=pukaskwa(req,feed,road);
    assert.equal(r.status,'unknown');
    assert.ok(r.browse.includes('southern-headland'));
    assert.equal(r.id,undefined);
  }
  for(const issuedOn of [null,'2026-06-13','2026-06-22','2026-02-30']) {
    const old=await fixture(req,{'Hattie Cove Parking Lot':{issuedOn}});
    assert.equal(pukaskwa(req,old,entry(req)).reason,'parking');
  }
  const closed=await fixture(req,{'Hattie Cove Parking Lot':{status:'closed'}});
  assert.equal(pukaskwa(req,closed,entry(req)).status,'closed');
  assert.equal(pukaskwa(req,feed,{...entry(req),state:'closed'}).status,'closed');
  assert.equal(pukaskwa(req,{...feed,health:'source-error'},entry(req)).status,'unknown');
  assert.equal(pukaskwa(req,{...feed,fingerprint:'bad'},entry(req)).status,'unknown');
  assert.equal(pukaskwa(req,null,entry(req)).status,'unknown');
  const oldTrail=await fixture(req,{'Southern Headland trail':{issuedOn:'2026-06-13'}});
  assert.equal(pukaskwa(req,oldTrail,entry(req)).id,'manito-miikana');
  assert.equal(pukaskwa(req,feed,entry(req)).id,'southern-headland');
});

// Synthetic, shortened operator fields based on the Dec 20 daily reports.
// No inferred ticket inventory, last chair or night skiing.
const slug='nubs-nob';
const cell=(name,value)=>'<div class="conditions-cell cell-0">'+name+':</div>'+
  '<div class="conditions-cell cell-1">'+value+'</div>';
const chair=name=>cell(name,'<i class="open-icon"></i>').replace(name+':',name);
const bulletin=cell('Date','12/20/26')+cell('Base Depth','18 in.')+cell('Lifts Open','2')+
  cell('Number of Runs Open','4')+cell('Night Skiing','Delayed Opening')+
  cell('Comments','The Green and Purple Chairlifts will run from 9 a.m. to 4:30 p.m.')+chair('Green Lift')+chair('Purple Lift');
const plan={slug,nowMs:at('19:30'),arrivalMs:at('19:30'),returnByMs:at('22:30'),durationMinutes:120,returnMinutes:45};
const report={slug,url:ski.SOURCES[slug].url,html:bulletin,checkedMs:at('19:20')};

test('Nub’s Nob dated lift hours bound the two named chairs, independently of the return trip',async()=>{
  const {skiVisit}=await pilot;
  const copy=structuredClone(report);
  const count=ski.classifyParsed(ski.parse(slug,bulletin),plan.nowMs);
  assert.equal(count.status,'OPEN_PER_OPERATOR');
  assert.equal(count.lifts.open,2);
  const fit=skiVisit(plan,report);
  assert.equal(fit.status,'fits');
  assert.deepEqual(fit.windows[0].ends,['lifts']);
  assert.equal(fit.windows[0].latestStartMs,at('19:30'));
  assert.equal(fit.windows[0].endMs,at('21:30'));
  assert.equal(skiVisit({...plan,arrivalMs:at('19:31')},report).longestMs,119*minute);
  assert.equal(skiVisit({...plan,returnMinutes:61},report).reason,'too_short');
  const finish=skiVisit({...plan,nowMs:at('21:30')},{...report,checkedMs:at('21:20')});
  assert.equal(finish.reason,'elapsed');
  const late=skiVisit({...plan,durationMinutes:30,returnMinutes:0,returnByMs:at('23:59')},
    {...report,html:bulletin.replace('4:30','8:30')});
  assert.deepEqual(late.windows[0].ends,['daylight']);
  assert.deepEqual(report,copy);
});

test('counts alone, conflicting lift hours, stale or wrong reports and overnight ranges cannot authorize a visit',async()=>{
  const {skiVisit}=await pilot;
  for (const html of [bulletin.split('Comments')[0],bulletin.replace('12/20','12/19'),
    bulletin.replace('12/20','12/21'),bulletin.replace('Green','Red'),bulletin.replace('4:30','4:75'),
    bulletin.replace('>2<','>3<'),bulletin.replace('4:30 p.m.','4:30 p.m. Lifts are on hold.'),
    bulletin.replace('4:30 p.m.','4:30 p.m. Now closed.'),bulletin+cell('Comments','10 a.m. to 9 p.m.'),
    bulletin.replace(cell('Base Depth','18 in.'),''),bulletin.replace('Delayed Opening','Open'),
    bulletin.replace('open-icon','closed-icon'),bulletin.replace('Purple Lift','Orange Lift')]) {
    assert.equal(skiVisit(plan,{...report,html}).status,'unknown',html);
  }
  for(const patch of [{slug:'other'},{checkedMs:at('18:30')},{checkedMs:at('19:31')},{url:'https://example.org/'}]) {
    assert.equal(skiVisit(plan,{...report,...patch}).status,'unknown');
  }
  for (const patch of [{arrivalMs:NaN},{durationMinutes:0},{returnMinutes:-1},
    {returnByMs:Date.parse('2026-12-21T05:10Z')},{slug:'alpine-valley'}]) {
    assert.equal(skiVisit({...plan,...patch},report).status,'unknown');
  }
  assert.equal(skiVisit(plan,report).status,'fits');
});

test('Caberfae zero today prevails over a future holiday opening announcement',async()=>{
  const {skiVisit}=await pilot;
  const slug='caberfae-peaks';
  const html="Today's Date: DECEMBER 20, 2026 LIFTS OPEN – 0/5 SLOPES OPEN – 0/27. Future schedule from Dec 26, 10 am to 8 pm.";
  const result=skiVisit({...plan,slug},{...report,slug,url:ski.SOURCES[slug].url,html});
  assert.equal(result.status,'closed');
  assert.deepEqual(result.windows,[]);
});
