#!/usr/bin/env node
'use strict';
/* Real Chromium smoke test against committed Michigan Ice HTML+JS.
 * NOAA/GLERL data and the map-image response are deterministic fixtures.
 * The SSO-protected Vercel preview is not accessed or impersonated here. */
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const out=path.join(process.cwd(),'artifacts/ice-freeze-browser');
fs.mkdirSync(out,{recursive:true});
const asJSON=x=>({status:200,contentType:'application/json',body:JSON.stringify(x)});
const now='2026-12-01T04:59:00.000Z';
const clockStart=Date.parse(now);
const series=[
  {date:'2025-12-01',huron:4,michigan:2,stclair:8,superior:1,erie:3,ontario:1,total:2},
  {date:'2026-01-10',huron:22,michigan:15,stclair:40,superior:9,erie:35,ontario:10,total:17},
  {date:'2026-03-01',huron:45,michigan:30,stclair:65,superior:22,erie:42,ontario:21,total:32}
];
const winterSeries=series.map(r=>({...r,date:r.date.replace('2025-12','2026-12').replace('2026-01','2027-01').replace('2026-03','2027-03')}));
const cold={ok:true,cold:[],cover:null,climatology:{}};
const region=(slug)=>({slug,name:slug,scope:'local-bay',samplesMatched:5,samplesExpected:6,available:true,supported:true,stale:false,
  rangeLabel:'1/10–3/10 ice',validAt:now,confidence:'high'});
function data(iceSeason,regionSlug){
  const regions={};
  for(const s of ['saginaw-bay','lake-st-clair','little-bay-de-noc','grand-traverse-bay'])
    regions[s]=region(s);
  if(regionSlug && !regions[regionSlug])
    regions[regionSlug]={...region(regionSlug),scope:regionSlug.startsWith('lake-')?'lake-overview':'local-bay'};
  return {
    ok:true,iceSeason,
    observed:{lakeWide:iceSeason?
      {current:{total:32,huron:45,michigan:30,stclair:65},
       observedAt:'2026-11-30T05:00:00.000Z',stale:false,series:winterSeries,change24h:{total:1},change7d:{total:3},change72h:{total:2,huron:3,michigan:2,stclair:4}}
      :null,regions},
    historical:iceSeason?null:{seasonStartYear:2025,series},
    forecast:null,
    safety:'Ice concentration does not assess safe ice.'
  };
}
async function checkWaters(browser,log) {
 const hub='http://127.0.0.1:8126/michigan-ice/';
 const day='2026-12-15T17:00:00Z';
 const savedKey='ciz:michigan-ice:water:v1';
 for(const width of [360,390,768,1280,1440]){
  const page=await browser.newPage({viewport:{width,height:844},timezoneId:'America/Los_Angeles'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.clock.setFixedTime(new Date(day));
  await page.addInitScript(()=>{
   window.measurements=[];
   window.gtag=(type,name,detail)=>window.measurements.push({name,detail});
  });
  let charts=0,unblock;
  const requested=[];
  const coldReady=new Promise(resolve=>{unblock=resolve;});
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname!=='127.0.0.1')return route.abort();
   if(u.pathname==='/api/ice-now'){
    if(u.searchParams.has('region'))requested.push(u.searchParams.get('region'));
    else charts++;
    const d=data(true);
    for(const row of Object.values(d.observed.regions)){
     row.validAt='2026-12-14T22:08:33Z';
     row.samplesMatched=7;row.samplesExpected=8;
    }
    d.observed.regions['lake-st-clair'].validAt='2026-12-01T00:00:00Z';
    delete d.observed.regions['little-bay-de-noc'];
    return route.fulfill(asJSON(d));
   }
   if(u.pathname==='/api/ice'){
    await coldReady;
    return route.fulfill(asJSON({...cold,cold:[
     {slug:'houghton-lake',station:'KHTL',latestDate:'2026-12-14',afdd:62,normal:71,normalYears:10,change72h:15},
     {slug:'saginaw-bay',station:'KMBS',latestDate:'2026-12-14',afdd:0,normal:36,normalYears:10,change72h:-4},
     {slug:'burt-mullett',station:'KPLN',latestDate:'2026-12-01',afdd:700,normal:36,normalYears:10}
    ]}));
   }
   if(u.pathname.startsWith('/api/'))return route.abort();
   return route.continue();
  });
  const pick=slug=>page.locator('button[data-water="'+slug+'"]');
  const reading=page.locator('#water-reading');
  const counts=()=>page.evaluate(()=>window.measurements.map(m=>m.name).filter(n=>n.startsWith('ice_water_')));
  const shot=state=>page.screenshot({path:path.join(out,'water-'+state+'-'+width+'.png')});
  await page.goto(hub,{waitUntil:'domcontentloaded'});
  await pick('saginaw-bay').waitFor();
  assert.equal(await page.locator('button[data-water]').count(),9);
  assert.ok(await page.locator('#water-picker').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  await pick('saginaw-bay').click();
  await reading.getByText(/7 offshore spots/).waitFor({timeout:5000});
  assert.match(await reading.innerText(),/1 more spot had no reading/);
  assert.match(await reading.innerText(),/Dec 14.*5:08 PM EST/);
  assert.match(await reading.innerText(),/Checking station/);
  assert.match(await pick('saginaw-bay').innerText(),/Chart · Dec 14/);
  for(const id of ['water-sky','water-radar','water-check','water-save']){
    assert.ok(await page.locator('#'+id).evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.width>=44&&r.height>=44&&r.bottom<=innerHeight;
    }),id+' at '+width);
  }
  assert.match(await pick('lake-st-clair').innerText(),/No recent chart/);
  assert.equal(await page.evaluate(()=>window.__michiganIceNowReady),true,'chart reaches map before ACIS');
  await page.waitForFunction(()=>window.measurements.some(m=>m.name==='ice_water_check'),null,{timeout:4000});
  unblock();
  await reading.getByText(/0 °F-days/).waitFor({timeout:5000});
  assert.match(await reading.innerText(),/Down 4 °F-days in 3 days/);
  await page.locator('#ice-now').waitFor();
  assert.deepEqual(await counts(),['ice_water_pick','ice_water_check']);
  assert.equal(await page.evaluate(()=>window.scrollY),0);
  assert.ok(await page.locator('.water-limit').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'Safety limit in first screen at '+width);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await shot('bay');
  await pick('lake-st-clair').click();
  assert.match(await reading.innerText(),/too old/);
  assert.equal(await reading.getAttribute('data-dated'),'no');
  await pick('little-bay-de-noc').click();
  assert.match(await reading.innerText(),/Local ice cover unknown/);
  assert.doesNotMatch(await reading.innerText(),/1\/10|°F-days/);
  await pick('burt-lake').click();
  assert.doesNotMatch(await reading.innerText(),/700/);
  assert.doesNotMatch(await page.locator('#row-burt-mullett').innerText(),/700/);
  assert.ok(await page.locator('#water-map').isHidden());
  await pick('houghton-lake').focus();
  await page.keyboard.press('Enter');
  assert.match(await reading.innerText(),/No regional ice chart/);
  assert.match(await reading.innerText(),/62 °F-days.*9 below/);
  assert.match(await reading.innerText(),/Up 15 °F-days in 3 days/);
  assert.match(await page.locator('#water-full').getAttribute('href'),/houghton-lake\.html$/);
  await page.waitForFunction(()=>window.measurements.filter(m=>m.name==='ice_water_check').length===2,null,{timeout:4000});
  assert.equal((await counts()).filter(n=>n==='ice_water_pick').length,5);
  assert.deepEqual(await page.evaluate(()=>window.measurements.map(m=>m.name).filter(n=>n.startsWith('ice_chart_'))),
    ['ice_chart_pick','ice_chart_seen','ice_chart_pick','ice_chart_pick']);
  assert.ok(requested.includes('burt-lake')&&!requested.includes('mullett-lake'),'only selected inland lake requested');
  assert.equal(charts,1,'choosing waters reuses the hub chart response');
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(window.measurements)),/saginaw|houghton|KHTL|KMBS/i);
  await shot('inland');
  if(width===390){
   await page.locator('#water-save').click();
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),savedKey),'houghton-lake');
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.measurements.some(m=>m.name==='ice_water_revisit'),null,{timeout:5000});
   assert.deepEqual(await counts(),['ice_water_revisit']);
   assert.equal(await pick('houghton-lake').getAttribute('aria-pressed'),'true');
   await page.locator('#water-save').click();
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),savedKey),null);
   await pick('burt-lake').click();
   await page.getByRole('heading',{name:'Burt Lake',level:2,exact:true}).first().waitFor();
   assert.equal(await page.locator('#bay-report [data-bay=map]').count(),0);
   await page.locator('#bay-report [data-bay=compare]').click();
   await page.selectOption('#br-other [data-peer="0"]','little-bay-de-noc');
   assert.equal(await page.locator('#br-other section a').count(),3);
   assert.ok(await page.locator('#br-other section').getByText(/Little Bay de Noc/).isVisible());
   await pick('mullett-lake').click();
   assert.equal(await page.locator('#bay-name').innerText(),'Mullett Lake');
   assert.match(await page.locator('#water-full').getAttribute('href'),/burt-mullett.html\?ice-region=mullett-lake/);
   await page.locator('#bay-report a[href="#winter-trip"]').click();
   await page.locator('#winter-trip form').waitFor();
   assert.equal(await page.locator('#winter-trip [name=pick]').inputValue(),'fish-mullett-lake');
   await page.locator('.wt-water').waitFor();
   assert.match(await page.locator('.wt-water').innerText(),/Mullett Lake/);
   assert.match(await page.locator('.wt-water').innerText(),/No regional ice chart/);
   await pick('grand-traverse-bay').click();
   await page.locator('#water-map').click();
   assert.equal(await page.locator('#ice-ex-region').inputValue(),'grand-traverse-bay');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'ice-ex-region');
   await page.clock.setFixedTime(new Date('2026-12-18T17:00:00Z'));
   await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
   assert.equal(await reading.getAttribute('data-dated'),'no');
   assert.doesNotMatch(await reading.innerText(),/1\/10/);
   await page.clock.setFixedTime(new Date('2027-04-01T15:00:00Z'));
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   assert.match(await reading.innerText(),/Outside the November/);
  }
  assert.deepEqual(errors,[]);
  await page.close();
  log.push({waterCheck:width,inline:true,staleWithheld:true});
 }
}

async function checkDelayedChart(browser,log) {
 const page=await browser.newPage({viewport:{width:320,height:568}});
 const hub='http://127.0.0.1:8126/michigan-ice/';
 const events=()=>page.evaluate(()=>window.measured);
 const reading=page.locator('#water-reading');
 const pick=slug=>page.locator('button[data-water="'+slug+'"]');
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-12-15T17:00:00Z'));
 await page.addInitScript(()=>{
  window.measured=[];
  window.gtag=(type,name)=>{if(name.startsWith('ice_'))window.measured.push(name);};
  Object.defineProperty(window,'localStorage',{get(){throw Error('storage disabled');}});
 });
 let release;
 const pending=new Promise(resolve=>{release=resolve;});
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname==='api.weather.gov'){
   const station=u.pathname.split('/')[2];
   const stationId=station==='KHTL'?'KMBS':station;
   const temp=station==='KMBS'||station==='KHTL'?-5:null;
   return route.fulfill(asJSON({properties:{stationId,timestamp:'2026-12-15T16:30:00Z',
    temperature:{value:temp,unitCode:'wmoUnit:degC'}}}));
  }
  if(u.hostname!=='127.0.0.1')return route.abort();
  if(u.pathname==='/api/ice-now'){
   await pending;
   const d=data(true),r=d.observed.regions;
   for(const c of Object.values(r))c.validAt='2026-12-15T14:00:00Z';
   r['grand-traverse-bay'].scope='lake-overview';
   r['lake-st-clair'].validAt='2026-12-15T18:00:00Z';
   r['little-bay-de-noc'].samplesMatched=0;
   return route.fulfill(asJSON(d));
  }
  if(u.pathname.startsWith('/api/'))return route.fulfill({status:503,body:'unavailable'});
  return route.continue();
 });
 await page.goto(hub);
 await pick('saginaw-bay').click();
 await page.waitForFunction(()=>window.measured.includes('ice_water_check'));
 assert.match(await reading.innerText(),/23°F air temperature/);
 assert.deepEqual(await events(),['ice_water_pick','ice_chart_pick','ice_water_check']);
 await page.evaluate(()=>window.scrollTo(0,1400));
 release();
 await reading.getByText(/5 offshore spots/).waitFor();
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert.equal((await events()).includes('ice_chart_seen'),false,'a late chart below or above the screen is not seen');
 await reading.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>window.measured.includes('ice_chart_seen'));
 assert.deepEqual(await events(),['ice_water_pick','ice_chart_pick','ice_water_check','ice_chart_seen']);
 await page.locator('#water-save').click();
 assert.match(await page.locator('#water-feedback').innerText(),/could not change/);
 for(const slug of ['grand-traverse-bay','lake-st-clair','little-bay-de-noc','houghton-lake']){
  await pick(slug).click();
  assert.equal(await reading.getAttribute('data-dated'),'no',slug);
  assert.doesNotMatch(await reading.innerText(),/offshore spots|23°F/);
 }
 assert.equal((await events()).filter(n=>n==='ice_water_check').length,1);
 await pick('saginaw-bay').click();
 assert.ok(await reading.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
 assert.ok(await page.locator('.water-limit').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
 await page.screenshot({path:path.join(out,'water-compact-320.png')});
 await page.goto(hub+'?ice-region=saginaw-bay');
 await reading.getByText(/5 offshore spots/).waitFor();
 assert.equal(await pick('saginaw-bay').getAttribute('aria-pressed'),'true');
 assert.deepEqual(await events(),[],'a link is neither a pick nor a saved revisit');
 assert.deepEqual(errors,[]);
 await page.close();
 log.push({delayedChart:true,blockedStorage:true,invalidEvidenceWithheld:true});
}

async function checkLocalReport(browser,log){
 const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Los_Angeles'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const now='2026-12-15T17:00:00Z';
 await page.clock.setFixedTime(new Date(now));
 const {WATERS}=await import('../public/michigan-ice/waters.mjs');
 let release,started;
 const pending=new Promise(resolve=>{release=resolve});
 const requestStarted=new Promise(resolve=>{started=resolve});
 await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname!=='127.0.0.1')return route.abort();
   const slug=u.searchParams.get('region');
   if(u.pathname==='/api/ice-now'){
     const clear='ice-free water';
     const chart={...region('tawas-bay'),validAt:'2026-12-14T23:00:00Z',rangeLabel:clear,
       samplesExpected:4,samplesMatched:3,sampleSet:WATERS['tawas-bay'].sampleSet,
       pointClasses:[null,clear,clear,clear],sectors:[
         {name:'Tawas City side',matched:1,total:2,cover:clear},
         {name:'Toward Tawas Point',matched:2,total:2,cover:clear}]};
     const bay={...region('saginaw-bay'),validAt:chart.validAt,rangeLabel:clear,
       samplesExpected:8,samplesMatched:8,sampleSet:WATERS['saginaw-bay'].sampleSet,
       pointClasses:Array(8).fill(clear),sectors:['Inner bay','Outer bay'].map(name=>({name,matched:4,total:4,cover:clear}))};
     return route.fulfill(asJSON({ok:true,generatedAt:now,iceSeason:true,observed:{regions:{'tawas-bay':chart,'saginaw-bay':bay}}}));
   }
   if(u.pathname==='/api/ice'&&slug){
     if(slug==='tawas-bay'){started();await pending}
     const b=WATERS[slug];
     return route.fulfill(asJSON({ok:true,slug,active:true,station:b.airport,climate:b.climate||b.airport,
       today:'2026-12-15',days:[{date:'2026-12-12',low:28,high:slug==='tawas-bay'?50:35},{date:'2026-12-14',low:24,high:30}]}));
   }
   if(u.pathname.startsWith('/api/'))return route.abort();
   return route.continue();
 });
 await page.goto('http://127.0.0.1:8126/michigan-ice/');
 const pick=slug=>page.locator('button[data-water="'+slug+'"]').click();
 await pick('tawas-bay');
 await requestStarted;
 await page.locator('#water-reading').getByText(/The chart showed no ice at 3 offshore spots/).waitFor();
 const report=await page.locator('#water-reading').innerText();
 assert.match(report,/1 more spot had no reading \(Tawas City side\)/);
 assert.doesNotMatch(report,/matched|all 4|ice-free/i);
 assert.match(await page.locator('#br-answers').innerText(),/Chart covered 3 of 4 offshore spots/);
 assert.match(await page.locator('#br-answers').innerText(),/near shore or at your launch/);
 assert.equal(await page.locator('.br-points .gap').count(),1);
 assert.equal(await page.locator('.br-points .clear').count(),3);
 const site=page.locator('#br-site'),time=page.locator('#br-time');
 await site.selectOption('A-35-013');
 assert.match(await page.locator('#br-local').innerText(),/East Tawas/i);
 await page.locator('#br-date').selectOption('2026-12-14');
 await time.fill('17:59');
 assert.match(await page.locator('#br-since').innerText(),/newer than/);
 await time.fill('18:01');
 assert.match(await page.locator('#br-since').innerText(),/predates/);
 await page.locator('#br-date').selectOption('2026-12-15');
 assert.equal(await time.inputValue(),'');
 await time.fill('12:01');
 assert.match(await page.locator('#br-since').innerText(),/still ahead/);
 await pick('houghton-lake');
 release();
 await page.locator('#water-check').click();
 const prompt=page.locator('#br-since');
 await prompt.getByText(/35°F/).waitFor();
 assert.equal(await page.locator('#br-answers .br-key').count(),0,'inland weather has no chart key');
 assert.match(await prompt.innerText(),/1 missing/);
 assert.doesNotMatch(await prompt.innerText(),/50°F|chart file/);
 assert.equal(await page.locator('.br-phone').getAttribute('href'),'tel:+19892755151');
 await page.locator('#br-date').selectOption('2026-12-13');
 assert.match(await prompt.innerText(),/at or below 32/);
 await page.locator('#br-date').selectOption('2026-12-14');
 assert.match(await prompt.innerText(),/No full days/);
 assert.equal(await site.inputValue(),'');
 await site.selectOption('A-72-004');
 assert.equal(await page.locator('#br-local .br-phone').getAttribute('href'),'tel:+19898216374');
 assert.equal(await page.locator('#br-local .br-distance').count(),0);
 assert.doesNotMatch(await page.locator('#br-local').innerText(),/Tawas/);
 await page.locator('#water-reset').click();
 assert.ok(await page.locator('#water-scan').isVisible());
 assert.equal(await page.locator('#scan-rows button').count(),4);
 assert.ok(await page.locator('#bay-report').isHidden());
 assert.ok(await page.locator('#water-detail').isHidden());
 assert.match(await page.locator('#scan-note').innerText(),/offshore spots/);
 await pick('saginaw-bay');
 const reading=page.locator('#water-reading');
 await reading.getByText(/The chart showed no ice at the 8 offshore spots we checked/).waitFor();
 assert.match(await reading.innerText(),/Ice may still be present near shore/);
 assert.doesNotMatch(await reading.innerText(),/matched|had no reading|Tawas City side/);
 assert.match(await reading.innerText(),/U.S. National Ice Center.*Dec 14/);
 await page.locator('#br-site').selectOption('linwood-beach');
 assert.match(await page.locator('#br-local').innerText(),/5.1 mi from this launch to the nearest spot/);
 assert.deepEqual(errors,[]);
 await page.close();
 log.push({localReport:true,partialSector:true,delayedPriorWaterDiscarded:true});
}

async function checkDailyChanges(browser,log){
 const ref=require('../tests/fixtures/michigan-ice-daily.json');
 const {WATERS}=await import('../public/michigan-ice/waters.mjs');
 const {chartLabels,concentration}=await import('../public/michigan-ice/concentration.mjs');
 const stamp='2026-01-20T12:00:00Z';
 const read=date=>({date,waters:Object.fromEntries(Object.entries(ref[date]).map(([id,codes])=>
   [id,{sampleSet:WATERS[id].sampleSet,codes}]))});
 const packet={checked:Date.parse(stamp),before:read('2026-01-18'),latest:read('2026-01-19')};
 const range=list=>{
   const values=list.filter(Boolean).sort((a,b)=>chartLabels.indexOf(a)-chartLabels.indexOf(b));
   return values[0]===values.at(-1)?values[0]||null:values[0]+' to '+values.at(-1);
 };
 const regions={};
 for(const [slug,{sampleSet,codes}] of Object.entries(packet.latest.waters)){
   const pointClasses=codes.map(code=>code&&concentration(code).label);
   let first=0;
   const sectors=Object.entries(WATERS[slug].sectors).map(([name,coords])=>{
     const values=pointClasses.slice(first,first+coords.length);
     first+=coords.length;
     return {name,total:coords.length,matched:values.filter(Boolean).length,cover:range(values)};
   });
   regions[slug]={slug,sampleSet,supported:true,scope:'local-bay',available:true,stale:false,
     validAt:'2026-01-19T21:15:00Z',sectors,samplesExpected:codes.length,samplesMatched:codes.filter(Boolean).length,
     pointClasses,pointCodes:codes,rangeLabel:range(pointClasses)};
 }
 for(const width of [320,390,1280]){
   const p=await browser.newPage({viewport:{width,height:844},timezoneId:'America/Los_Angeles'});
   p.setDefaultTimeout(6000);
   const errors=[],queries=[];
   let fail=false,release;
   const delayed=new Promise(done=>release=done);
   p.on('pageerror',e=>errors.push(e.message));
   await p.clock.setFixedTime(new Date(stamp));
   await p.route('**/*',async route=>{
     const url=new URL(route.request().url());
     if(url.hostname!=='127.0.0.1')return route.abort();
     if(url.pathname==='/api/ice-change'){
       queries.push(url.search);
       await delayed;
       return route.fulfill(asJSON(fail?{unavailable:true}:packet));
     }
     if(url.pathname==='/api/ice-now')return route.fulfill(asJSON({ok:true,iceSeason:true,generatedAt:stamp,observed:{regions}}));
     if(url.pathname==='/api/ice'&&url.searchParams.get('region')==='burt-lake'){
       const b=WATERS['burt-lake'];
       return route.fulfill(asJSON({ok:true,active:true,today:'2026-01-20',slug:'burt-lake',station:b.airport,
         climate:b.climate||b.airport,days:[{date:'2026-01-18',low:21,high:30},{date:'2026-01-19',low:15,high:34}]}));
     }
     if(url.pathname.startsWith('/api/'))return route.abort();
     return route.continue();
   });
   const pick=id=>p.locator('button[data-water="'+id+'"]').click();
   const checkKey=async id=>{
     const key=p.getByRole('group',{name:'Ice chart key'});
     await key.waitFor();
     for(const [symbol,label] of [['clear','No ice shown'],['ice','Ice shown'],['gap','No reading']]){
       assert.equal(await key.locator('span:has(.br-dot.'+symbol+')').innerText(),label);
     }
     const sectors=p.locator('#br-answers .br-sectors');
     assert.ok(await key.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
     const box=await key.boundingBox();
     assert.ok(box.y+box.height<=(await sectors.boundingBox()).y,'key precedes the readings');
     const expected=ref[packet.latest.date][id].map(code=>code===null?'gap':code==='00'?'clear':'ice');
     const dots=sectors.locator('.br-dot');
     assert.equal(await dots.count(),expected.length);
     assert.ok(await dots.evaluateAll((els,states)=>els.every((el,i)=>el.classList.contains(states[i])),expected));
   };
   await p.goto('http://127.0.0.1:8126/michigan-ice/');
   assert.deepEqual(queries,[]);
   await pick('saginaw-bay');
   await p.locator('#br-answers').getByText(/8 of 8 offshore spots/).waitFor();
   await pick('burt-lake');
   release();
   await p.locator('#br-change').getByText(/4°F warmer/).waitFor();
   assert.equal(await p.locator('#water-change').isVisible(),false);
   assert.equal(queries.length,1);
   await pick('saginaw-bay');
   const jump=p.locator('#water-change');
   // The link stays hidden until the second chart request resolves.
   await jump.waitFor({state:'visible'});
   await jump.focus();
   assert.ok(await jump.evaluate(el=>document.activeElement===el));
   await p.keyboard.press('Enter');
   const panel=p.locator('#br-change');
   await panel.locator('details[open]').waitFor();
   assert.equal(await panel.locator('svg circle').count(),8);
   await checkKey('saginaw-bay');
   assert.equal(await panel.locator('td.br-higher').count(),2);
   assert.equal(await panel.locator('td.br-lower').count(),1);
   assert.match(await panel.innerText(),/Outer bay/);
   assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await p.screenshot({path:path.join(out,'daily-saginaw-'+width+'.png')});
   await p.locator('#br-site').selectOption('linwood-beach');
   assert.match(await p.locator('#br-local').innerText(),/5.1 mi.*Jan 18 90–100% → Jan 19 90–100%/s);
   for(const id of Object.keys(regions).slice(1)){
     await pick(id);await jump.click();
     await panel.locator('details[open]').waitFor();
     await checkKey(id);
     assert.equal(await panel.locator('svg circle').count(),regions[id].samplesExpected);
     assert.equal(await panel.locator('.br-pin-unknown').count(),regions[id].samplesExpected-regions[id].samplesMatched);
     assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   }
   fail=true;
   await p.locator('[data-bay=refresh]').click();
   await panel.getByText(/Change is unknown/).waitFor();
   assert.equal(await panel.locator('svg').count(),0);
   assert.ok(await jump.isHidden());
   assert.ok(queries.every(q=>q===''));
   assert.deepEqual(errors,[]);
   await p.close();
 }
 log.push('Daily USNIC pairs, six locator maps, inland weather, delayed switch, launch, keyboard and archive outage passed');
}

async function checkRadar(browser,log){
 const scenes=require('../tests/fixtures/michigan-ice-radar.json');
 const checked=Date.parse('2026-12-19T11:00Z');
 const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Los_Angeles'});
 page.setDefaultTimeout(6000);
 await page.clock.setFixedTime(new Date(checked));
 const image=await page.evaluate(()=>{
   const c=document.createElement('canvas');
   c.width=720;c.height=540;
   c.getContext('2d').fillRect(0,0,c.width,c.height);
   return c.toDataURL().split(',')[1];
 });
 const errors=[],items=[];
 let unavailable=false,failed=false,recover=false;
 const searches=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='planetarycomputer.microsoft.com'){
     if(url.pathname==='/api/stac/v1/search'){
       searches.push([url.search,route.request().headers().referer]);
       if(!recover)return route.abort();
       const features=scenes.map(s=>({
         type:'Feature',id:s.id,collection:'sentinel-1-rtc',assets:{vv:{}},
         geometry:{type:'Polygon',coordinates:[s.ring]},
         properties:{platform:'sentinel-1'+s.id[2].toLowerCase(),'sar:instrument_mode':'IW','sar:polarizations':['VV'],
           'sat:relative_orbit':s.track,'sat:orbit_state':s.direction,
           start_datetime:new Date(s.start).toISOString(),end_datetime:new Date(s.end).toISOString()}
       }));
       return route.fulfill({...asJSON({type:'FeatureCollection',features}),headers:{'access-control-allow-origin':'*'}});
     }
     items.push(url.searchParams.get('item'));
     if(failed)return route.abort();
     return route.fulfill({contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:Buffer.from(image,'base64')});
   }
   if(url.hostname!=='127.0.0.1')return route.abort();
   if(url.pathname==='/api/ice-radar')return route.fulfill(asJSON(unavailable?{unavailable:true}:{checked,scenes}));
   if(url.pathname.startsWith('/api/'))return route.abort();
   return route.continue();
 });
 const url='http://127.0.0.1:8126/michigan-ice/?ice-region=saginaw-bay';
 await page.goto(url);
 await page.locator('#radar-summary').filter({hasText:/7 of 8/}).waitFor();
 assert.equal(items.length,0,'radar images are loaded only on demand');
 await page.locator('#water-radar').focus();
 await page.keyboard.press('Enter');
 assert.ok(await page.locator('#br-radar summary').evaluate(el=>document.activeElement===el));
 const frame=page.locator('.radar-frame img');
 await frame.waitFor();
 assert.match(await page.locator('.radar-coverage').innerText(),/Inner bay · 4 of 4.*Outer bay · 3 of 4/);
 assert.equal(await page.locator('.radar-miss').count(),1);
 await page.getByRole('button',{name:/Wider coverage/}).click();
 await frame.waitFor();
 assert.equal(await page.locator('.radar-dot').count(),8);
 await page.getByRole('button',{name:/Same track/}).click();
 await frame.waitFor();
 assert.match(await page.locator('.radar-status').innerText(),/Dec 5.*Archive/);
 assert.deepEqual(items,scenes.map(s=>s.id));
 await page.locator('[data-bay=refresh]').click();
 await frame.waitFor();
 assert.match(await page.locator('.radar-status').innerText(),/Dec 5/);
 await page.locator('#br-date').selectOption('2026-12-17');
 for(const [at,answer] of [['18:31',/after your report/],['18:32',/overlaps/],['18:33',/predates/]]){
   await page.locator('#br-time').fill(at);
   assert.match(await page.locator('#br-since').innerText(),answer);
 }
 await page.locator('[data-open-radar]').click();
 await frame.waitFor();
 assert.match(await page.locator('.radar-status').innerText(),/Dec 17/);
 await page.locator('button[data-water="houghton-lake"]').click();
 await page.locator('#br-radar summary').click();
 await frame.waitFor();
 assert.match(await page.locator('.radar-coverage').innerText(),/Houghton Lake · 1 of 1/);
 assert.doesNotMatch(await page.locator('#br-radar').innerText(),/%|GOES-19/);
 failed=true;
 await page.getByRole('button',{name:/Same track/}).click();
 await page.locator('.radar-status').filter({hasText:/No verified image/}).waitFor();
 assert.equal(await frame.count(),0);
 unavailable=true;
 await page.locator('[data-bay=refresh]').click();
 await page.locator('#radar-summary').filter({hasText:/unavailable/}).waitFor();
 assert.equal(await page.locator('.radar-dot').count(),0);
 assert.ok(await page.locator('#br-site option').count()>1);
 assert.equal(searches.length,1);
 recover=true;failed=false;
 await page.locator('button[data-water="saginaw-bay"]').click();
 await page.locator('#radar-summary').filter({hasText:/unavailable/}).waitFor();
 assert.equal(searches.length,1,'a closed panel never calls the backup catalog');
 await page.locator('#br-radar summary').focus();
 await page.keyboard.press('Enter');
 await frame.waitFor();
 assert.equal(await page.locator('.radar-dot').count(),7);
 assert.equal(searches.length,2);
 assert.deepEqual(searches[1],['?collections=sentinel-1-rtc&bbox=-87.2,42.28,-82.4,46.0&limit=100',undefined]);
 await page.locator('button[data-water="houghton-lake"]').click();
 await page.locator('#water-radar').click();
 await frame.waitFor();
 assert.equal(await page.locator('.radar-dot').count(),1);
 assert.equal(searches.length,2,'reuse the validated statewide result across waters');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);
 await page.close();
 log.push('Radar pass selection, report timing, inland coverage, refresh and outages passed');
}

async function checkSatellite(browser,log){
 const {WATERS}=await import('../public/michigan-ice/waters.mjs');
 const id='saginaw-bay',start=Date.parse('2026-02-04T18:00:20Z');
 const scene=(hours,cells)=>({start:start-hours*3600000,end:start-hours*3600000+571000,
   waters:{[id]:{sampleSet:WATERS[id].sampleSet,cells}}});
 const ice=pct=>({pct,mode:'day'});
 const cells=[null,96,100,100,98,37,63,52].map(n=>n?ice(n):null);
 const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Los_Angeles'});
 const errors=[],images=[];
 let blocked=false;
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-02-04T19:00Z'));
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='gibs.earthdata.nasa.gov'){
     images.push(url.searchParams.get('TIME'));
     return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="560" height="400"/>'});
   }
   if(url.hostname!=='127.0.0.1')return route.abort();
   if(url.pathname==='/api/ice-satellite')return route.fulfill(asJSON({scans:[
     scene(0,blocked?Array(8).fill('cloud'):cells),scene(24,[null,ice(33),ice(60),null,null,null,null,null])
   ]}));
   if(url.pathname.startsWith('/api/'))return route.abort();
   return route.continue();
 });
 await page.goto('http://127.0.0.1:8126/michigan-ice/?ice-region=saginaw-bay');
 await page.locator('#sky-summary').filter({hasText:/7 of 8/}).waitFor({timeout:5000});
 assert.equal(images.length,0,'imagery loads only on demand');
 await page.locator('#water-sky').focus();
 await page.keyboard.press('Enter');
 assert.ok(await page.locator('#br-sky summary').evaluate(el=>document.activeElement===el));
 await page.locator('.sky-caption').filter({hasText:/NASA GIBS/}).waitFor({timeout:5000});
 assert.match(await page.locator('#sky-reading').innerText(),/33–60% → 96–100%/);
 assert.deepEqual(images,['2026-02-03']);
 await page.locator('[data-sky-date]').last().click();
 await page.waitForFunction(()=>document.querySelector('.sky-caption').textContent.includes('Feb 4 · NASA'));
 assert.deepEqual(images,['2026-02-03','2026-02-04']);
 await page.locator('.sky-play').click();
 await page.waitForFunction(()=>document.querySelector('.sky-caption').textContent.includes('Feb 1 · NASA'));
 await page.locator('.sky-play').click();
 assert.equal(await page.locator('.sky-play').innerText(),'Play 4 days');
 await page.locator('#br-date').selectOption('2026-02-04');
 for(const [at,answer] of [['12:59',/After your report/],['13:01',/overlaps/],['13:10',/predates/]]){
   await page.locator('#br-time').fill(at);
   assert.match(await page.locator('#br-since').innerText(),answer);
 }
 blocked=true;
 await page.locator('[data-bay=refresh]').click();
 await page.waitForFunction(()=>document.querySelector('#sky-summary').innerText.includes('Clouds hid all'));
 assert.equal(await page.locator('[data-sky-date][aria-pressed=true]').getAttribute('data-sky-date'),'2026-02-01');
 assert.doesNotMatch(await page.locator('#sky-reading').innerText(),/%/);
 await page.locator('button[data-water="houghton-lake"]').click();
 await page.locator('#br-sky summary').click();
 assert.match(await page.locator('#sky-reading').innerText(),/inland lake/);
 assert.doesNotMatch(await page.locator('#sky-reading').innerText(),/%|GOES-19/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);
 await page.close();
 log.push('GOES report timing, same-point history, cloud gaps, dated imagery, refresh and inland switch passed');
}

async function run(){
 const browser=await chromium.launch({headless:true});
 const log=[];
 try{
  await checkDailyChanges(browser,log);
  await checkRadar(browser,log);
  await checkSatellite(browser,log);
  await checkWaters(browser,log);
  await checkDelayedChart(browser,log);
  await checkLocalReport(browser,log);
  for(const width of [320,390,1280]){
   for(const season of ['offseason','winter']){
    const page=await browser.newPage({viewport:{width,height:850},deviceScaleFactor:1});
    const errors=[]; const exports=[]; let apiCalls=0;
    page.on('pageerror',e=>errors.push(e.stack||String(e)));
    const inWinter=season==='winter';
    await page.clock.install({time:new Date(inWinter?clockStart:Date.parse('2026-10-22T17:00:00Z'))});
    await page.route('**/api/ice-now**',route=>{
      apiCalls++;
      const slug = new URL(route.request().url()).searchParams.get('region');
      const packet=data(inWinter,slug);
      if(inWinter)for(const row of Object.values(packet.observed.regions))row.validAt=new Date(clockStart-48*3600000+300000).toISOString();
      return route.fulfill(asJSON(packet));
    });
    await page.route('**/api/ice-history?*',route=>{
      const value=new URL(route.request().url()).searchParams.get('season');
      if(value==='2022')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false})});
      const y=Number(value);
      if(!/^\d{4}$/.test(value)||y<2015) return route.fulfill({status:400,body:'Bad year'});
      const historical=[
        {date:y+'-12-01',superior:3,michigan:5,huron:7,erie:4,ontario:2,stclair:12,total:5},
        {date:(y+1)+'-01-10',superior:31,michigan:42,huron:53,erie:61,ontario:24,stclair:72,total:38},
        {date:(y+1)+'-03-01',superior:22,michigan:29,huron:33,erie:27,ontario:16,stclair:31,total:24}
      ];
      return route.fulfill(asJSON({ok:true,seasonStartYear:y,seasonLabel:y+'–'+String(y+1).slice(2),series:historical}));
    });
    await page.route('**/api/ice',route=>route.fulfill(asJSON(cold)));
    await page.route('**/api/carto-basemap-config',route=>route.fulfill(asJSON({provider:'CARTO',key:'test-public-key'})));
    await page.route('https://api.weather.gov/**',route=>route.fulfill({status:503,body:'Unavailable'}));
    // Local pinned Leaflet exactly matches production 1.9.4 without CDN dependency.
    await page.route('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',route=>route.fulfill({
      status:200,contentType:'application/javascript',
      body:fs.readFileSync(require.resolve('leaflet/dist/leaflet.js'),'utf8')
    }));
    await page.route('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',route=>route.fulfill({
      status:200,contentType:'text/css',
      body:fs.readFileSync(require.resolve('leaflet/dist/leaflet.css'),'utf8')
    }));
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/RRkAAAAASUVORK5CYII=','base64');
    await page.route('https://mapservices.weather.noaa.gov/**',route=>{
      const u=new URL(route.request().url());
      if(u.pathname.endsWith('/export')){
        exports.push(u.toString());
        assert.equal(u.searchParams.get('layers'),'show:0');
        assert.equal(u.searchParams.get('bboxSR'),'3857');
        return route.fulfill({status:200,contentType:'image/png',body:png});
      }
      return route.abort();
    });
    await page.route('https://basemaps.cartocdn.com/**',route=>route.fulfill({status:200,contentType:'image/png',body:png}));
    await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({status:200,contentType:'image/png',body:png}));
    await page.route('https://www.glerl.noaa.gov/data/ice/glicd/jpgs/**',route=>{
      if(/20251201\.jpg|20261201\.jpg/.test(route.request().url()))
        return route.fulfill({status:404,body:'NOAA daily image unavailable'});
      return route.fulfill({status:200,contentType:'image/png',body:png});
    });
    await page.route('https://fonts.googleapis.com/**',route=>route.abort());
    await page.route('https://fonts.gstatic.com/**',route=>route.abort());
    await page.goto('http://127.0.0.1:8126/michigan-ice/',{waitUntil:'domcontentloaded'});
    await page.locator('#ice-freeze-explorer').waitFor({timeout:15000});
    await page.waitForFunction(()=>document.querySelector('#ice-ex-map')?.classList.contains('leaflet-container'));
    await page.locator('#ice-ex-reset').click();
    await page.locator('#ice-ex-fullscreen').click();
    await page.waitForFunction(()=>document.fullscreenElement?.id==='ice-ex-map-shell',{timeout:7000});
    const fullMap=await page.locator('#ice-ex-map').boundingBox();
    assert.ok(fullMap&&fullMap.height>500,'Fullscreen map did not expand over page overlays');
    await page.locator('#ice-ex-fullscreen').click();
    await page.waitForFunction(()=>document.fullscreenElement===null,{timeout:7000});
    await page.waitForFunction(()=>document.querySelector('#ice-ex-chart-value')?.textContent?.includes('2026') ||
      document.querySelector('#ice-ex-chart-value')?.textContent?.includes('2027'),{timeout:12000});
    assert.equal(errors.length,0,'Page JS error at '+width+' '+season+': '+errors.join('\n'));
    assert.match(await page.locator('#ice-ex-chart-value').textContent(),/Lake Huron/);
    const note=await page.locator('#ice-ex-timeline-note').textContent();
    assert.match(note,inWinter?/Current winter/:/Latest completed winter/);
    const chartPoints=await page.locator('#ice-ex-chart path').count();
    assert.ok(chartPoints>0,'SVG data trend missing');
    const slider=page.locator('#ice-ex-slider');
    assert.equal(await slider.isEnabled(),true);
    const frame=page.locator('#ice-ex-daily-image');
    await frame.waitFor({state:'visible',timeout:10000});
    const initialSrc=await frame.getAttribute('src');
    assert.match(initialSrc,inWinter?/\/2027\/20270301\.jpg$/:/\/2026\/20260301\.jpg$/);
    assert.match(await page.locator('#ice-ex-daily-status').textContent(),/actual NOAA GLERL daily mapped ice concentration/);
    assert.equal(await page.locator('#ice-ex-daily-source').isVisible(),true);
    const focusedStyle=await frame.evaluate(img=>img.style.transform);
    assert.match(focusedStyle,/scale\(2/);
    // This button must OPEN an actual large image, not only unzoom a thumbnail.
    const openAll=page.locator('#ice-ex-daily-mode');
    assert.equal(await openAll.isEnabled(),true);
    await openAll.click();
    const dialog=page.locator('#ice-ex-daily-dialog');
    assert.equal(await dialog.evaluate(el=>el.open),true,'All-lakes dialog did not open');
    assert.equal(await page.locator('[data-ice-large-lake="all"]').getAttribute('aria-pressed'),'true');
    const enlarged=page.locator('#ice-ex-modal-image');
    await enlarged.waitFor({state:'visible',timeout:8000});
    assert.match(await enlarged.evaluate(el=>el.style.transform),/scale\(1\)/);
    assert.equal(await enlarged.getAttribute('src'),initialSrc);
    await page.locator('[data-ice-large-lake="superior"]').click();
    assert.match(await enlarged.evaluate(el=>el.style.transform),/scale\(2/);
    assert.equal(await page.locator('[data-ice-large-lake="superior"]').getAttribute('aria-pressed'),'true');
    await page.locator('[data-ice-large-lake="ontario"]').click();
    assert.match(await page.locator('#ice-ex-modal-metric').textContent(),/Lake Ontario/);
    await page.locator('[data-ice-large-lake="all"]').click();
    assert.match(await enlarged.evaluate(el=>el.style.transform),/scale\(1\)/);
    await page.locator('#ice-ex-modal-slider').fill('0');
    assert.equal(await page.locator('#ice-ex-slider').inputValue(),'0','Expanded date slider must update the actual chart');
    await page.waitForFunction(()=>/not provided|unavailable/i.test(document.querySelector('#ice-ex-modal-status')?.textContent||''),null,{timeout:8000});
    assert.equal(await enlarged.isVisible(),false,'Missing historical frame must not leave stale large image');
    await page.locator('#ice-ex-modal-slider').fill('2');
    await enlarged.waitFor({state:'visible',timeout:8000});
    await page.locator('#ice-ex-modal-close').click();
    assert.equal(await dialog.evaluate(el=>el.open),false);
    await openAll.press('Enter');
    assert.equal(await dialog.evaluate(el=>el.open),true,'Keyboard activation failed');
    await page.keyboard.press('Escape');
    assert.equal(await dialog.evaluate(el=>el.open),false,'Escape did not close viewer');

    // Archived season persists across lake changes and synchronizes both viewers.
    const seasonSelect=page.locator('#ice-ex-season');
    assert.ok(await seasonSelect.locator('option').count()>=10,'Missing historical winter choices');
    await seasonSelect.selectOption('2023');
    await page.waitForFunction(()=>/2023–24/.test(document.querySelector('#ice-ex-chart-value')?.textContent||'') ||
      /Jan 10, 2024/.test(document.querySelector('#ice-ex-chart-value')?.textContent||''),null,{timeout:10000});
    assert.match(await page.locator('#ice-ex-chart-value').textContent(),/53%.*Lake Huron|53%.*Lake Erie|53%.*Lake St. Clair|53%/);
    assert.match(await page.locator('#ice-ex-daily-image').getAttribute('src'),/2024\/20240110\.jpg$/);
    await openAll.click();
    assert.equal(await page.locator('#ice-ex-modal-season').inputValue(),'2023');
    await page.locator('#ice-ex-modal-season').selectOption('2021');
    await page.waitForFunction(()=>/2022\/20220110\.jpg/.test(document.querySelector('#ice-ex-daily-image')?.getAttribute('src')||''),null,{timeout:10000});
    assert.equal(await seasonSelect.inputValue(),'2021');
    await page.locator('#ice-ex-modal-season').selectOption('2022');
    await page.waitForFunction(()=>/unavailable/i.test(document.querySelector('#ice-ex-season-status')?.textContent||''),null,{timeout:10000});
    assert.equal(await page.locator('#ice-ex-daily-image').isVisible(),false,
      'An unavailable archive must not reuse a previous winter image');
    await page.locator('#ice-ex-modal-season').selectOption('auto');
    await page.locator('#ice-ex-modal-close').click();
    await page.waitForFunction(()=>/2026|2027/.test(document.querySelector('#ice-ex-chart-value')?.textContent||''),null,{timeout:8000});


    await slider.fill('0');
    assert.match(await page.locator('#ice-ex-chart-value').textContent(),/4%/);
    await page.waitForFunction(()=>/did not provide|unavailable/i.test(document.querySelector('#ice-ex-daily-status')?.textContent||''),null,{timeout:10000});
    assert.equal(await frame.isVisible(),false,'A missing NOAA daily image must not show a previous date frame');
    assert.equal(await page.locator('#ice-ex-daily-source').isVisible(),false);
    await page.locator('#ice-ex-region').selectOption('lake-st-clair');
    await page.waitForFunction(()=>document.querySelector('#ice-ex-chart-value')?.textContent?.includes('Lake St. Clair'));
    assert.equal(await openAll.isEnabled(),true,'All-lakes viewer must work from Lake St. Clair');
    await openAll.click();
    assert.equal(await dialog.evaluate(el=>el.open),true);
    await page.locator('#ice-ex-modal-close').click();
    assert.match(await page.locator('#ice-ex-detail').getAttribute('href'),/lake-st-clair.html/);
    await slider.fill('0');
    assert.match(await page.locator('#ice-ex-chart-value').textContent(),/8%/);
    await page.locator('#ice-ex-play').click();
    await page.waitForTimeout(900);
    assert.notEqual(await slider.inputValue(),'0','Playback did not advance');
    await page.locator('#ice-ex-play').click().catch(()=>{});
    // The map must cover all five lakes plus a true Tawas Bay scope.
    for(const [slug,name] of [['lake-superior','Lake Superior'],['lake-michigan','Lake Michigan'],['lake-huron','Lake Huron'],['lake-erie','Lake Erie'],['lake-ontario','Lake Ontario'],['tawas-bay','Lake Huron']]) {
      await page.locator('#ice-ex-region').selectOption(slug);
      await page.waitForFunction(expected =>
        document.querySelector('#ice-ex-chart-heading')?.textContent?.includes(expected),name,{timeout:7000});
      assert.ok((await page.locator('#ice-ex-detail').getAttribute('href')).includes('ice-region='+slug),
        'Missing deep link '+slug);
      assert.match(await page.locator('#ice-ex-chart-value').textContent(),new RegExp(name));
      await page.waitForFunction(expected=>document.querySelector('#ice-ex-daily-status')?.textContent?.includes(expected),
        /20261201|20251201/.test(await frame.getAttribute('src')||'')?'NOAA':'NOAA',{timeout:6000});
      if(slug==='lake-superior')assert.match(await frame.evaluate(img=>img.style.transform),/scale\(2/);
      if(slug==='tawas-bay')assert.match(await page.locator('#ice-ex-map-type').textContent(),/Bay map/);
      if(slug.startsWith('lake-'))assert.match(await page.locator('#ice-ex-map-type').textContent(),/Whole-lake map extent/);
    }
    // Preserve existing region behavior and verify zoom still refreshes NOAA imagery.
    await page.locator('#ice-ex-region').selectOption('lake-st-clair');
    // In Lake St. Clair mode, NOAA's Great Lakes chart is deliberately shown whole;
    // the small lake's local ice state is not inferred from a cropped regional chart.
    assert.match(await frame.evaluate(img=>img.style.transform),/scale\(1\)/);
    if(inWinter){
      await page.waitForFunction(()=>!!document.querySelector('#ice-ex-map .leaflet-container') ||
        !!document.querySelector('#ice-ex-map.leaflet-container'));
      await page.waitForTimeout(850);
      assert.ok(exports.length>0,'Current NOAA map image not requested');
      const zoom=page.locator('#ice-ex-map .leaflet-control-zoom-in');
      const beforeZoom = exports.length;
      await zoom.click();
      // Leaflet zoom animation (~250ms) + NOAA request debounce (180ms) + image load.
      await page.waitForTimeout(1050);
      const currentZoom = await page.locator('#ice-ex-map').evaluate(el=>el.classList.contains('leaflet-container'));
      assert.equal(currentZoom,true,'Leaflet controls lost the map container');
      assert.ok(exports.length>beforeZoom,'Map zoom did not request a new NOAA extent; '+JSON.stringify({beforeZoom,afterZoom:exports.length}));
    }else{
      assert.equal(exports.length,0,'An off-season historical chart must not load live mapped ice');
      assert.match(await page.locator('#ice-ex-map-stamp').textContent(),/Off season/);
    }
    assert.match(await page.locator('#ice-freeze-explorer .ice-ex-limit').textContent(),/Not a safe-ice assessment/);
    const widthCheck=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,view:document.documentElement.clientWidth}));
    assert.ok(widthCheck.scroll<=widthCheck.view+2,
      'Horizontal overflow '+width+'px '+season+' '+JSON.stringify(widthCheck));
    await page.locator('#ice-freeze-explorer').screenshot({path:path.join(out,season+'-'+width+'.png')});
    if(inWinter && width!==320){
      const count=apiCalls;
      await page.clock.fastForward(360000);
      await page.waitForFunction(()=>/withheld/.test(document.querySelector('#ice-ex-map-stamp')?.textContent||''));
      assert.equal(await page.locator('#ice-ex-map .leaflet-image-layer').count(),0,'Expired overlay removed while tab remains open');
      assert.match(await page.locator('#ice-now-headline').textContent(),/observed 2026-11-30/,'Prior-day lake-wide evidence retains its explicit date');
      assert.match(await page.locator('#ice-now-grid').textContent(),/Stale \/ withheld/);
      assert.equal(await page.locator('#ice-ex-slider').isEnabled(),true,'Historical timeline remains usable');
      await page.clock.setSystemTime(new Date('2026-12-02T05:01:00Z'));
      await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
      assert.match(await page.locator('#ice-now-headline').textContent(),/unavailable or stale/);
      assert.match(await page.locator('#ice-ex-timeline-note').textContent(),/not current conditions/);
      await page.locator('#ice-ex-reset').click();
      assert.equal(await page.locator('#ice-ex-map .leaflet-image-layer').count(),0,'Expired overlay cannot return through map interaction');
      assert.equal(apiCalls,count,'Expiry makes no additional ice API requests');
      assert.equal(errors.length,0,'No browser exceptions during expiry');
    }
    log.push({width,season,maps:exports.length,continuousExpiry:inWinter&&width!==320});
    await page.close();
   }
  }
  // A daily NOAA table must stop calling yesterday's record "today" at
  // Detroit midnight even if the viewer's local browser time zone differs.
  const historyPage=await browser.newPage({viewport:{width:390,height:820},timezoneId:'America/Los_Angeles'});
  const historyErrors=[];historyPage.on('pageerror',e=>historyErrors.push(e.message));
  let historyCalls=0;
  await historyPage.clock.install({time:new Date(clockStart)});
  const historyRow={current:12.3,min:1,max:35,mean:10,rank:3,lowerCount:2,yearsOfRecord:5,lastYearValue:4.2,seasonPeak:{value:14,date:'2026-11-29'}};
  const lakes=Object.fromEntries(['superior','michigan','huron','erie','ontario','total'].map(k=>[k,historyRow]));
  await historyPage.route('**/api/ice',route=>{historyCalls++;return route.fulfill(asJSON({ok:true,history:{observedDate:'2026-11-30',offSeason:false,lakes,yearsAvailable:5}}));});
  await historyPage.route('https://fonts.googleapis.com/**',route=>route.abort());
  await historyPage.route('https://fonts.gstatic.com/**',route=>route.abort());
  await historyPage.goto('http://127.0.0.1:8126/michigan-ice/ice-cover-history.html',{waitUntil:'domcontentloaded'});
  await historyPage.waitForFunction(()=>document.querySelector('#hist-board')?.textContent.includes('12.3%'));
  const historyRequests=historyCalls;
  await historyPage.clock.fastForward(120000);
  assert.match(await historyPage.locator('#hist-detail').textContent(),/not today/);
  assert.doesNotMatch(await historyPage.locator('#hist-board').textContent(),/12\.3%/);
  assert.match(await historyPage.locator('#hist-board').textContent(),/Same date last ice year/);
  assert.equal(historyCalls,historyRequests,'Daily rollover does not poll the source');
  assert.equal(historyErrors.length,0,'History rollover has no browser errors');
  log.push({historyRollover:true,timezone:'America/Los_Angeles',noPolling:true});
  await historyPage.close();
  const failed=await browser.newPage({viewport:{width:390,height:820}});
  await failed.route('**/api/ice-now**',route=>route.fulfill({status:503,body:'Unavailable'}));
  await failed.route('**/api/ice',route=>route.fulfill(asJSON(cold)));
  await failed.route('**/api/carto-basemap-config',route=>route.fulfill({status:503,body:'Map key unavailable'}));
  await failed.route('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',route=>route.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(require.resolve('leaflet/dist/leaflet.js'),'utf8')}));
  await failed.route('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',route=>route.fulfill({status:200,contentType:'text/css',body:fs.readFileSync(require.resolve('leaflet/dist/leaflet.css'),'utf8')}));
  await failed.route('https://tile.openstreetmap.org/**',route=>route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/RRkAAAAASUVORK5CYII=','base64')}));
  await failed.route('https://api.weather.gov/**',route=>route.fulfill({status:503,body:'Unavailable'}));
  await failed.goto('http://127.0.0.1:8126/michigan-ice/?ice-region=tawas-bay',{waitUntil:'domcontentloaded'});
  assert.equal(await failed.locator('#ice-ex-region').inputValue(),'tawas-bay');
  await failed.locator('#ice-freeze-explorer').waitFor({timeout:10000});
  await failed.waitForFunction(()=>/NOAA ice data unavailable/.test(document.querySelector('#ice-ex-map-stamp')?.textContent||''),null,{timeout:10000});
  await failed.waitForFunction(()=>document.querySelector('#ice-ex-map')?.classList.contains('leaflet-container'),{timeout:10000});
  await failed.waitForFunction(()=>/OpenStreetMap/.test(document.querySelector('#ice-ex-basemap-status')?.textContent||''),{timeout:10000});
  await failed.locator('#ice-ex-reset').click();
  assert.equal(await failed.locator('#ice-ex-map .leaflet-control-zoom-in').count(),1,'Map must work while NOAA and CARTO are unavailable');
  assert.match(await failed.locator('#ice-freeze-explorer').textContent(),/Not a safe-ice assessment/);
  await failed.close();

  // Historical inland lake table: real rendered acceptance at Experience OS widths.
  for(const width of [360,390,768,1440]){
    const p=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
    await p.clock.install({time:new Date('2026-12-09T17:00:00Z')});
    await p.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
    await p.goto('http://127.0.0.1:8126/michigan-ice/',{waitUntil:'domcontentloaded'});
    const section=p.locator('#typical-freeze-section');
    await section.waitFor();
    assert.equal(await section.locator('tbody tr').count(),28);
    assert.match(await section.locator('p').first().textContent(),/Not current ice conditions, a forecast, or a safety assessment/);
    assert.match(await section.locator('#sanford-climatology-note').textContent(),/May 8, 2026/);
    assert.match(await section.locator('#typical-freeze-note').textContent(),/root mean square error/);
    assert.match(await section.locator('tr').filter({hasText:'Houghton Lake'}).textContent(),/Between historical freeze and ice-out windows/);
    assert.equal(await section.locator('[data-f=typical-now] .badge').count(),28);
    const scroll=section.getByRole('region',{name:'Historical modeled inland lake ice dates'});
    assert.equal(await scroll.getAttribute('tabindex'),'0');
    const sizes=await scroll.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth,body:document.documentElement.scrollWidth}));
    assert.ok(sizes.body<=width+1,'Table must not create page-level horizontal overflow at '+width);
    await section.locator('h2').scrollIntoViewIfNeeded();
    await p.screenshot({path:path.join(out,'inland-history-intro-'+width+'.png')});
    if(sizes.scroll>sizes.client){await scroll.evaluate(el=>el.scrollLeft=el.scrollWidth);assert.ok(await scroll.evaluate(el=>el.scrollLeft)>0,'Final column reachable');await scroll.evaluate(el=>el.scrollLeft=0);}
    await section.screenshot({path:path.join(out,'inland-history-'+width+'.png')});
    await p.close();
    log.push({inlandHistoryWidth:width,rows:28,calendarOnly:true});
  }
  const staticPage=await browser.newPage({viewport:{width:390,height:900},javaScriptEnabled:false});
  await staticPage.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await staticPage.goto('http://127.0.0.1:8126/michigan-ice/',{waitUntil:'domcontentloaded'});
  assert.equal(await staticPage.locator('#typical-freeze-table tbody tr').count(),28);
  assert.match(await staticPage.locator('#typical-freeze-section').textContent(),/Not current ice conditions/);
  assert.match(await staticPage.locator('#sanford-climatology-note').textContent(),/May 8, 2026/);
  const links=await staticPage.locator('#water-picker a[href*="/regions/"]').evaluateAll(nodes=>nodes.map(a=>a.href));
  assert.equal(links.length,7);
  assert.equal(new Set(links.map(link=>new URL(link).pathname)).size,6);
  assert.ok(links.some(link=>link.includes('ice-region=mullett-lake')));
  assert.ok(await staticPage.locator('#water-picker').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  await staticPage.screenshot({path:path.join(out,'water-nojs-390.png')});
  await staticPage.locator('.ice-directory summary').click();
  assert.equal(await staticPage.locator('.ice-directory a[href^="tel:"]').count(),23);
  assert.ok(await staticPage.locator('.ice-directory').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await staticPage.close();
  log.push({inlandHistoryNoJS:true});
  console.log(JSON.stringify({result:'PASS',cases:log,missingData:'PASS'},null,2));
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
