#!/usr/bin/env node
'use strict';
// Real Chromium renders of the July 15 source-controlled ShoreFeel fixture.
// The fixture is synthetic, preview/test-only, and never represents observed weather.
const assert=require('node:assert/strict');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
process.env.VERCEL_ENV='preview';
const api=require('../api/shorefeel-us.js');
const {chromium}=require(process.env.SHORE_PW_MODULE||'playwright');
const ROOT=path.resolve(__dirname,'../public'),OUT=path.resolve(process.env.SHORE_QA_OUTPUT||'artifacts/shorefeel-beach-qa');
const FIXTURE='2026-07-15T12:30:00Z';
fs.mkdirSync(OUT,{recursive:true});
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.ico':'image/x-icon'};
const server=http.createServer((req,res)=>{
 try{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname==='/api/shorefeel-us'){
   const request={method:req.method,query:Object.fromEntries(u.searchParams.entries())};
   const response={setHeader:(k,v)=>res.setHeader(k,v),status(code){res.statusCode=code;return this;},
    json(value){res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));return value;}};
   Promise.resolve(api(request,response)).catch(error=>{res.statusCode=500;res.end(JSON.stringify({error:String(error)}));});
   return;
  }
  let file=path.resolve(ROOT,'.'+decodeURIComponent(u.pathname));
  if(file!==ROOT&&!file.startsWith(ROOT+path.sep)){res.writeHead(403);return res.end();}
  if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'text/plain; charset=utf-8'});
  fs.createReadStream(file).pipe(res);
 }catch{res.writeHead(404);res.end('Not found');}
});
const tile=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pQAAAABJRU5ErkJggg==','base64');
async function assertMapDetailComposition(page,width,mode){
 const layout=await page.locator('.gl-workspace').evaluate(el=>{
  const workspace=el.getBoundingClientRect();
  const map=el.querySelector('.gl-map-area').getBoundingClientRect();
  const detail=el.querySelector('.gl-detail-area').getBoundingClientRect();
  const content=el.querySelector('#gl-detail:not([hidden])')||el.querySelector('#gl-select-hint');
  const panel=content.getBoundingClientRect();
  return {map:{left:Math.round(map.left),right:Math.round(map.right),top:Math.round(map.top),bottom:Math.round(map.bottom),width:Math.round(map.width)},
   detail:{left:Math.round(detail.left),right:Math.round(detail.right),top:Math.round(detail.top),bottom:Math.round(detail.bottom),width:Math.round(detail.width)},
   panel:{left:Math.round(panel.left),right:Math.round(panel.right),width:Math.round(panel.width)},workspace:{width:Math.round(workspace.width)},
   columns:getComputedStyle(el).gridTemplateColumns};
 });
 if(mode.toLowerCase().includes('map')&&width>900){
  assert.equal(layout.detail.width,0,'unselected desktop hint column must collapse at '+width+'px: '+JSON.stringify(layout));
  assert.ok(layout.map.width>=layout.workspace.width*.98,'unselected desktop map should own the full workspace at '+width+'px: '+JSON.stringify(layout));
 }else{
  assert.ok(layout.detail.top>=layout.map.bottom-1,mode+' selected detail should follow the map at '+width+'px: '+JSON.stringify(layout));
  assert.ok(layout.detail.width>=layout.map.width*.98,mode+' detail should use the full map width at '+width+'px: '+JSON.stringify(layout));
  assert.ok(layout.panel.width>=layout.detail.width*.98,mode+' content should use the full detail column at '+width+'px: '+JSON.stringify(layout));
 }
 return {mode,composition:mode.toLowerCase().includes('map')&&width>900?'map-only':(width<=900?'stacked':'full-width-below-map'),mapWidth:layout.map.width,detailWidth:layout.detail.width,panelWidth:layout.panel.width};
}
async function cardContrast(card){
 return card.evaluate(el=>{
  const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
  const lum=s=>rgb(s).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
  const bg=lum(getComputedStyle(el).backgroundColor);
  return [el,...el.querySelectorAll('strong,span')].map(n=>{const fg=lum(getComputedStyle(n).color);return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05);});
 });
}
async function assertContrast(card){
 for(const ratio of await cardContrast(card))assert.ok(ratio>=4.5,'card contrast '+ratio);
 await card.hover();
 for(const ratio of await cardContrast(card))assert.ok(ratio>=4.5,'hover card contrast '+ratio);
}
async function waitForSettledPlanner(page,width,label){
 await page.waitForFunction(()=>{
  const mount=document.querySelector('#gl-forecast-mount'),panel=mount?.querySelector('.sf-day');
  const select=panel?.querySelector('select'),answer=panel?.querySelector('.sf-day-primary-metric strong'),verdict=panel?.querySelector('.sf-day-verdict-time');
  const provider=panel?.querySelector('.sf-day-provider')?.textContent||'';
  return mount?.dataset.status==='forecast'&&select?.options.length>0&&answer?.textContent.trim()&&verdict?.textContent.trim()&&!provider.includes('Checking');
 },{timeout:40000});
 const select=page.locator('#gl-forecast-mount select'),answer=page.locator('#gl-forecast-mount .sf-day-primary-metric strong');
 assert.equal(await select.count(),1,label+' must render the settled visit-hour selector at '+width+'px');
 assert.ok((await select.locator('option').count())>0,label+' must provide selectable forecast hours at '+width+'px');
 assert.ok((await answer.innerText()).trim().length>0,label+' must render the selected-hour answer at '+width+'px');
 assert.ok((await page.locator('#gl-forecast-mount .sf-day-verdict-time').innerText()).trim().length>0,label+' must render the synthesized visit verdict at '+width+'px');
 assert.equal(await page.locator('#gl-forecast-mount .sf-day-brand-name').innerText(),'SHOREFEEL',label+' must retain the ShoreFeel identity at '+width+'px');
 const verdictTime=await page.locator('#gl-forecast-mount .sf-day-verdict-time').innerText();
 assert.ok((await select.locator('option:checked').innerText()).includes(verdictTime),label+' recommendation must match the selected visit hour at '+width+'px');
 assert.doesNotMatch(await page.locator('#gl-forecast-mount').innerText(),/Checking the hourly forecast|Checking source/,'loading copy must be gone at '+width+'px');
}
async function assertPhoneSelection(page,width){
 if(width>760)return;
 await waitForSettledPlanner(page,width,'phone selection');
 await page.locator('#gl-name').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>{const r=document.querySelector('#gl-name').getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight;});
 await page.screenshot({path:path.join(OUT,'shorefeel-selection-viewport-'+width+'-'+(page.url().includes('fixtureDate')?'july':'live')+'.png')});
}
async function start(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/great-lakes-beaches/around-the-lakes/?fixtureDate='+encodeURIComponent(FIXTURE);
 let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const report=[];
  const liveReport=[];
  for(const width of [360,390,768,1440,1920]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   let realTiles=0,tileFailures=0;
   await context.route('https://**/*',route=>{
    if(new URL(route.request().url()).hostname==='tile.openstreetmap.org')return route.continue();
    return route.abort();
   });
   const page=await context.newPage(),errors=[],apiCalls=[];
   page.on('pageerror',e=>errors.push(String(e)));
   page.on('request',r=>{if(r.url().includes('/api/shorefeel-us?'))apiCalls.push(new URL(r.url()));});
   page.on('response',r=>{if(new URL(r.url()).hostname==='tile.openstreetmap.org'){if(r.ok())realTiles++;else tileFailures++;}});
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#gl-map')?.dataset.represented==='1050',{timeout:20000});
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('#gl-map img.leaflet-tile')).some(img=>img.complete&&img.naturalWidth>=256),{timeout:25000});
   assert.ok(realTiles>0,'real OpenStreetMap tiles must render; blank/placeholder maps are not accepted');
   assert.equal(await page.locator('#gl-explorer').isVisible(),true);
   assert.equal(await page.locator('#legacy-explorer').isVisible(),false);
   await page.locator('#gl-search').fill('MI000340');
   await page.waitForFunction(()=>document.querySelector('#gl-count')?.textContent.startsWith('1 beach record'));
   const mapLayout=await assertMapDetailComposition(page,width,'map');
   await page.waitForFunction(()=>document.querySelector('#gl-map .gl-temperature')?.textContent==='86°F',{timeout:15000});
   const grand=page.locator('#gl-results button[data-id="epa:MI000340"]');
   await page.waitForFunction(()=>document.querySelector('#gl-qualifications')?.hidden===false&&document.querySelector('#gl-results .gl-result-water')?.textContent.includes('Fixture water context'));
   const qualificationNote=page.locator('#gl-qualifications');
   assert.equal(await qualificationNote.count(),1,'one consolidated July qualifications note');
   const qualificationWarning=qualificationNote.locator('.gl-qualification-warning');
   assert.equal(await qualificationWarning.isVisible(),true,'essential synthetic-fixture warning stays visible');
   assert.match(await qualificationWarning.innerText(),/synthetic test data, not live weather or observations at this beach/i);
   const qualificationDetails=qualificationNote.locator('.gl-qualification-details');
   assert.equal(await qualificationDetails.evaluate(el=>el.open),false,'six-bullet July methodology starts collapsed on mobile and desktop');
   await qualificationDetails.locator('summary').click();
   const qualificationText=await qualificationNote.innerText();
   const qualificationBox=await qualificationNote.boundingBox(),workspaceBox=await page.locator('.gl-workspace').boundingBox(),resultsBox=await page.locator('.gl-directory').boundingBox();
   assert.ok(qualificationBox.y>=resultsBox.y+resultsBox.height-1,'qualifications follow results');
   assert.ok(qualificationBox.y>=workspaceBox.y+workspaceBox.height-1,'qualifications note must sit below the complete map/detail workspace at '+width+'px');
   assert.ok(qualificationBox.width>=Math.min(width-32,1120)*.95,'qualifications note should use a readable full-width measure at '+width+'px: '+JSON.stringify({qualificationBox,workspaceBox}));
   const noteTypography=await qualificationNote.evaluate(el=>{
    const style=getComputedStyle(el),heading=el.querySelector('h3'),items=[...el.querySelectorAll('li')].map(item=>{
     const s=getComputedStyle(item),box=item.getBoundingClientRect();
     return {fontSize:parseFloat(s.fontSize),lineHeight:parseFloat(s.lineHeight),width:box.width,scrollWidth:item.scrollWidth,clientWidth:item.clientWidth};
    });
    return {fontSize:parseFloat(style.fontSize),lineHeight:parseFloat(style.lineHeight),headingFontSize:parseFloat(getComputedStyle(heading).fontSize),itemCount:items.length,items};
   });
   assert.equal(noteTypography.itemCount,6,'qualifications facts must be split into six scannable bullets at '+width);
   assert.ok(noteTypography.fontSize>=14&&noteTypography.headingFontSize>=14&&noteTypography.items.every(item=>item.fontSize>=14&&item.lineHeight>=20&&item.scrollWidth<=item.clientWidth+1),
    'qualifications note must remain readable without horizontal clipping at '+width+': '+JSON.stringify(noteTypography));
   for(const phrase of [
    /July air, wind and water numbers are test values/i,
    /not live weather or measurements taken at the beach/i,
    /July National Weather Service model run uses past weather for internal research only/i,
    /not a beach forecast visitors can use/i,
    /not adjusted for beach conditions such as sand, shade, shelter, which way the beach faces or breezes coming off the lake/i,
    /not checked how exposed this beach is to the wind/i,
    /Water comes from a satellite view of the lake away from shore/i,
    /not a live NOAA reading/i,
    /temperature reading from shallow water at the beach/i,
    /or an hourly measure of breezes coming off the lake/i,
    /daily satellite report is verified for the same lake/i,
    /within 4 km of the beach and no more than 36 hours old/i,
    /show no water value/i,
    /replace a missing nearby value with an average for the whole lake/i,
    /forecasts show when they were issued and describe the surrounding area/i,
    /Use them as context only, not as measurements at this beach/i,
    /do not adjust the air temperature to estimate conditions at this beach/i
   ])assert.match(qualificationText,phrase);
   assert.doesNotMatch(qualificationText,/synthetic source-area values|NWS hindcast|verified same-lake satellite daily analysis|source-dated area forecasts|no local air correction|shoreline wind exposure is not verified|offshore|lake-breeze effects/i,
    'visitor-facing qualifications should not use internal source jargon');
   await qualificationDetails.locator('summary').click();
   assert.equal(await qualificationDetails.evaluate(el=>el.open),false,'detailed July limitations are collapsed before viewport screenshots');
   assert.match(await grand.locator('.gl-result-water').innerText(),/Fixture water context 68°F · 1.1 km/);
   assert.doesNotMatch(await grand.locator('.gl-result-water').innerText(),/offshore context|beach-water reading|swim status/i);
   await assertContrast(grand);
   assert.equal(await page.locator('#gl-season-status').isVisible(),false);
   await page.screenshot({path:path.join(OUT,'shorefeel-july-map-'+width+'.png'),fullPage:true});
   const marker=page.locator('#gl-map .leaflet-marker-icon:has(.gl-temperature)').first();
   assert.equal(await marker.count(),1,'single beach marker is selectable at '+width);
   await marker.click();
   await page.waitForFunction(()=>document.querySelector('#gl-name')?.textContent==='Grand Haven State Park'&&
    document.querySelector('#gl-forecast-mount select')?.options.length===3&&
    document.querySelector('#gl-forecast-mount .sf-day-primary-metric strong')?.textContent==='85°F'&&
    document.querySelector('#gl-forecast-mount .sf-day-water')?.textContent.includes('Water context (fixture): 68°F'),{timeout:15000});
   await waitForSettledPlanner(page,width,'July fixture');
   assert.equal(await page.locator('#gl-search').inputValue(),'Grand Haven State Park','search field shows the selected beach name');
   assert.match(await page.locator('#gl-forecast-mount select option').first().innerText(),/EDT/,'visit-hour options use Grand Haven local time');
   assert.match(await page.locator('#gl-forecast-mount .sf-day-secondary').innerText(),/EDT/,'selected-hour result uses Grand Haven local time');
   assert.doesNotMatch(await page.locator('#gl-forecast-mount .sf-day-secondary').innerText(),/UTC/,'selected-hour result does not expose UTC');
   assert.match(await page.locator('#gl-forecast-mount .sf-day-verdict-time').innerText(),/10:00 AM EDT/,'combined verdict selects the compromise hour, not either single-dimension extreme');
   assert.match(await page.locator('#gl-forecast-mount .sf-day-verdict-reason').innerText(),/Best balance across the available hours/);
   assert.match(await page.locator('#gl-forecast-mount .sf-day-verdict-reason').innerText(),/68°F/,'verdict rationale includes the qualified lake context');
   assert.match(await page.locator('#gl-forecast-mount .sf-day-verdict-signals').innerText(),/AIR[\s\S]*85°F[\s\S]*WIND[\s\S]*4 mph[\s\S]*WATER[\s\S]*68°F/);
   assert.equal(await page.locator('#gl-forecast-mount .sf-day-fixture-warning').isVisible(),true,'synthetic-data warning must sit beside the July forecast answer');
   assert.equal(await page.locator('#gl-forecast-mount .sf-day-fixture-warning').count(),1,'July warning appears once');
   assert.equal(await page.locator('#gl-forecast-mount .sf-day-fixture-warning').evaluate(el=>el.parentElement.classList.contains('sf-day-verdict')),true,'July warning is adjacent to the synthesized answer, not buried below the planner');
   assert.match(await page.locator('#gl-forecast-mount .sf-day-fixture-warning').innerText(),/synthetic values, not live weather or observations at this beach/i);
   await assertPhoneSelection(page,width);
   await assertContrast(grand);
   const detailLayout=await assertMapDetailComposition(page,width,'detail');
   assert.equal(await grand.getAttribute('aria-pressed'),'true','map marker selection must select the matching result card');
   assert.equal(await page.locator('#gl-forecast-mount .sf-day-fixture').count(),0,'fixture disclosure must not be repeated inside the planner');
   assert.equal(await page.locator('#gl-live-qualifications').isVisible(),false,'live-only caveat is replaced in fixture mode');
   assert.match(await page.locator('#gl-forecast-mount .sf-day-water').innerText(),/1.1 km from shoreline reference.*analysis date/s);
   assert.doesNotMatch(await page.locator('#gl-forecast-mount .sf-day-source').innerText(),/Ambient area forecast|Not corrected for sand|No swim-safety verdict|not measurements at the beach|not adjusted for sand/);
   const select=page.locator('#gl-forecast-mount select');
   assert.equal(await select.locator('option').count(),3);
   assert.equal(await select.inputValue(),'2026-07-15T14:00:00.000Z','initial selection is the combined best-balance hour');
   await page.locator('#gl-forecast-mount').getByRole('button',{name:'Warmest forecast air'}).click();
   assert.equal(await select.inputValue(),'2026-07-15T12:00:00.000Z');
   assert.equal(await page.locator('#gl-forecast-mount .sf-day-primary-metric strong').innerText(),'86°F');
   await page.locator('#gl-forecast-mount').getByRole('button',{name:'Lightest forecast wind'}).click();
   assert.equal(await select.inputValue(),'2026-07-15T13:00:00.000Z');
   assert.equal(await page.locator('#gl-forecast-mount .sf-day-primary-metric strong').innerText(),'82°F');
   const layout=await page.locator('#gl-forecast-mount .sf-day[data-compact="true"]').evaluate(el=>{
    const controls=el.querySelector('.sf-day-controls'),actions=el.querySelector('.sf-day-actions');
    const tops=nodes=>[...new Set([...nodes].map(n=>Math.round(n.getBoundingClientRect().top)))];
    return {controlRows:tops(controls.children).length,actionRows:tops(actions.children).length,
     buttons:[...actions.querySelectorAll('button')].map(b=>({width:b.clientWidth,scroll:b.scrollWidth}))};
   });
   assert.equal(layout.controlRows,2,'visit selector and shortcut row must stack at '+width);
   assert.equal(layout.actionRows,2,'shortcut buttons must stack at '+width);
   assert.ok(layout.buttons.every(b=>b.scroll<=b.width+1),'shortcut text must fit at '+width);
   const dimensions=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(dimensions.scroll<=dimensions.width+2,'horizontal overflow at '+width+' '+JSON.stringify(dimensions));
   await page.screenshot({path:path.join(OUT,'shorefeel-july-detail-'+width+'.png'),fullPage:true});
   assert.ok(apiCalls.some(u=>u.searchParams.has('ids')&&u.searchParams.get('fixtureDate')===FIXTURE),'map request did not use fixed date');
   assert.ok(apiCalls.some(u=>u.searchParams.has('id')&&u.searchParams.get('fixtureDate')===FIXTURE),'detail request did not use fixed date');
   assert.deepEqual(errors,[],'browser exceptions at '+width);
   report.push({width,map:'PASS',mapMarkerSelection:'PASS',detail:'PASS',mapLayout,detailLayout,controls:'stacked',actions:'stacked',horizontalOverflow:false,realMapTiles:realTiles,tileFailures});
   if(width===390){
    await page.locator('#gl-search').fill('Bay City State');
    await page.waitForFunction(()=>document.querySelector('#gl-map .gl-temperature')?.textContent==='83°F',{timeout:15000});
    const bay=page.locator('#gl-results button[data-id="epa:MI000290"]');
    await page.waitForFunction(()=>document.querySelector('#gl-results .gl-result-water')?.textContent.includes('No qualified water context'));
    assert.match(await bay.locator('.gl-result-water').innerText(),/No qualified water context/);
    assert.match(qualificationText,/never replace a missing nearby value with an average for the whole lake/i);
    const bayResponsePromise=page.waitForResponse(r=>r.url().includes('/api/shorefeel-us?id=epa%3AMI000290')&&r.url().includes('fixtureDate='));
    await bay.click();
    const bayResponse=await bayResponsePromise,bayPacket=await bayResponse.json();
    assert.equal(bayPacket.results[0].water,null,'Bay City fixture must not inherit Grand Haven nearshore water');
    await page.waitForFunction(()=>document.querySelector('#gl-name')?.textContent==='Bay City State Recreation Area'&&
     document.querySelector('#gl-forecast-mount .sf-day-primary-metric strong')?.textContent==='82°F'&&
     document.querySelector('#gl-forecast-mount .sf-day-verdict-time')?.textContent.trim()&&
     document.querySelector('#gl-forecast-mount .sf-day-water')?.textContent.includes('No qualified water context is available'),{timeout:15000});
    await waitForSettledPlanner(page,390,'Bay City July fixture');
    assert.match(await page.locator('#gl-forecast-mount .sf-day-verdict-water-note').innerText(),/No qualified water estimate is available; this recommendation uses forecast air and wind only/);
    assert.match(qualificationText,/average for the whole lake/i);
    await page.screenshot({path:path.join(OUT,'shorefeel-july-bay-detail-390.png'),fullPage:true});
    await page.locator('#gl-search').fill('Agawa Bay');
    await page.waitForFunction(()=>document.querySelector('#gl-map .gl-temperature')?.textContent==='79°F',{timeout:15000});
    const agawa=page.locator('#gl-results button[data-id="ca:agawa-bay"]');
    await agawa.click();
    await page.waitForFunction(()=>document.querySelector('#gl-name')?.textContent.includes('Agawa Bay')&&
     document.querySelector('#gl-forecast-mount .sf-day-primary-metric strong')?.textContent==='78°F'&&
     document.querySelector('#gl-forecast-mount .sf-day-provider')?.textContent.includes('Environment and Climate Change Canada')&&
     document.querySelector('#gl-forecast-mount .sf-day-verdict-time')?.textContent.trim());
    assert.equal(await page.locator('#gl-forecast-mount select option').count(),3);
    await page.locator('#gl-search').fill('Inverhuron Provincial Park');
    await page.waitForFunction(()=>document.querySelector('#gl-map .gl-temperature')?.textContent==='78°F',{timeout:15000});
    const inverhuron=page.locator('#gl-results button[data-id="ca:inverhuron-provincial-park"]');
    await inverhuron.click();
    await page.waitForFunction(()=>document.querySelector('#gl-name')?.textContent==='Inverhuron Provincial Park'&&
     document.querySelector('#gl-forecast-mount .sf-day-primary-metric strong')?.textContent==='77°F'&&
     document.querySelector('#gl-forecast-mount .sf-day-provider')?.textContent.includes('Upcoming forecast')&&
     document.querySelector('#gl-forecast-mount .sf-day-verdict-time')?.textContent.trim());
    await waitForSettledPlanner(page,390,'Inverhuron July upcoming fixture');
    assert.match(await page.locator('#gl-forecast-mount .sf-day-provider').innerText(),/Upcoming forecast/);
    await page.screenshot({path:path.join(OUT,'shorefeel-july-eccc-upcoming-390.png'),fullPage:true});
   }
   await context.close();
  }

  // Normal current-date rendering, with no fixtureDate query and real source requests.
  // The December result may be a verified forecast or an honest unavailable state.
  const liveContext=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce'});
  let liveTiles=0,liveTileFailures=0;
  await liveContext.route('https://**/*',route=>{
   if(new URL(route.request().url()).hostname==='tile.openstreetmap.org')return route.continue();
   return route.abort();
  });
  const livePage=await liveContext.newPage(),liveErrors=[],liveApiCalls=[];
  livePage.on('pageerror',e=>liveErrors.push(String(e)));
  livePage.on('request',r=>{if(r.url().includes('/api/shorefeel-us?'))liveApiCalls.push(new URL(r.url()));});
  livePage.on('response',r=>{if(new URL(r.url()).hostname==='tile.openstreetmap.org'){if(r.ok())liveTiles++;else liveTileFailures++;}});
  const liveUrl='http://127.0.0.1:'+server.address().port+'/great-lakes-beaches/around-the-lakes/';
  await livePage.goto(liveUrl,{waitUntil:'domcontentloaded'});
  await livePage.waitForFunction(()=>document.querySelector('#gl-map')?.dataset.represented==='1050',{timeout:20000});
  await livePage.waitForFunction(()=>Array.from(document.querySelectorAll('#gl-map img.leaflet-tile')).some(img=>img.complete&&img.naturalWidth>=256),{timeout:25000});
  assert.ok(liveTiles>0,'live December page must render real OpenStreetMap tiles');
  assert.equal(await livePage.locator('#gl-qualifications').isVisible(),false,'July fixture qualifications must stay hidden in live mode');
  const liveMapResponsePromise=livePage.waitForResponse(r=>{
   const u=new URL(r.url());return u.pathname==='/api/shorefeel-us'&&u.searchParams.has('ids')&&!u.searchParams.has('fixtureDate');
  },{timeout:40000});
  await livePage.locator('#gl-search').fill('MI000340');
  await livePage.waitForFunction(()=>document.querySelector('#gl-count')?.textContent.startsWith('1 beach record'));
  const liveMapResponse=await liveMapResponsePromise;
  assert.equal(liveMapResponse.status(),200,'live December map API must return its normal response');
  const liveMapBody=await liveMapResponse.json();
  assert.equal(liveMapBody.version,'shorefeel-2.0');
  assert.equal(liveMapBody.mode,'map');
  assert.deepEqual(liveMapBody.season,require('../lib/beach-report.js').getSeasonStatus(new Date(liveMapBody.generatedAt)));
  if(!liveMapBody.season.active)await livePage.waitForFunction(()=>document.querySelector('#gl-season-status')?.textContent.includes('Season paused · Scores N/A')&&!document.querySelector('#gl-season-status').hidden);
  assert.equal(liveMapBody.fixture,undefined,'live map response must not contain fixture metadata');
  const liveMapRow=liveMapBody.results?.find(x=>x.id==='epa:MI000340');
  assert.ok(liveMapRow,'live December map response must include Grand Haven');
  assert.ok(!liveMapRow.fixture,'live December map row must not be synthetic');
  assert.ok(['forecast-based','upcoming','unavailable'].includes(liveMapRow.status),'live map must preserve the real source status');
  assert.ok(Number.isFinite(Date.parse(liveMapBody.generatedAt)),'live map response must carry its actual generation time');
  await livePage.waitForFunction(()=>{
   const marker=document.querySelector('#gl-map .gl-temperature');
   return marker&&marker.textContent!=='•';
  },{timeout:20000});
  const grand=livePage.locator('#gl-results button[data-id="epa:MI000340"]');
  assert.equal(await grand.count(),1,'Grand Haven must be selectable in live mode');
  const liveMapLayouts=[];
  for(const width of [360,390,768,1440,1920]){
   await livePage.setViewportSize({width,height:900});
   await livePage.waitForTimeout(250);
   await assertContrast(grand);
   const mapLayout=await assertMapDetailComposition(livePage,width,'live December map');
   const dimensions=await livePage.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(dimensions.scroll<=dimensions.width+2,'live map horizontal overflow at '+width+': '+JSON.stringify(dimensions));
   await livePage.screenshot({path:path.join(OUT,'shorefeel-live-december-map-'+width+'.png'),fullPage:true});
   liveMapLayouts.push({width,mapLayout,horizontalOverflow:false});
  }
  await livePage.route(url=>{const u=new URL(url);return u.pathname==='/api/shorefeel-us'&&u.searchParams.get('id')==='epa:MI000340'&&!u.searchParams.has('fixtureDate');},async route=>{
   await new Promise(resolve=>setTimeout(resolve,1400));await route.continue();
  });
  const liveDetailResponsePromise=livePage.waitForResponse(r=>{
   const u=new URL(r.url());return u.pathname==='/api/shorefeel-us'&&u.searchParams.get('id')==='epa:MI000340'&&!u.searchParams.has('fixtureDate');
  },{timeout:40000});
  await grand.click();
  await livePage.waitForFunction(()=>document.querySelector('#gl-forecast-mount .sf-day-water-answer')?.textContent==='Checking nearby lake-water context.',{timeout:12000});
  assert.doesNotMatch(await livePage.locator('#gl-forecast-mount .sf-day-water').innerText(),/No nearby lake-water estimate passed the checks/,'pending water validation must not display a settled rejection');
  const liveDetailResponse=await liveDetailResponsePromise;
  assert.equal(liveDetailResponse.status(),200,'live December detail API must return its normal response');
  const liveDetailBody=await liveDetailResponse.json();
  assert.equal(liveDetailBody.version,'shorefeel-2.0');
  assert.equal(liveDetailBody.mode,'detail');
  assert.deepEqual(liveDetailBody.season,require('../lib/beach-report.js').getSeasonStatus(new Date(liveDetailBody.generatedAt)));
  assert.equal(liveDetailBody.fixture,undefined,'live detail response must not contain fixture metadata');
  const liveDetailRow=liveDetailBody.results?.find(x=>x.id==='epa:MI000340');
  assert.ok(liveDetailRow&&!liveDetailRow.fixture,'live detail must use a non-fixture source row');
  assert.ok(['forecast-based','upcoming','unavailable'].includes(liveDetailRow.status));
  await livePage.waitForFunction(()=>{
   const provider=document.querySelector('#gl-forecast-mount .sf-day-provider')?.textContent||'';
   const water=document.querySelector('#gl-forecast-mount .sf-day-water-answer')?.textContent||'';
   return provider.length>0&&!provider.includes('Checking source')&&!water.includes('Checking nearby lake-water context');
  },{timeout:25000});
  await waitForSettledPlanner(livePage,390,'live December forecast');
  // Live satellite values change. Require the exact rounded value from the captured detail response, not a historical 47°F fixture or an arbitrary number in the air/wind copy.
  const assertLiveWaterVerdict=async(label)=>{
   const reason=await livePage.locator('#gl-forecast-mount .sf-day-verdict-reason').innerText();
   if(liveDetailRow.water){
    assert.ok(Number.isFinite(liveDetailRow.water.tempF),'live water estimate must contain a finite Fahrenheit value');
    const expected=`Nearby lake estimate ${Math.round(liveDetailRow.water.tempF)}°F.`;
    assert.ok(reason.includes(expected),label+': expected '+expected+'; got '+reason);
    assert.doesNotMatch(reason,/water estimate unavailable/i,label+' must not also reject the qualified estimate');
   }else{
    assert.match(reason,/water estimate unavailable/i,label+' must disclose unavailable water');
    assert.doesNotMatch(reason,/Nearby lake estimate\s+-?\d+(?:\.\d+)?°F/ ,label+' must not invent water context');
   }
  };
  await assertLiveWaterVerdict('December verdict rationale includes qualified lake context');
  assert.match((await livePage.locator('#gl-forecast-mount select option').first().innerText()),/EST/,'December visit-hour options use Grand Haven local time');
  assert.match(await livePage.locator('#gl-forecast-mount .sf-day-secondary').innerText(),/EST/,'December selected-hour answer uses Grand Haven local time');
  const settledWater=await livePage.locator('#gl-forecast-mount .sf-day-water').innerText();
  if(liveDetailRow.water){
   assert.match(settledWater,/(?:Nearby lake-water context|Water context).*\d+(?:\.\d+)?°F/,'qualified settled water estimate is shown');
   assert.doesNotMatch(settledWater,/No nearby lake-water estimate passed the checks/,'qualified estimate must not coexist with rejection');
  }else{
   assert.match(settledWater,/No nearby lake-water estimate passed the checks/,'rejected or unavailable water estimate is shown only after settlement');
   assert.doesNotMatch(settledWater,/Nearby lake-water context.*\d+(?:\.\d+)?°F/);
  }
  assert.equal(await livePage.locator('#gl-forecast-mount .sf-day-method').first().evaluate(el=>el.open),false,'methodology starts collapsed');
  assert.equal(await livePage.locator('#gl-qualifications').isVisible(),false);
  assert.equal(await livePage.locator('#gl-live-qualifications').isVisible(),true);
  assert.equal(await livePage.locator('#gl-forecast-mount .sf-day-fixture').count(),0,'live planner must not show fixture copy');
  assert.doesNotMatch(await livePage.locator('#gl-forecast-mount').innerText(),/July 15|Deterministic fixture|synthetic source values/i);
  const liveDetailLayouts=[];
  for(const width of [360,390,768,1440,1920]){
   await livePage.setViewportSize({width,height:900});
   await livePage.waitForTimeout(250);
   await waitForSettledPlanner(livePage,width,'live December forecast');
   await assertLiveWaterVerdict('each December viewport retains its actual lake context');
   if(width<=760)await assertPhoneSelection(livePage,width);
   await assertContrast(grand);
   const detailLayout=await assertMapDetailComposition(livePage,width,'live December detail');
   const dimensions=await livePage.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(dimensions.scroll<=dimensions.width+2,'live detail horizontal overflow at '+width+': '+JSON.stringify(dimensions));
   await livePage.screenshot({path:path.join(OUT,'shorefeel-live-december-detail-'+width+'.png'),fullPage:true});
   liveDetailLayouts.push({width,detailLayout,horizontalOverflow:false});
   liveReport.push({width,mapLayout:liveMapLayouts.find(x=>x.width===width).mapLayout,detailLayout});
  }
  const summarizeLiveRow=row=>({
   status:row.status,provider:row.provider,validAt:row.validAt||null,issuedAt:row.issuedAt||null,
   airF:row.airF??null,feelsLikeF:row.feelsLikeF??null,windMph:row.windMph??null,
   water:row.water?{kind:row.water.kind,tempF:row.water.tempF,analysisAt:row.water.analysisAt,distanceKm:row.water.distanceKm}:null
  });
  const liveEvidence={
   page:'/great-lakes-beaches/around-the-lakes/',fixture:false,renderedAt:new Date().toISOString(),
   season:liveDetailBody.season,map:summarizeLiveRow(liveMapRow),detail:summarizeLiveRow(liveDetailRow),
   mapViewports:liveMapLayouts,detailViewports:liveDetailLayouts,viewports:liveReport,
   realMapTiles:liveTiles,tileFailures:liveTileFailures,apiRequests:liveApiCalls.map(u=>u.pathname+u.search),browserErrors:liveErrors
  };
  fs.writeFileSync(path.join(OUT,'shorefeel-live-december-report.json'),JSON.stringify(liveEvidence,null,2));
  assert.deepEqual(liveErrors,[],'live December browser exceptions');
  await liveContext.close();

  console.log(JSON.stringify({passed:true,fixture:FIXTURE,synthetic:true,viewports:report,liveDecember:liveEvidence,
   water:'map shows only verified same-lake satellite pixels within 4 km and 36 hours; unavailable values explicitly abstain',
   providers:'NWS and ECCC detail panels; ECCC upcoming forecast marker and visit-hour planner accepted'},null,2));
 }finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
 }
}
start().catch(error=>{console.error(error);process.exitCode=1;});
