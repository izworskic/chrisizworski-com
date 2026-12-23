'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {assess,combine,sourceUrl}=require('../lib/seaway-ais');
const handler=require('../api/st-lawrence-seaway');
const C=require('../public/assets/seaway-core');
const now=Date.parse('2026-10-23T13:00:00Z');
const feature=(id,patch={},coords=[-74.85,44.98])=>({type:'Feature',geometry:{type:'Point',coordinates:coords},properties:{mmsi:id,name:'TEST SHIP',seen:'2026-10-23T12:59:00Z',kind:'vessel',sog:4,source:'test',...patch}});
const collection=features=>({type:'FeatureCollection',features,attribution:{test:'Test fixture only'}});
function response(){return {headers:{},code:200,setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(value){this.body=value;return this;}};}
test('regional AIS rejects wrong areas, stale, future, invalid identities and explicit non-vessels',()=>{
  const raw=collection([feature(316000001,{beam:24,length:200}),feature(316000002,{seen:'2026-10-23T12:00:00Z'}),feature(316000003,{seen:'2026-10-23T13:10:00Z'}),feature(316000004,{kind:'station'}),feature(316000005,{},[-73.5,45.5]),feature('bad')]);
  const r=assess(raw,'massena',now);assert.equal(r.vessels.length,1);assert.equal(r.vessels[0].beamMeters,24);assert.equal(r.vessels[0].lengthMeters,200);assert.deepEqual(r.vessels[0].regionIds,['massena']);
  assert.match(sourceUrl('massena'),/kind=vessel&max_age=30m/);assert.throws(()=>assess(raw,'bad',now));
});
test('optional kind remains accepted and non-vessel duplicates do not erase a valid ship',()=>{
  const a=feature(316000001);delete a.properties.kind;
  const r=assess(collection([a,feature(316000001,{kind:'station'})]),'massena',now);assert.equal(r.vessels.length,1);
});
test('reported dimensions follow the newest duplicate position, not array order',()=>{
  const r=assess(collection([feature(316000001,{beam:24,length:200}),feature(316000001,{beam:5,length:40,seen:'2026-10-23T12:50:00Z'})]),'massena',now);
  assert.equal(r.vessels[0].lengthMeters,200);assert.equal(r.vessels[0].beamMeters,24);
});
test('rejected future and out-of-region duplicates cannot supply selected ship dimensions',()=>{
  const r=assess(collection([feature(316000001,{beam:24,length:200}),feature(316000001,{beam:5,length:40,seen:'2026-10-23T13:10:00Z'}),feature(316000001,{beam:7,length:60,seen:'2026-10-23T13:00:00Z'},[-73.5,45.5])]),'massena',now);
  assert.equal(r.vessels.length,1);assert.equal(r.vessels[0].lengthMeters,200);assert.equal(r.vessels[0].beamMeters,24);
});
test('a provider limit is disclosed and incomplete regional success survives an outage',()=>{
  const raw=collection(Array.from({length:51},(_,i)=>feature(316000000+i)));
  const good=assess(raw,'massena',now);assert.equal(good.vessels.length,50);assert.equal(good.truncated,true);
  const r=combine([good,{id:'iroquois',state:'unavailable',vessels:[]}],now);assert.equal(r.ok,true);assert.equal(r.state,'partial');assert.equal(r.isSchedule,false);assert.equal(r.lockQueue,'unknown');assert.equal(r.lockStatus,'unknown');assert.equal('eta' in r,false);
  const unavailable=combine([{id:'massena',state:'unavailable',vessels:[]}],now);assert.equal(unavailable.ok,false);assert.equal(unavailable.state,'unavailable');
});
test('cross-region duplicates keep the newest observation and union their regional membership',()=>{
  const a=assess(collection([feature(316000001)]),'massena',now);
  const b={id:'iroquois',state:'recent',vessels:[{...a.vessels[0],seen:'2026-10-23T12:58:00Z',regionIds:['iroquois']}],attribution:[]};
  const r=combine([a,b],now);assert.equal(r.vessels.length,1);assert.equal(r.vessels[0].seen,'2026-10-23T12:59:00.000Z');assert.deepEqual(r.vessels[0].regionIds,['massena','iroquois']);
});
test('endpoint validates scope and method before any network request',async()=>{
  const original=global.fetch;global.fetch=()=>{throw new Error('Must not fetch');};
  try{const bad=response();await handler({method:'GET',query:{region:'unknown'}},bad);assert.equal(bad.code,400);assert.equal(bad.headers['X-Robots-Tag'],'noindex, nofollow');const method=response();await handler({method:'POST'},method);assert.equal(method.code,405);}finally{global.fetch=original;}
});
test('endpoint preserves a regional source failure without claiming zero traffic',async()=>{
  const original=global.fetch;global.fetch=async url=>{if(String(url).includes('44.91'))throw new Error('Massena unavailable');return {ok:true,json:async()=>collection([])};};
  try{const r=response();await handler({method:'GET',query:{region:'all'}},r);assert.equal(r.code,200);assert.equal(r.body.state,'partial');assert.equal(r.body.regions.find(x=>x.id==='massena').state,'unavailable');assert.equal(r.body.isSchedule,false);assert.match(r.headers['Cache-Control'],/s-maxage=30/);}finally{global.fetch=original;}
});
test('all-source failure is an unavailable 502, never an empty success',async()=>{
  const original=global.fetch;global.fetch=async()=>{throw new Error('offline');};
  try{const r=response();await handler({method:'GET'},r);assert.equal(r.code,502);assert.equal(r.body.state,'unavailable');assert.equal(r.headers['Cache-Control'],'no-store');}finally{global.fetch=original;}
});
test('stale display filtering, region matching and cargo filters retain their meanings',()=>{
  const v=assess(collection([feature(316000001,{type:70}),feature(316000002,{type:60})]),'massena',now).vessels;
  assert.equal(C.visible(v,'massena','', 'cargo',now).length,1);assert.equal(C.visible(v,'iroquois','', 'all',now).length,0);assert.equal(C.visible(v,'all','', 'all',now+1800000).length,0);
  assert.equal(C.direction({speedKnots:0,course:90,heading:null}),'Heading unreported');assert.equal(C.direction({speedKnots:4,course:90}),'E course over ground');
  assert.equal(C.direction({heading:90,course:45}),'E reported heading');
});
test('lock sequence closes both gates during water change and reverses the downbound journey',()=>{
  for(const down of [false,true])for(let p=35;p<70;p++){
    const f=C.lockFrame(p,11.6,down);assert.equal(f.lowerOpen,false);assert.equal(f.upperOpen,false);assert.equal(f.changing,true);
  }
  assert.ok(C.lockFrame(65,11.6,false).water<C.lockFrame(40,11.6,false).water);
  assert.ok(C.lockFrame(65,11.6,true).water>C.lockFrame(40,11.6,true).water);
  assert.ok(C.lockFrame(0,1.2).high>C.lockFrame(0,11.6).high);
  assert.equal(C.lockFrame(100,11.6,false).upperOpen,true);assert.equal(C.lockFrame(100,11.6,true).lowerOpen,true);
});
test('ship fit requires both known dimensions and never converts a missing value into clearance',()=>{
  assert.equal(C.fit(null,24),null);assert.equal(C.fit(200,NaN),null);assert.equal(C.fit(-1,5),null);
  const fit=C.fit(225.5,23.8);assert.equal(fit.remainingLength,8);assert.ok(Math.abs(fit.remainingBeam-.6)<1e-9);assert.equal(C.fit(300,30).withinReference,false);
});
test('monthly history preserves missing values and rejects non-month-start reporting dates',()=>{
  const h=JSON.parse(fs.readFileSync('data/seaway/history.json','utf8'));const r=C.monthly(h.rows,2024);
  assert.equal(r.length,12);assert.equal(r[0].value,null);assert.equal(r[9].value,279);assert.equal(r[11].value,290);
  assert.equal(C.monthly([{month:'2026-07-06T00:00:00.000',vessel_transits:'99'}],2026)[6].value,null);
});
test('both canonical pages carry working asset references, differentiated static value and a defined creator',()=>{
  for(const slug of ['st-lawrence-seaway','eisenhower-lock']){
    const html=fs.readFileSync('public/'+slug+'/index.html','utf8');assert.match(html,new RegExp('https://chrisizworski.com/'+slug+'/'));
    const graph=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];assert.ok(graph.some(x=>x['@type']==='Person'&&x['@id']==='https://chrisizworski.com/#person'));
    assert.match(html, /id="resetMap"[^>]*>View entire Seaway<\/button>/);
    for(const view of JSON.parse(fs.readFileSync('data/seaway/places.json','utf8')).viewpoints){
      const card=html.split('data-viewpoint-card="'+view.id+'"')[1].split('</div>')[0];
      assert.ok(card.includes('https://www.google.com/maps/dir/?api=1&amp;destination='+encodeURIComponent(view.directionsQuery)));
      assert.ok(card.includes('Google Maps directions to '+view.name));
    }
    assert.match(html,/not live telemetry/);assert.match(html,/not a water-surface elevation profile/);assert.match(html,/not counts at this selected lock/);assert.match(html,/Not reported/);
    for(const name of ['seaway.css','seaway-reference.js','seaway-core.js','seaway.js'])assert.ok(html.includes('/assets/'+name));
    const title=html.match(/<title>(.*?)<\/title>/)[1].replace(/&amp;/g,'&');assert.ok(title.length<=60,title);assert.ok(html.match(/<meta name="description" content="([^"]+)/)[1].length<=158);
  }
});

test('a recently heard vessel belongs to a river chapter, not a proven route or lock ETA',()=>{
  const regions=JSON.parse(fs.readFileSync('data/seaway/places.json','utf8')).regions;
  const ctx=C.journeyContext({regionIds:['massena']},regions);
  assert.equal(ctx.id,'massena');
  assert.equal(ctx.name,'Massena · Eisenhower & Snell');
  assert.equal(ctx.downbound.id,'beauharnois');
  assert.equal(ctx.upbound.id,'iroquois');
  assert.equal(ctx.directionVerified,false);
  assert.equal(ctx.etaVerified,false);
  assert.equal(C.journeyContext({regionIds:[]},regions).id,null);
  assert.equal(C.journeyContext({regionIds:['iroquois','massena']},regions,'iroquois').id,'iroquois');
});
test('AIS upstream rate limit is a source failure, not proof that the river is empty',async()=>{
  const original=global.fetch;
  global.fetch=async()=>({ok:false,status:429});
  try{
    const r=response();await handler({method:'GET',query:{region:'massena'}},r);
    assert.equal(r.code,502);
    assert.equal(r.body.state,'unavailable');
    assert.equal(r.body.regions[0].reason,'rate-limited');
    assert.equal(r.body.regions[0].httpStatus,429);
    assert.equal(r.headers['Cache-Control'],'no-store');
  }finally{global.fetch=original;}
});
test('invalid upstream JSON is not treated as no ship reports',async()=>{
  const original=global.fetch;
  global.fetch=async()=>({ok:true,json:async()=>({invalid:true})});
  try{
    const r=response();await handler({method:'GET',query:{region:'massena'}},r);
    assert.equal(r.code,502);
    assert.equal(r.body.regions[0].reason,'invalid-response');
    assert.equal(r.body.regions[0].state,'unavailable');
  }finally{global.fetch=original;}
});

test('a successful empty AIS response leaves receiver coverage unverified, not a verified empty river',()=>{
  const empty=assess(collection([]),'massena',now);
  assert.equal(empty.state,'no-reports');
  assert.equal(empty.coverageEvidence,'not-established');
  assert.equal(empty.vessels.length,0);
  const received=assess(collection([feature(316000001)]),'massena',now);
  assert.equal(received.coverageEvidence,'recent-observations');
  const combined=combine([empty,received],now);
  assert.equal(combined.ok,true);
  assert.equal(combined.regions[0].coverageEvidence,'not-established');
});
test('warm Seaway function coalesces concurrent corridor and regional upstream checks',async()=>{
  const original=global.fetch;
  const calls=new Map();
  global.fetch=async url=>{
    const match=String(url).match(/bbox=([^&]+)/);
    const bbox=match?.[1]||'unknown';
    calls.set(bbox,(calls.get(bbox)||0)+1);
    await Promise.resolve();
    return {ok:true,json:async()=>collection([])};
  };
  try{
    const broad=response(),local=response();
    await Promise.all([handler({method:'GET',query:{region:'all'}},broad),
      handler({method:'GET',query:{region:'massena'}},local)]);
    assert.equal(broad.code,200);
    assert.equal(local.code,200);
    assert.equal(broad.body.regions.length,5);
    assert.equal(local.body.regions.length,1);
    assert.equal([...calls.values()].reduce((a,b)=>a+b,0),5,'one upstream request per region, not six');
    assert.equal(local.body.regions[0].coverageEvidence,'not-established');
    assert.equal(local.body.regions[0].checkedAt,broad.body.regions.find(r=>r.id==='massena').checkedAt);
    assert.equal(local.body.checkedAt,local.body.regions[0].checkedAt);
  }finally{global.fetch=original;}
});
test('repeated checked region reuses a bounded source snapshot without fabricating a fresh check',async()=>{
  const original=global.fetch;let hits=0;
  global.fetch=async()=>{hits++;return {ok:true,json:async()=>collection([])};};
  try{
    const first=response(),second=response();
    await handler({method:'GET',query:{region:'iroquois'}},first);
    await handler({method:'GET',query:{region:'iroquois'}},second);
    assert.equal(hits,1);
    assert.equal(second.body.regions[0].state,'no-reports');
    assert.equal(second.body.regions[0].checkedAt,first.body.regions[0].checkedAt);
    assert.ok(second.body.regions[0].sourceCheckAgeSeconds>=0);
    assert.equal(second.body.vessels.length,0);
  }finally{global.fetch=original;}
});
test('the Seaway interface links required source credit and distinguishes a quiet feed',()=>{
  const ui=fs.readFileSync('public/assets/seaway.js','utf8');
  const core=fs.readFileSync('public/assets/seaway-core.js','utf8');
  assert.match(ui,/AISHub contributors/);
  assert.match(ui,/https:\/\/www\.aishub\.net\//);
  assert.match(ui,/coverage unverified/);
  assert.match(core,/Receiver coverage here is not verified/);
});

test('generated journey has actionable chapters and keeps a static no-JavaScript path',()=>{
  const html=fs.readFileSync('public/st-lawrence-seaway/index.html','utf8');
  for(const id of C.CORRIDOR){
    assert.ok(html.includes('data-journey-region="'+id+'"'),id);
    assert.ok(html.includes('href="?region='+id+'#ship-watch"'),id);
  }
  assert.match(html,/Where is the ship in its journey\?/);
  assert.match(html,/Follow the voyage/);
  assert.match(html,/not a confirmed ship itinerary|not the vessel.s entire itinerary/i);
  assert.match(html,/\/welland-canal\//);
  assert.match(html,/\/soo-locks\//);
  const lastSignificantEdit=require('../data/seaway/search-surface.json')['st-lawrence-seaway'].dateModified;
  assert.ok(html.includes('"dateModified":"'+lastSignificantEdit+'"'),'generated schema follows source-owned edit date');
});

test('Python Intelligence OS seasonal passage lens is static, source-backed and no-JS readable',()=>{
  const html=fs.readFileSync('public/st-lawrence-seaway/index.html','utf8');
  assert.match(html,/id="seaway-seasonal-lens"/);
  assert.match(html,/id="seawaySeasonalReadout"/);
  assert.match(html,/Read the 2022–2024 comparison as a table/);
  assert.match(html,/not a prediction of ships at an individual lock/i);
  assert.match(html,/seaway\.js\?v=20261216a/);
  const raw=html.match(/<script type="application\/json" id="seawaySeasonalData">([\s\S]*?)<\/script>/);
  assert.ok(raw,'Seasonal data must exist as an embedded artifact with no client fetch');
  const data=JSON.parse(raw[1]);
  assert.equal(data.schema,'seaway-seasonal-fieldbook-v1');
  assert.deepEqual(data.years,[2022,2023,2024]);
  assert.equal(data.months.length,12);
  assert.equal(data.months[0].state,'unreported');
  assert.equal(data.months[0].median,null);
  assert.equal(data.months[9].median,279);
  for(const n of Array.from({length:12},(_,i)=>i+1))
    assert.ok(html.includes('data-seaway-month="'+n+'"'),'month '+n);
  assert.match(html,/Official|official vessel order of turn|official vessel order/);
});
