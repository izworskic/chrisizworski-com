#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'../public');
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 let file;
 try{file=path.resolve(ROOT,'.'+decodeURIComponent(pathname.endsWith('/')?pathname+'index.html':pathname));}catch{res.writeHead(400);res.end();return;}
 if(!file.startsWith(ROOT+path.sep)){res.writeHead(403);res.end();return;}
 fs.readFile(file,(err,bytes)=>{
  if(err){res.writeHead(404);res.end('missing');return;}
  res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 });
});
const reports=[
 {name:'Sault Snowmobile Association',scope:'Sault / Brimley / Kinross',url:'https://misorva.org/trail-reports/sault-snowmobile-association/',state:'STALE',reportedAt:'2026-01-15',reportAgeDays:302,lastGroomedAt:null,groomingFreshness:'NOT_CURRENT',condition:null},
 {name:'Paradise Area Night Riders',scope:'Paradise / Whitefish Point',url:'https://misorva.org/trail-reports/paradise-area-night-riders/',state:'RECENT',reportedAt:'2026-11-13',reportAgeDays:0,lastGroomedAt:'2026-11-13',groomingFreshness:'NOT_CURRENT',condition:null},
 {name:'Tahquamenon Snowmobile Association',scope:'Newberry / Tahquamenon area',url:'https://misorva.org/trail-reports/tahquamenon-snowmobile-association/',state:'UNAVAILABLE',reportedAt:null,reportAgeDays:null,lastGroomedAt:null,groomingFreshness:'NOT_CURRENT',condition:null}
];
const fixture={region:'eastern-up',checkedAt:'2026-11-13T21:00:00Z',reports,totals:{monitored:3,available:2,recent:1,stale:1}};
(async()=>{
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const [name,width,height] of [['mobile390',390,844],['desktop1440',1440,900]]){
   const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
   const page=await ctx.newPage(),errors=[];
   await page.clock.install({time:new Date(fixture.checkedAt)});
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://unpkg.com/**',route=>route.fulfill({status:200,body:'',contentType:'text/javascript'}));
   await page.route('https://www.googletagmanager.com/**',route=>route.abort());
   await page.route('https://pagead2.googlesyndication.com/**',route=>route.abort());
   await page.route('**/api/snowmobile?**',route=>route.fulfill({status:503,contentType:'application/json',body:'{"error":"fixture source down"}'}));
   await page.route('**/api/snowmobile-local-reports**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(fixture)}));
   const url='http://127.0.0.1:'+server.address().port+'/snowmobile/regions/eastern-up.html';
   const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
   assert.equal(response.status(),200);
   await page.waitForFunction(()=>document.querySelectorAll('#localClubReports .club-wire-card').length===3,{timeout:15000});
   const cards=await page.locator('#localClubReports .club-wire-card').allTextContents();
   assert.match(cards[0],/Old report — do not use as current conditions/);
   assert.match(cards[0],/Jan 15, 2026/);
   assert.doesNotMatch(cards[0],/Excellent|Good/,'old excellent not shown as current');
   assert.match(cards[1],/Published within 3 days/);
   assert.doesNotMatch(cards[1],/Club condition:.*Good/,'pre-season report cannot become ride advice');
   assert.match(cards[2],/Source could not be checked/);
   assert.match(await page.locator('#localClubStatus').innerText(),/source-check time is not a trail observation date/i);
   assert.equal(await page.locator('#localClubReports a[data-club-wire]').count(),3);
   assert.equal(await page.locator('#routeStops').isHidden(),true,'local reports must not create route stops');
   const bbox=await page.locator('#localClubReports .club-wire-card').first().boundingBox();
   assert.ok(bbox&&bbox.x>=0&&bbox.x+bbox.width<=width+3,name+' report cards exceed viewport');
   // A recently stamped wrapper over last year's narrative must not show
   // a green/current condition. The visitor must see both dates.
   await page.unroute('**/api/snowmobile-local-reports**');
   const conflictFixture={...fixture,reports:fixture.reports.map((r,i)=>i===0?{...r,state:'DATE_CONFLICT',reportedAt:'2026-11-13',reportAgeDays:0,narrativeAt:'2025-01-13',dateConflict:true,condition:null,groomingFreshness:'NOT_CURRENT'}:r),totals:{...fixture.totals,recent:1,stale:1,conflicts:1}};
   await page.route('**/api/snowmobile-local-reports**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(conflictFixture)}));
   await page.reload({waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#localClubReports .club-wire-card')?.textContent?.includes('Report header and narrative dates disagree'),{timeout:15000});
   const flagged=await page.locator('#localClubReports .club-wire-card').first().innerText();
   assert.match(flagged,/Older narrative date: Jan 13, 2025/);
   assert.doesNotMatch(flagged,/Club condition:\\s*Good/,'conflicting source must never appear as current GOOD');
   assert.match(await page.locator('#localClubStatus').innerText(),/report header\/narrative date conflict requires manual review/i);
   // Induce an upstream error after reload, ensure no guessed stale HTML.
   await page.unroute('**/api/snowmobile-local-reports**');
   await page.route('**/api/snowmobile-local-reports**',route=>route.fulfill({status:503,contentType:'application/json',body:'{"error":"MISORVA down"}'}));
   await page.reload({waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>document.querySelector('#localClubStatus')?.textContent?.includes('could not be checked'),{timeout:15000});
   assert.equal(await page.locator('#localClubReports .club-wire-card').count(),0,'no stale cards on fail');
   assert.ok((await page.locator('#localClubStatus').innerText()).includes('MISORVA groomer directory'));
   // New visitor search: type a name, distinguish nearby Census places,
   // navigate to an existing verified DNR town answer without a city dropdown.
   const origin=page.locator('#originPreset');
   assert.equal(await origin.getAttribute('type'),'search');
   await origin.fill('Frederic');
   await page.locator('#originPresetResults [role="option"]').first().waitFor({timeout:15000});
   const labels=await page.locator('#originPresetResults [role="option"]').allTextContents();
   assert.ok(labels.some(x=>x.startsWith('Frederic, MI')),name+' missing source-backed unincorporated Frederic');
   await page.locator('#originPresetResults [role="option"]').filter({hasText:'Frederic, MI'}).first().click();
   assert.equal(await origin.inputValue(),'Frederic, MI');
   await origin.fill('Bay City');
   await page.locator('#originPresetResults [role="option"]').first().waitFor({timeout:15000});
   const sharedNames=await page.locator('#originPresetResults [role="option"]').allTextContents();
   assert.ok(sharedNames.some(x=>x==='Bay City, MI')&&sharedNames.some(x=>x==='Bay City, WI'),
     name+' must preserve same-name geographic ambiguity');
   await page.goto('http://127.0.0.1:'+server.address().port+'/snowmobile/',{waitUntil:'domcontentloaded',timeout:30000});
   const town=page.locator('#snow-town-query');
   await town.fill('Frederic');
   await page.locator('#snow-town-query-results [role="option"]').filter({hasText:'Frederic, MI'}).first().waitFor({timeout:15000});
   await page.locator('#snow-town-query-results [role="option"]').filter({hasText:'Frederic, MI'}).first().click();
   await page.waitForURL(/\/snowmobile\/regions\/grayling-gaylord\.html#trail-conditions-near-frederic$/,{timeout:15000});
   assert.ok(await page.locator('#trail-conditions-near-frederic').count(),name+' missing the actual regional town answer');
   const layout=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));
   assert.ok(layout.scroll<=layout.width+3,name+' regional town view causes horizontal overflow');
   assert.ok(errors.length===0,name+' JS errors: '+errors.join(' | '));
   // Separate actual regional UI replay: a fresh bundle, near-expiry route,
   // calendar-day rollover and club check-age expiration have different clocks.
   const live=await ctx.newPage(),expiryErrors=[];
   live.on('pageerror',e=>expiryErrors.push(e.message));
   const start=Date.parse('2026-12-05T04:59:00Z');
   await live.clock.install({time:new Date(start)});
   const at=ms=>new Date(start+ms).toISOString();
   let regionCalls=0,clubCalls=0;
   const feature=(id,coords)=>({type:'Feature',properties:{id,trailNetwork:'QA trail',band:'GOOD',score:80},geometry:{type:'LineString',coordinates:coords}});
   const junction=(id,lon,lat)=>({type:'Feature',properties:{id,label:'QA trail '+id,component:0},geometry:{type:'Point',coordinates:[lon,lat]}});
   const region={key:'eastern-up',hubTown:'Sault Ste. Marie',route:{band:'GOOD',score:80,confidence:90,legalVerification:'CURRENT_LAYER_CHECKED'},closures:{verified:true,matched:{features:[]}},
     scoredGeometry:{type:'FeatureCollection',features:[feature('qa',[[-84.5,46.3],[-84.4,46.4]])]},routeJunctions:{type:'FeatureCollection',features:[junction('a',-84.5,46.3),junction('b',-84.4,46.4)]},mapCenter:[46.35,-84.45],weather:{},segments:[],reports:[]};
   const bundle={region,generatedAt:at(0),season:{active:true},sources:[{name:'Official DNR',url:'https://www.michigan.gov/dnr',authority:'DNR'}]};
   const club={...fixture,checkedAt:at(0),reports:fixture.reports.map((r,i)=>i===1?{...r,reportedAt:'2026-12-01',lastGroomedAt:'2026-12-01',condition:'Good',groomingFreshness:'RECENT'}:r)};
   await live.route('**/api/snowmobile?**',route=>{regionCalls++;return route.fulfill({status:200,json:bundle});});
   await live.route('**/api/snowmobile-local-reports**',route=>{clubCalls++;return route.fulfill({status:200,json:club});});
   await live.route('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(require.resolve('leaflet/dist/leaflet.js'),'utf8')}));
   await live.route('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',route=>route.fulfill({status:200,contentType:'text/css',body:fs.readFileSync(require.resolve('leaflet/dist/leaflet.css'),'utf8')}));
   await live.route('https://tile.openstreetmap.org/**',route=>route.abort());
   await live.route('https://www.googletagmanager.com/**',route=>route.abort());
   await live.route('https://pagead2.googlesyndication.com/**',route=>route.abort());
   await live.goto(url,{waitUntil:'domcontentloaded'});
   await live.waitForFunction(()=>document.querySelector('#status')?.textContent==='GOOD'&&document.querySelectorAll('.route-junction').length===2&&document.querySelectorAll('.club-wire-card').length===3);
   assert.match(await live.locator('#localClubReports').innerText(),/Club condition: Good/);
   // Simulate a separately assembled route receipt without another provider request.
   await live.evaluate(stamp=>{
     ROUTE_EVIDENCE_AT=stamp;LAST_ROUTE_EXPORT={generatedAt:stamp};const host=document.querySelector('#routeResult');host.hidden=false;host.innerHTML='<p>QA computed route decision</p>';checkRegionFreshness();
   },at(-19*60000));
   const initial=[regionCalls,clubCalls];
   await live.clock.fastForward(120000);
   assert.equal(await live.locator('#routeResult').isHidden(),true,'Expired route retired before region snapshot');
   assert.equal(await live.evaluate(()=>LAST_ROUTE_EXPORT),null);
   assert.equal(await live.locator('#status').innerText(),'GOOD','Regional bundle remains eligible');
   assert.match(await live.locator('#localClubReports').innerText(),/Published 4–7 days ago/,'Detroit midnight downgrades report independently');
   assert.equal(await live.locator('.club-wire-condition').count(),0);
   if(width===390)await live.clock.fastForward(20*60000);
   else{await live.clock.setSystemTime(new Date(start+22*60000));await live.evaluate(()=>window.dispatchEvent(new Event('pageshow')));}
   assert.equal(await live.locator('#status').innerText(),'DATA STALE');
   assert.equal(await live.locator('.route-junction').count(),0,'Stale map junctions removed');
   assert.equal(await live.locator('#routeModeToggle').isDisabled(),true);
   assert.equal(await live.locator('#score').innerText(),'');
   assert.match(await live.locator('#drive').innerText(),/No riding recommendation/);
   assert.equal(await live.locator('#sources a').count(),1,'Official source remains available');
   assert.match(await live.locator('#localClubReports').innerText(),/Published 4–7 days ago/,'Club desk survives region expiry');
   await live.clock.fastForward(11*60000);
   assert.match(await live.locator('#localClubStatus').innerText(),/source-check evidence expired/);
   assert.equal(await live.locator('#localClubReports a').count(),3,'Dated report links survive expiry');
   assert.deepEqual([regionCalls,clubCalls],initial,'Local expiry adds no API requests');
   assert.deepEqual(expiryErrors,[]);
   // Keweenaw only: the first pre-drive decision surface separates numbered
   // operator dates from legal DNR records and staging, including source loss.
   const field=await ctx.newPage(),fieldErrors=[];
   field.on('pageerror',e=>fieldErrors.push(e.message));
   const fieldNow='2026-12-03T14:00:00Z';
   const fieldKey='keweenaw-copper-country';
   await field.clock.install({time:new Date(fieldNow)});
   let mode='fresh',fieldClubCalls=0;
   const official={...region,key:fieldKey,hubTown:'Houghton',route:{band:'UNKNOWN',legalVerification:'CURRENT_LAYER_CHECKED'},
     closures:{verified:true,matched:{features:[feature('official-closure',[[-84.5,46.3],[-84.4,46.4]])]}}};
   let fieldRegionCalls=0;
   await field.route('**/api/snowmobile?**',route=>{
    fieldRegionCalls++;
    return mode==='missing'?route.fulfill({status:503,json:{error:'fixture'}}):
     route.fulfill({status:200,json:{...bundle,generatedAt:fieldNow,region:official}});
   });
   await field.route('**/api/snowmobile-local-reports**',route=>{
    fieldClubCalls++;
    return mode==='missing'?route.fulfill({status:503,json:{error:'fixture'}}):route.fulfill({status:200,json:{
     region:fieldKey,checkedAt:mode==='stale'?'2026-12-03T13:00:00Z':fieldNow,
     reports:[{kind:'direct-club',name:'Keweenaw Snowmobile Club',url:'https://www.keweenawsnowmobileclub.com/trail-conditions/',state:'RECENT',reportedAt:'2026-12-03',
      bridgeClosure:{date:'2026-12-03'},numberedTemporaryNotice:{date:'2026-12-01',trailIds:['122']},
      numberedGrooming:{date:'2026-12-03',trailIds:['17']},numberedSeasonNotice:{date:'2026-11-25',trailIds:['120','132W']}}]
    }});
   });
   for(const file of ['leaflet.js','leaflet.css'])await field.route('https://unpkg.com/leaflet@1.9.4/dist/'+file,route=>route.fulfill({status:200,
    contentType:file.endsWith('.js')?'text/javascript':'text/css',body:fs.readFileSync(require.resolve('leaflet/dist/'+file),'utf8')}));
   await field.route('https://tile.openstreetmap.org/**',route=>route.abort());
   await field.route('https://www.googletagmanager.com/**',route=>route.abort());
   await field.route('https://pagead2.googlesyndication.com/**',route=>route.abort());
   const fieldUrl=url.replace('eastern-up',fieldKey);
   await field.goto(fieldUrl,{waitUntil:'domcontentloaded'});
   await field.waitForFunction(()=>document.querySelector('#keweenawGrooming').textContent.includes('17 as groomed'));
   await field.waitForFunction(()=>document.querySelector('#closureVerify').textContent.includes('1 record matched'));
   const more=field.locator('#keweenawFieldCheck summary');
   await more.click();
   assert.ok(await field.locator('#keweenawGrooming').isVisible());
   assert.match(await field.locator('#keweenawGrooming').innerText(),/Dec 3, 2026.*Trail 17.*Listed trails only/);
   assert.match(await field.locator('#keweenawNotice').innerText(),/Nov 25, 2026.*120, 132W.*Verify separately with DNR/);
   await more.click();
   assert.match(await field.locator('#keweenawNotice').innerText(),/Dec 3, 2026.*Lift Bridge.*Dec 1, 2026.*Trail 122/);
   const geometry=await field.evaluate(()=>{
    const h=document.getElementById('keweenaw-field-title').getBoundingClientRect();
    const m=document.getElementById('map').getBoundingClientRect();
    const brief=document.getElementById('keweenawFieldCheck').getBoundingClientRect();
    return {heading:h.top,map:m.top,height:brief.height,viewport:innerHeight,width:innerWidth,scroll:document.documentElement.scrollWidth};
   });
   assert.ok(geometry.heading<geometry.viewport&&geometry.heading<geometry.map,name+' field check must precede map on first screen');
   assert.ok(geometry.height<=440&&geometry.map<=geometry.viewport-180,name+' compact check must keep the next map easily reachable: '+JSON.stringify(geometry));
   assert.ok(geometry.scroll<=geometry.width+3,name+' field check must not add horizontal overflow');
   assert.deepEqual([fieldClubCalls,fieldRegionCalls],[1,1],'field check adds no source request');
   const mapLink=field.getByRole('link',{name:'Jump to trail map'});
   assert.ok((await mapLink.boundingBox()).y<geometry.viewport,name+' map shortcut must be on the first screen');
   await mapLink.focus();await mapLink.press('Enter');
   assert.ok(field.url().endsWith('#map'));
   const staging=field.locator('[data-keweenaw-action="staging"]');
   await staging.focus();await staging.press('Enter');
   assert.ok(field.url().endsWith('#parkingPlanner'));
   const actions=await field.evaluate(()=>window.dataLayer.filter(x=>x[1]==='snowmobile_keweenaw_field_check').map(x=>x[2]));
   assert.deepEqual(actions,[{action:'map'},{action:'staging'}],'only fixed action value is reported');
   mode='stale';await field.reload({waitUntil:'domcontentloaded'});
   await field.waitForFunction(()=>document.querySelector('#localClubStatus').textContent.includes('expired'));
   await more.click();
   assert.doesNotMatch(await field.locator('#keweenawGrooming').innerText(),/groomed that day/);
   assert.doesNotMatch(await field.locator('#keweenawNotice').innerText(),/132W|122|reported closed/);
   mode='missing';await field.reload({waitUntil:'domcontentloaded'});
   await field.waitForFunction(()=>document.querySelector('#keweenawNotice').textContent.includes('does not mean trails are open'));
   await more.click();
   assert.match(await field.locator('#keweenawGrooming').innerText(),/No current numbered club grooming observation verified/);
   assert.match(await field.locator('#closureVerify').innerText(),/not checked|unavailable|not confirmed/i);
   assert.deepEqual(fieldErrors,[]);
   await field.close();

   await live.close();
   console.log('PASS '+name+' separate route, region, club and calendar clocks; real Leaflet layer removal; no polling');
   console.log('PASS '+name+' local-source report dates, offseason/stale suppression, source outage, route independence, responsive layout');
   await ctx.close();
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
