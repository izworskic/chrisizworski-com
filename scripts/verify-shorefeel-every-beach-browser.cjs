#!/usr/bin/env node
'use strict';
// Render all 96 curated shoreline detail pages at four widths. Synthetic fixtures
// validate the client contract and interactions, not upstream forecast accuracy.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.SHORE_PW_MODULE||'playwright');
const root=path.resolve(__dirname,'../public'),dataRoot=path.resolve(__dirname,'../data');
const output=path.resolve(process.env.SHORE_QA_OUTPUT||'artifacts/shorefeel-beach-qa');
const NOW=Date.parse('2026-07-15T12:30:00Z'),H=3600000,NOW_ISO=new Date(NOW).toISOString();
fs.mkdirSync(output,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const mi=JSON.parse(fs.readFileSync(path.join(dataRoot,'beaches.json'),'utf8')).beaches;
const us=JSON.parse(fs.readFileSync(path.join(dataRoot,'shorefeel-us-coast.json'),'utf8')).beaches;
const ca=JSON.parse(fs.readFileSync(path.join(dataRoot,'shorefeel-canada-ontario.json'),'utf8')).locations;
function coords(b,region){return region==='ca'?b.reference:region==='mi'?{lat:b.lat,lon:b.lng}:{lat:b.lat,lon:b.lon};}
const cases=[
 ...mi.map(b=>({region:'mi',slug:b.slug,name:b.name,lake:b.lake,swimming:b.swimming!==false,...coords(b,'mi'),path:'/great-lakes-beaches/'+b.slug+'/'})),
 ...us.map(b=>({region:'us',slug:b.slug,name:b.name,lake:b.lake,swimming:true,...coords(b,'us'),path:'/great-lakes-beaches/around-the-lakes/'+b.slug+'/'})),
 ...ca.map(b=>({region:'ca',slug:b.slug,name:b.name,lake:b.lake,swimming:true,...coords(b,'ca'),path:'/great-lakes-beaches/canada/'+b.slug+'/'}))
];
assert.equal(mi.length,50,'Michigan detail catalog');assert.equal(us.length,16,'U.S. detail catalog');assert.equal(ca.length,30,'Ontario detail catalog');
assert.equal(cases.length,96,'all 96 curated shoreline pages');assert.equal(new Set(cases.map(x=>x.path)).size,96,'unique detail routes');
const bySlug=new Map(cases.map(c=>[c.slug,c]));
let activeCase=cases[0],mode='normal';
function hashId(id){return [...String(id)].reduce((n,c)=>n+c.charCodeAt(0),0)%17;}
function canonicalLake(value){const s=String(value||'').toLowerCase();if(s.includes('superior'))return 'Lake Superior';if(/michigan|green bay|grand traverse bay|little traverse bay|sturgeon bay/.test(s))return 'Lake Michigan';if(/huron|saginaw bay|georgian bay|thunder bay|north channel/.test(s))return 'Lake Huron';if(/erie|maumee bay|sandusky bay|presque isle bay/.test(s))return 'Lake Erie';if(/ontario|bay of quinte|hamilton harbour|toronto harbour|presqu.?ile bay/.test(s))return 'Lake Ontario';return null;}
function waterFor(c){
 if(mode==='water-missing'||!c||!canonicalLake(c.lake))return null;
 const lat=Number.isFinite(c?.lat)?c.lat:44,lon=Number.isFinite(c?.lon)?c.lon:-84;
 return {kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,observedAt:new Date(NOW-6*H).toISOString(),distanceKm:1.2,sampleLat:lat+.002,sampleLon:lon+.002,waterbodyVerified:true,waterbody:canonicalLake(c.lake),waterbodySource:'NHD-derived Great Lakes shoreline fixture'};
}
function hoursFor(offset=0){
 return Array.from({length:12},(_,i)=>({validAt:new Date(NOW+(i+1)*H).toISOString(),airF:60+offset+2*i,feelsLikeF:58+offset+2*i,method:'Source forecast apparent temperature',windMph:3+Math.abs(5-i)*1.2,windFrom:['W','WSW','SW','S','SE','E','NE','N'][i%8]}));
}
function issueFor(provider){return new Date(NOW-(mode==='stale'?(provider==='ECCC'?26:20):.5)*H).toISOString();}
function rowFor(id,c=bySlug.get(String(id).split(':').slice(1).join(':'))){
 const provider=c?.region==='ca'||String(id).startsWith('ca:')?'ECCC':'NWS',offset=hashId(id),hours=hoursFor(offset);
 return {id,lake:c?.lake||null,status:mode==='upcoming'&&provider==='ECCC'?'upcoming':'forecast-based',provider,
  issuedAt:issueFor(provider),validAt:hours[0].validAt,airF:hours[0].airF,feelsLikeF:hours[0].feelsLikeF,
  windMph:hours[0].windMph,windFrom:hours[0].windFrom,method:provider==='ECCC'?'ECCC apparent temperature':'NWS apparent temperature',
  timezone:provider==='ECCC'?'America/Toronto':'America/Detroit',
  forecastReference:provider==='ECCC'?{kind:'city-area',name:'Sault Ste. Marie',distanceKm:14}:{kind:'land-area',name:'NWS forecast grid'},
  water:waterFor(c),hours:mode==='stale'?hours.map(h=>({...h,validAt:new Date(NOW-2*H).toISOString()})):hours};
}
function packet(id,c){return {version:'shorefeel-2.0',mode:'detail',results:[rowFor(id,c)]};}
function legacyUS(slug,c){
 const r=rowFor('us:'+slug,c);return {status:r.status==='upcoming'?'forecast-based':r.status,beach:slug,lake:c?.lake||r.lake,asOf:r.validAt,issuedAt:r.issuedAt,
  airF:r.airF,feelsLikeF:r.feelsLikeF,windMph:r.windMph,windFrom:r.windFrom,method:r.method,timezone:r.timezone,
  forecastUrl:null,hours:r.hours,shorelineRealFeel:{water:r.water}};
}
function legacyCA(slug,c){
 const r=rowFor('ca:'+slug,c);return {status:'forecast-based',beach:slug,lake:c?.lake||r.lake,validAt:r.validAt,forecastIssueAt:r.issuedAt,
  temperatureC:(r.airF-32)*5/9,apparentC:(r.feelsLikeF-32)*5/9,windKmh:r.windMph*1.609344,windDirection:r.windFrom,
  method:r.method,timezone:r.timezone,isUpcoming:mode==='upcoming',forecastPlace:'Sault Ste. Marie',forecastDistanceKm:14,
  hours:r.hours,shorelineRealFeel:{water:r.water}};
}
function beachReport(c){
 return {generated_at:NOW_ISO,season:{active:false,starts_on:'2027-05-15'},daily_top_slugs:[],active_nws_alerts:[],
  sources:{beachguard:{label:'Michigan BeachGuard',status:'unavailable',active_alert_count:null},
   weather:{label:'NWS point forecast',status:'available',active_alert_count:null},
   buoys:{label:'NOAA buoy observations',status:'unavailable',active_alert_count:null},
   hazards:{label:'NWS alerts',status:'unavailable',active_alert_count:null},
   swim_risk:{label:'NWS surf zone forecast',status:'unavailable',active_alert_count:null}},
  beaches:[{slug:c.slug,name:c.name,lake:c.lake,rating:{label:'Evidence incomplete',score:null,reasons:['Synthetic browser fixture; no beach-safety score is inferred.']},
   weather:{today:{temperature_max_f:70,precipitation_probability_max:10,wind_gusts_max_mph:14}},
   lake_conditions:{fresh:false,water_temp_f:null,wave_height_ft:null},
   water_quality:{state:'unavailable',status:'unavailable',official_url:'https://mienviro.michigan.gov/nsite/beach/map/results'},
   swim_risk:{state:'unavailable',status:'unavailable',official_url:'https://www.weather.gov/greatlakes/beachhazards'},
   posted_flag:{state:'unknown',status:'unknown',label:'Check posted flag on arrival',official_url:'https://www.michigan.gov/dnr/education/safety-info/beach-safety'},hazards:[]}]};
}
async function fulfill(route,data,status=200){return route.fulfill({status,contentType:'application/json; charset=utf-8',body:JSON.stringify(data)});}
const server=http.createServer((req,res)=>{
 try{const u=new URL(req.url,'http://127.0.0.1');let file=path.resolve(root,'.'+decodeURIComponent(u.pathname));
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
  if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
 }catch{res.writeHead(404);res.end('not found');}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const widths=[360,390,768,1440],report={totalPages:cases.length,widths,rendered:0,interactions:[],degraded:[],screenshots:[],decisionSamples:[]};
 const miRep=cases.find(c=>c.region==='mi'&&c.slug==='bay-city-state-park')||cases.find(c=>c.region==='mi'&&c.swimming);
 const usRep=cases.find(c=>c.region==='us'),caRep=cases.find(c=>c.region==='ca');
 try{
  for(const width of widths){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
   const page=await context.newPage();let pageErrors=[];
   page.on('pageerror',e=>pageErrors.push(String(e)));await page.clock.install({time:new Date(NOW)});
   await page.route('**/api/beaches**',route=>fulfill(route,beachReport(activeCase)));
   await page.route('**/api/shorefeel-us**',async route=>{
    const u=new URL(route.request().url()),id=u.searchParams.get('id'),ids=u.searchParams.get('ids'),slug=u.searchParams.get('beach');
    if(mode==='outage')return fulfill(route,{error:'synthetic source outage'},503);
    if(id)return fulfill(route,packet(id,bySlug.get(id.split(':').slice(1).join(':'))));
    if(ids)return fulfill(route,{version:'shorefeel-2.0',results:ids.split(',').map(x=>rowFor(x,bySlug.get(x.split(':').slice(1).join(':'))))});
    if(slug){const c=bySlug.get(slug)||activeCase;return fulfill(route,c.region==='ca'?legacyCA(slug,c):legacyUS(slug,c));}
    return fulfill(route,{error:'unknown query'},400);
   });
   await page.route('**/api/shorefeel-ca**',async route=>{
    const u=new URL(route.request().url()),slug=u.searchParams.get('beach');
    if(mode==='outage')return fulfill(route,{error:'synthetic source outage'},503);
    const c=bySlug.get(slug)||activeCase;return fulfill(route,legacyCA(slug,c));
   });
   await page.route('https://**/*',route=>route.abort());
   for(const c of cases){
    activeCase=c;mode='normal';pageErrors=[];
    const navigationStarted=Date.now();
    await page.goto(origin+c.path,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('[data-sf-day-planner]',{timeout:12000});
    // Measure the actual first screen only after the injected planner stylesheet and fonts have loaded.
    await page.waitForFunction(()=>{
     const link=document.getElementById('sf-day-style');return !!link&&!!link.sheet;
    },null,{timeout:10000});
    await page.evaluate(()=>document.fonts.ready);
    // Each route is a fresh visitor journey; previous page interactions must not carry scroll into it.
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const readyMs=Date.now()-navigationStarted;
    const panel=page.locator('[data-sf-day-planner]');
    assert.equal(await panel.count(),1,c.path+' one primary forecast panel');
    const heading=(await panel.locator('h3').innerText()).trim();
    if(c.slug==='wenonah-park'){
     assert.equal(heading,'Waterfront weather','Wenonah is not a swimming beach');
     assert.equal(await panel.locator('select').count(),0,'no beach-hour picker for non-swimming waterfront');
    }else{
     assert.equal(heading,'Beach Day Forecast',c.path+' unified heading');
     assert.equal(await panel.locator('select').count(),1,c.path+' hourly selector');
     assert.equal(await panel.locator('option').count(),12,c.path+' twelve source forecast hours');
     const provider=await panel.locator('.sf-day-provider').innerText();
     assert.ok(provider.includes(c.region==='ca'?'Environment and Climate Change Canada':'National Weather Service'),c.path+' correct provider');
    }
    const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
    assert.ok(overflow.width<=overflow.viewport+2,c.path+' horizontal overflow at '+width);
    assert.deepEqual(pageErrors,[],c.path+' browser runtime errors');report.rendered++;
    const firstScreen=await panel.evaluate(p=>{
     const fullyVisible=el=>{const r=el?.getBoundingClientRect();return !!r&&r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight;};
     const words=[...p.querySelectorAll('h3,p,label,button,strong')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.top<innerHeight&&r.bottom>0;}).map(el=>el.innerText||el.textContent||'').join(' ').trim().split(/\s+/).filter(Boolean).length;
     const rect=el=>{const r=el?.getBoundingClientRect();return r?{top:Math.round(r.top),bottom:Math.round(r.bottom),height:Math.round(r.height)}:null;};
     return {scrollY:Math.round(scrollY),viewport:innerHeight,
      heading:fullyVisible(p.querySelector('h3')),selector:fullyVisible(p.querySelector('select')),
      metric:fullyVisible(p.querySelector('.sf-day-primary-metric')),provider:fullyVisible(p.querySelector('.sf-day-provider')),
      source:fullyVisible(p.querySelector('.sf-day-context')),sourceDisclosure:fullyVisible(p.querySelector('.sf-day-method summary')),selectorRect:rect(p.querySelector('select')),
      metricRect:rect(p.querySelector('.sf-day-primary-metric')),visibleWords:words};
    });
    assert.ok(readyMs<=5000,c.path+' decision surface ready within 5 seconds (actual '+readyMs+'ms)');
    if(c.swimming!==false){
     const firstScreenPass=firstScreen.heading&&firstScreen.selector&&firstScreen.metric&&firstScreen.provider&&firstScreen.source;
     assert.ok(firstScreenPass,c.path+' '+width+'px first-screen decision includes heading, hour control, metric, provider and concise source context (detailed methodology is progressively disclosed): '+JSON.stringify(firstScreen));
     const select=panel.locator('select'),options=await select.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
     const firstValue=await panel.locator('.sf-day-primary-metric strong').innerText();
     await select.selectOption(options[1]);
     const selectedValue=await panel.locator('.sf-day-primary-metric strong').innerText();
     assert.notEqual(selectedValue,firstValue,c.path+' selected-hour readout changes');
     const taskCompletionMs=Date.now()-navigationStarted;
     assert.ok(taskCompletionMs<=15000,c.path+' visit-hour decision completed within 15 seconds (actual '+taskCompletionMs+'ms)');
     await panel.locator('.sf-day-actions button').nth(0).click();assert.equal(await select.inputValue(),options[11],c.path+' warmest-air quick pick');
     await panel.locator('.sf-day-actions button').nth(1).click();assert.equal(await select.inputValue(),options[5],c.path+' lightest-wind quick pick');
     report.interactions.push({region:c.region,slug:c.slug,width,selection:true,warmest:true,lightest:true});
     report.decisionSamples.push({region:c.region,slug:c.slug,width,readyMs,taskCompletionMs,firstScreen});
    }else{
     assert.equal(await panel.locator('select').count(),0,c.path+' non-swimming waterfront does not present a swim-time selector');
     report.decisionSamples.push({region:c.region,slug:c.slug,width,readyMs,taskCompletionMs:null,firstScreen,nonSwimmingWaterfront:true});
    }
    if(c===miRep||c===usRep||c===caRep){
     const name='beach-day-'+c.region+'-'+width+'.png';
     await page.screenshot({path:path.join(output,name),fullPage:true});
     report.screenshots.push(name);
    }
   }
   await context.close();
  }
  activeCase=usRep;mode='water-missing';
  const context=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();await page.clock.install({time:new Date(NOW)});
  await page.route('**/api/shorefeel-us**',route=>{const u=new URL(route.request().url()),slug=u.searchParams.get('beach');return fulfill(route,legacyUS(slug,activeCase));});
  await page.route('https://**/*',route=>route.abort());
  await page.goto(origin+usRep.path,{waitUntil:'domcontentloaded'});await page.waitForSelector('[data-sf-day-planner] select');
  const waterCopy=await page.locator('.sf-day-water').innerText();
  assert.match(waterCopy,/No nearby lake-water estimate passed the checks/i);
  assert.match(waterCopy,/Water temperature unavailable/i);
  assert.equal(await page.locator('.sf-day-water .sf-day-method').evaluate(el=>el.open),false,'satellite methodology starts collapsed');
  await page.locator('.sf-day-water .sf-day-method summary').click();
  const waterMethod=await page.locator('.sf-day-water').innerText();
  assert.match(waterMethod,/daily NOAA GLSEA satellite analysis/i);
  assert.match(waterMethod,/match the lake/i);
  assert.match(waterMethod,/within 4 km/i);
  assert.match(waterMethod,/no more than 36 hours old/i);
  assert.match(waterMethod,/A whole-lake average is never substituted/i);
  assert.match(waterMethod,/does not assess swimming safety/i);
  assert.equal(await page.locator('.sf-day select').count(),1,'forecast remains usable without water');
  report.degraded.push('water-missing: independent forecast retained; water context explicitly unknown');await context.close();
  activeCase=caRep;mode='outage';
  const outContext=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const outPage=await outContext.newPage();await outPage.clock.install({time:new Date(NOW)});
  await outPage.route('**/api/shorefeel-ca**',route=>fulfill(route,{error:'synthetic outage'},503));
  await outPage.route('https://**/*',route=>route.abort());
  await outPage.goto(origin+caRep.path,{waitUntil:'domcontentloaded'});await outPage.waitForSelector('[data-sf-day-planner]');
  assert.match(await outPage.locator('.sf-day-empty').innerText(),/could not be verified|unavailable/i);
  assert.equal(await outPage.locator('.sf-day select').count(),0,'no stale hourly values during outage');
  report.degraded.push('source-outage: stale forecast cleared; official links retained');await outContext.close();
  // An upcoming ECCC hour is labeled as upcoming, not current observation.
  activeCase=caRep;mode='upcoming';
  const upcomingContext=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const upcomingPage=await upcomingContext.newPage();await upcomingPage.clock.install({time:new Date(NOW)});
  await upcomingPage.route('**/api/shorefeel-ca**',route=>{const u=new URL(route.request().url()),slug=u.searchParams.get('beach');return fulfill(route,legacyCA(slug,activeCase));});
  await upcomingPage.route('https://**/*',route=>route.abort());
  await upcomingPage.goto(origin+caRep.path,{waitUntil:'domcontentloaded'});await upcomingPage.waitForSelector('[data-sf-day-planner] select');
  assert.match(await upcomingPage.locator('.sf-day-provider').innerText(),/Upcoming forecast/);
  report.degraded.push('ECCC upcoming forecast explicitly labeled');await upcomingContext.close();
  // A stale issue time invalidates the hourly panel instead of displaying old values.
  activeCase=usRep;mode='stale';
  const staleContext=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const stalePage=await staleContext.newPage();await stalePage.clock.install({time:new Date(NOW)});
  await stalePage.route('**/api/shorefeel-us**',route=>{const u=new URL(route.request().url()),slug=u.searchParams.get('beach');return fulfill(route,legacyUS(slug,activeCase));});
  await stalePage.route('https://**/*',route=>route.abort());
  await stalePage.goto(origin+usRep.path,{waitUntil:'domcontentloaded'});await stalePage.waitForSelector('[data-sf-day-planner]');
  assert.equal(await stalePage.locator('.sf-day select').count(),0);
  assert.match(await stalePage.locator('.sf-day-provider').innerText(),/Forecast unavailable/);
  report.degraded.push('stale issue time: forecast hours withheld');await staleContext.close();
  // No-script pages retain official links and disclose that the live forecast needs JavaScript.
  for(const c of [miRep,usRep,caRep]){
   const nojs=await browser.newContext({viewport:{width:390,height:900},javaScriptEnabled:false});
   const noPage=await nojs.newPage();await noPage.goto(origin+c.path,{waitUntil:'domcontentloaded'});
   assert.match(await noPage.locator('body').innerText(),/JavaScript/i,c.path+' no-JS disclosure');
   assert.ok(await noPage.locator('a[href^="https://"]').count()>0,c.path+' official source links without JavaScript');
   await nojs.close();
  }
  report.degraded.push('no-JS: live-forecast limitation and official source links remain visible');
  // A→B→A: selecting another shoreline cannot leave the first forecast attached to it.
  mode='normal';
  const atlasContext=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const atlas=await atlasContext.newPage();await atlas.clock.install({time:new Date(NOW)});
  await atlas.route('**/api/shorefeel-us**',async route=>{
   const u=new URL(route.request().url()),id=u.searchParams.get('id'),ids=u.searchParams.get('ids');
   if(ids)return fulfill(route,{version:'shorefeel-2.0',results:ids.split(',').map(x=>rowFor(x,bySlug.get(x.split(':').slice(1).join(':'))))});
   return fulfill(route,packet(id,bySlug.get(String(id).split(':').slice(1).join(':'))));
  });
  await atlas.route('https://**/*',route=>route.abort());
  await atlas.goto(origin+'/great-lakes-beaches/around-the-lakes/',{waitUntil:'domcontentloaded'});
  await atlas.waitForFunction(()=>document.querySelectorAll('#gl-results button[data-id]').length>=2,null,{timeout:20000});
  const buttons=atlas.locator('#gl-results button[data-id]');
  const entries=await buttons.evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.id,name:n.querySelector('strong')?.textContent||n.textContent})));
  const firstIndex=0,first=entries[firstIndex],secondIndex=entries.findIndex((x,i)=>i>0&&hashId(x.id)!==hashId(first.id));
  assert.ok(secondIndex>0,'atlas offers two distinct forecast identities');
  await buttons.nth(firstIndex).click();await atlas.waitForSelector('#gl-forecast-mount [data-sf-day-planner]');
  await atlas.waitForSelector('#gl-forecast-mount .sf-day-primary-metric strong');
  const firstName=await atlas.locator('#gl-name').innerText(),firstValue=await atlas.locator('#gl-forecast-mount .sf-day-primary-metric strong').innerText();
  await buttons.nth(secondIndex).click();
  await atlas.waitForFunction(({name,value})=>document.querySelector('#gl-name')?.textContent!==name&&document.querySelector('#gl-forecast-mount .sf-day-primary-metric strong')?.textContent!==value,{name:firstName,value:firstValue},{timeout:15000});
  const secondName=await atlas.locator('#gl-name').innerText();
  await buttons.nth(firstIndex).click();
  await atlas.waitForFunction(({name,value})=>document.querySelector('#gl-name')?.textContent===name&&document.querySelector('#gl-forecast-mount .sf-day-primary-metric strong')?.textContent===value,{name:firstName,value:firstValue},{timeout:15000});
  assert.notEqual(firstName,secondName);
  report.interactions.push({region:'atlas',sequence:[first.id,entries[secondIndex].id,first.id],verified:'A-B-A'});
  await atlas.screenshot({path:path.join(output,'atlas-a-b-a-390.png'),fullPage:true});report.screenshots.push('atlas-a-b-a-390.png');
  await atlasContext.close();
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
   const swimming=report.decisionSamples.filter(x=>!x.nonSwimmingWaterfront),sorted=a=>a.slice().sort((x,y)=>x-y),median=a=>{const z=sorted(a);return z.length?z[Math.floor(z.length/2)]:null;},p95=a=>{const z=sorted(a);return z.length?z[Math.ceil(z.length*.95)-1]:null;};
   report.decisionBenchmark={method:'Automated synthetic browser task; not a human comprehension or usability study.',swimmingPageViewportCases:swimming.length,
    firstScreenPass:swimming.filter(x=>x.firstScreen.heading&&x.firstScreen.selector&&x.firstScreen.metric&&x.firstScreen.provider&&x.firstScreen.source).length,
    readyWithin5Seconds:swimming.filter(x=>x.readyMs<=5000).length,decisionCompletedWithin15Seconds:swimming.filter(x=>x.taskCompletionMs<=15000).length,
    medianReadyMs:median(swimming.map(x=>x.readyMs)),p95ReadyMs:p95(swimming.map(x=>x.readyMs)),medianDecisionMs:median(swimming.map(x=>x.taskCompletionMs)),p95DecisionMs:p95(swimming.map(x=>x.taskCompletionMs))};
  process.stdout.write(JSON.stringify({totalPages:report.totalPages,viewports:widths,rendered:report.rendered,interactions:report.interactions.length,decisionBenchmark:report.decisionBenchmark,degraded:report.degraded,screenshots:report.screenshots.length})+'\n');
 }catch(error){
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({...report,error:String(error),stack:error.stack},null,2)+'\n');throw error;
 }finally{await browser.close();server.close();}
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
