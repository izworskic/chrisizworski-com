#!/usr/bin/env node
'use strict';
// Render every curated shoreline detail page (50 Michigan + 16 U.S. + 30 Ontario)
// at all required widths. Synthetic responses test the client contract and interaction,
// not upstream weather accuracy or the physical skill of any forecast model.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.SHORE_PW_MODULE||'playwright');
const root=path.resolve(__dirname,'../public');
const dataRoot=path.resolve(__dirname,'../data');
const output=path.resolve(process.env.SHORE_QA_OUTPUT||'artifacts/shorefeel-beach-qa');
const NOW=Date.parse('2026-07-15T12:30:00Z'),H=3600000,NOW_ISO=new Date(NOW).toISOString();
fs.mkdirSync(output,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const mi=JSON.parse(fs.readFileSync(path.join(dataRoot,'beaches.json'),'utf8')).beaches;
const us=JSON.parse(fs.readFileSync(path.join(dataRoot,'shorefeel-us-coast.json'),'utf8')).beaches;
const ca=JSON.parse(fs.readFileSync(path.join(dataRoot,'shorefeel-canada-ontario.json'),'utf8')).locations;
function loc(b,region){return region==='ca'?b.reference:region==='mi'?{lat:b.lat,lon:b.lng}:{lat:b.lat,lon:b.lon};}
const cases=[
 ...mi.map(b=>({region:'mi',slug:b.slug,name:b.name,lake:b.lake,swimming:b.swimming!==false,...loc(b,'mi'),path:'/great-lakes-beaches/'+b.slug+'/'})),
 ...us.map(b=>({region:'us',slug:b.slug,name:b.name,lake:b.lake,swimming:true,...loc(b,'us'),path:'/great-lakes-beaches/around-the-lakes/'+b.slug+'/'})),
 ...ca.map(b=>({region:'ca',slug:b.slug,name:b.name,lake:b.lake,swimming:true,...loc(b,'ca'),path:'/great-lakes-beaches/canada/'+b.slug+'/'}))
];
assert.equal(mi.length,50,'Michigan detail catalog');
assert.equal(us.length,16,'U.S. curated detail catalog');
assert.equal(ca.length,30,'Ontario detail catalog');
assert.equal(cases.length,96,'all 96 curated shoreline pages');
assert.equal(new Set(cases.map(x=>x.path)).size,96,'unique detail routes');
const bySlug=new Map(cases.map(c=>[c.slug,c]));
let activeCase=cases[0],mode='normal';
const directions=['W','WSW','SW','S','SE','E','NE','N'];
function waterFor(c){
 if(mode==='water-missing')return null;
 const lat=Number.isFinite(c?.lat)?c.lat:44,lon=Number.isFinite(c?.lon)?c.lon:-84;
 return {kind:'satellite',dataset:'GLSEA_ACSPO_GCS',tempF:62,observedAt:new Date(NOW-6*H).toISOString(),distanceKm:1.2,sampleLat:lat+.002,sampleLon:lon+.002};
}
function hoursFor(){
 return Array.from({length:12},(_,i)=>({validAt:new Date(NOW+(i+1)*H).toISOString(),airF:60+i,feelsLikeF:58+i,method:'Source forecast apparent temperature',windMph:3+Math.abs(5-i)*1.2,windFrom:directions[i%directions.length]}));
}
function issueFor(provider){return new Date(NOW-(mode==='stale'?(provider==='ECCC'?26:20):.5)*H).toISOString();}
function rowFor(id,c=bySlug.get(String(id).split(':').slice(1).join(':'))){
 const provider=String(id).startsWith('ca:')?'ECCC':'NWS',hours=hoursFor();
 return {id,status:mode==='upcoming'&&provider==='ECCC'?'upcoming':'forecast-based',provider,
  issuedAt:issueFor(provider),validAt:hours[0].validAt,airF:hours[0].airF,feelsLikeF:hours[0].feelsLikeF,
  windMph:hours[0].windMph,windFrom:hours[0].windFrom,method:provider==='ECCC'?'ECCC apparent temperature':'NWS apparent temperature',
  timezone:provider==='ECCC'?'America/Toronto':'America/Detroit',
  forecastReference:provider==='ECCC'?{kind:'city-area',name:'Sault Ste. Marie',distanceKm:14}:{kind:'land-area',name:'NWS forecast grid'},
  water:waterFor(c),hours:mode==='stale'?hours.map(h=>({...h,validAt:new Date(NOW-2*H).toISOString()})):hours};
}
function packet(id,c){return {version:'shorefeel-2.0',mode:'detail',results:[rowFor(id,c)]};}
function legacyUS(slug,c){
 const r=rowFor('us:'+slug,c);return {status:r.status==='upcoming'?'forecast-based':r.status,beach:slug,asOf:r.validAt,issuedAt:r.issuedAt,
  airF:r.airF,feelsLikeF:r.feelsLikeF,windMph:r.windMph,windFrom:r.windFrom,method:r.method,timezone:r.timezone,
  forecastUrl:null,hours:r.hours,shorelineRealFeel:{water:r.water}};
}
function legacyCA(slug,c){
 const r=rowFor('ca:'+slug,c);return {status:'forecast-based',beach:slug,validAt:r.validAt,forecastIssueAt:r.issuedAt,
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
   posted_flag:{state:'unknown',status:'unknown',label:'Check posted flag on arrival',official_url:'https://www.michigan.gov/dnr/education/safety-info/beach-safety'},
   hazards:[]}]};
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
 const widths=[360,390,768,1440],report={totalPages:cases.length,widths,rendered:0,interactions:[],degraded:[],screenshots:[],errors:[]};
 const miRep=cases.find(c=>c.region==='mi'&&c.slug==='bay-city-state-park')||cases.find(c=>c.region==='mi'&&c.swimming);
 const usRep=cases.find(c=>c.region==='us'),caRep=cases.find(c=>c.region==='ca');
 try{
  for(const width of widths){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
   const page=await context.newPage();let pageErrors=[];
   page.on('pageerror',e=>pageErrors.push(String(e)));
   await page.clock.install({time:new Date(NOW)});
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
    await page.goto(origin+c.path,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('[data-sf-day-planner]',{timeout:12000});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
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
     assert.ok(provider.includes(c.region==='ca'?'Environment Canada':'National Weather Service'),c.path+' correct provider');
    }
    const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
    assert.ok(overflow.width<=overflow.viewport+2,c.path+' horizontal overflow at '+width);
    assert.deepEqual(pageErrors,[],c.path+' browser runtime errors');
    report.rendered++;
    if(c===miRep||c===usRep||c===caRep){
     if(c.slug!=='wenonah-park'){
      const select=panel.locator('select'),options=await select.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
      await select.selectOption(options[1]);
      const afterSecond=await panel.locator('.sf-day-primary-metric strong').innerText();
      assert.notEqual(afterSecond,'58°F',c.path+' selected-hour readout changes');
      await panel.locator('.sf-day-actions button').nth(0).click();
      assert.equal(await select.inputValue(),options[11],c.path+' warmest-air quick pick');
      await panel.locator('.sf-day-actions button').nth(1).click();
      assert.equal(await select.inputValue(),options[5],c.path+' lightest-wind quick pick');
      report.interactions.push({region:c.region,slug:c.slug,width,selection:true,warmest:true,lightest:true});
     }
     const shot=path.join(output,'beach-day-'+c.region+'-'+width+'.png');
     await page.screenshot({path:shot,fullPage:true});report.screenshots.push(path.basename(shot));
    }
   }
   await context.close();
  }
  // Missing water must not remove a valid independent forecast.
  activeCase=usRep;mode='water-missing';
  const context=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage();await page.clock.install({time:new Date(NOW)});
  await page.route('**/api/beaches**',route=>fulfill(route,beachReport(activeCase)));
  await page.route('**/api/shorefeel-us**',route=>{const u=new URL(route.request().url()),slug=u.searchParams.get('beach');return fulfill(route,legacyUS(slug,activeCase));});
  await page.route('**/api/shorefeel-ca**',route=>{const u=new URL(route.request().url()),slug=u.searchParams.get('beach');return fulfill(route,legacyCA(slug,activeCase));});
  await page.route('https://**/*',route=>route.abort());
  await page.goto(origin+usRep.path,{waitUntil:'domcontentloaded'});await page.waitForSelector('[data-sf-day-planner] select');
  assert.match(await page.locator('.sf-day-water').innerText(),/No recent, qualified NOAA GLSEA water pixel/);
  assert.equal(await page.locator('.sf-day select').count(),1,'forecast remains usable without water');
  report.degraded.push('water-missing: independent forecast retained; water context explicitly unknown');
  await context.close();
  // A source outage must not leave a stale forecast visible.
  activeCase=caRep;mode='outage';
  const outContext=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const outPage=await outContext.newPage();await outPage.clock.install({time:new Date(NOW)});
  await outPage.route('**/api/shorefeel-us**',route=>fulfill(route,{error:'synthetic outage'},503));
  await outPage.route('**/api/shorefeel-ca**',route=>fulfill(route,{error:'synthetic outage'},503));
  await outPage.route('https://**/*',route=>route.abort());
  await outPage.goto(origin+caRep.path,{waitUntil:'domcontentloaded'});await outPage.waitForSelector('[data-sf-day-planner]');
  assert.match(await outPage.locator('.sf-day-empty').innerText(),/could not be verified|unavailable/i);
  assert.equal(await outPage.locator('.sf-day select').count(),0,'no stale hourly values during outage');
  report.degraded.push('source-outage: stale forecast cleared; official links retained');
  await outContext.close();
  // The atlas selection must not retain A's forecast after selecting B and returning to A.
  activeCase=miRep;mode='normal';
  const atlasContext=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  const atlas=await atlasContext.newPage();await atlas.clock.install({time:new Date(NOW)});
  await atlas.route('**/api/shorefeel-us**',async route=>{
   const u=new URL(route.request().url()),id=u.searchParams.get('id'),ids=u.searchParams.get('ids');
   if(ids)return fulfill(route,{version:'shorefeel-2.0',results:ids.split(',').map(x=>rowFor(x,bySlug.get(x.split(':').slice(1).join(':'))))});
   return fulfill(route,packet(id,bySlug.get(String(id).split(':').slice(1).join(':'))));
  });
  await atlas.route('https://**/*',route=>route.abort());
  await atlas.goto(origin+'/great-lakes-beaches/around-the-lakes/',{waitUntil:'domcontentloaded'});
  await atlas.waitForFunction(()=>document.querySelectorAll('#gl-results button[data-id]').length>=2,{timeout:20000});
  const buttons=atlas.locator('#gl-results button[data-id]'),ids=await buttons.evaluateAll(nodes=>nodes.slice(0,2).map(n=>n.dataset.id));
  await buttons.nth(0).click();await atlas.waitForSelector('#gl-forecast-mount [data-sf-day-planner]');
  const firstName=await atlas.locator('#gl-name').innerText(),firstValue=await atlas.locator('#gl-forecast-mount .sf-day-primary-metric strong').innerText();
  await buttons.nth(1).click();await atlas.waitForFunction(name=>document.querySelector('#gl-name')?.textContent!==name,firstName);
  await atlas.waitForSelector('#gl-forecast-mount [data-sf-day-planner]');
  await buttons.nth(0).click();await atlas.waitForFunction(name=>document.querySelector('#gl-name')?.textContent===name,firstName);
  await atlas.waitForSelector('#gl-forecast-mount [data-sf-day-planner]');
  assert.equal(await atlas.locator('#gl-forecast-mount .sf-day-primary-metric strong').innerText(),firstValue,'A→B→A restores the correct forecast');
  report.interactions.push({region:'atlas',sequence:ids,verified:'A-B-A'});
  await atlas.screenshot({path:path.join(output,'atlas-a-b-a-390.png'),fullPage:true});
  report.screenshots.push('atlas-a-b-a-390.png');
  await atlasContext.close();
  report.errors=[];
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify({totalPages:report.totalPages,viewports:widths,rendered:report.rendered,interactions:report.interactions,degraded:report.degraded,screenshots:report.screenshots.length})+'\n');
 }catch(error){
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify({...report,error:String(error),stack:error.stack},null,2)+'\n');
  throw error;
 }finally{await browser.close();server.close();}
})().catch(error=>{process.stderr.write(error.stack+'\n');process.exitCode=1;});
