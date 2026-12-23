#!/usr/bin/env node
'use strict';
// Test actual page with explicit synthetic reports, not current Michigan snowfall.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const C=require('../public/assets/snow-totals-core.js');
const origin='http://127.0.0.1:4179',url=origin+'/michigan-snow-totals/?window=24h';
const out=path.resolve(__dirname,'../artifacts/snow-evidence');
const old=execFileSync('git',['show','752cb8f48920a85b82403771acfa6019b66e544f:public/assets/michigan-snow-totals.js'],{encoding:'utf8'});
const stationBaseline=execFileSync('git',['show','3d77bd8c332bda92758fa739b580e320130c7ae4:public/assets/michigan-snow-totals.js'],{encoding:'utf8'});
const expiryBaseline=execFileSync('git',['show','a19541517056fd0357241cfdfad5fdf4e8101015:public/assets/michigan-snow-totals.js'],{encoding:'utf8'});
const coreBaseline=execFileSync('git',['show','3d77bd8c332bda92758fa739b580e320130c7ae4:public/assets/snow-totals-core.js'],{encoding:'utf8'});
const leaflet=path.dirname(require.resolve('leaflet/dist/leaflet.js'));
fs.mkdirSync(out,{recursive:true});
const now=Date.now();
const row=(place,county,region,inches,lat,lon,age=2)=>({place,county,region,inches,lat,lon,reportedAt:new Date(now-age*3600000).toISOString(),measured:true,sourceLabel:'QA fixture observer',source:'QA fixture observer',remark:'Synthetic acceptance fixture',office:'MQT',productUrl:null});
const rows=[row('Herman','Baraga','keweenaw',6.4,46.7,-88.4),row('Example zero','Houghton','keweenaw',0,47.1,-88.5)];
const historical=row('Historical fixture','Baraga','keweenaw',3,46.7,-88.4,240);
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZkAAAAASUVORK5CYII=','base64');
function payload(mode){
 if(mode==='snapshot'||mode==='bulk')return {...payload('current'),degraded:true,reportSource:'bulk',
  generatedAt:new Date(now-3600000).toISOString(),snapshot:mode==='snapshot'};
 const reports=mode==='quiet'?[]:rows;
 const generatedAt=new Date(now-(mode==='stale'?3:0)*3600000).toISOString();
 return {ok:mode!=='failed',generatedAt,degraded:false,reports:mode==='failed'?[]:reports,windows:Object.fromEntries(C.WINDOWS.map(w=>[w,{placeCount:C.rowsFor(reports,w,now).length}])),alerts:[],offices:[],lastSnow:mode==='quiet'?{latest:historical,reportedAt:historical.reportedAt,sameDay:[historical]}:null};
}
function stationPayload(mode){
 const through=C.detroitDate(now-86400000);
 const start=C.seasonStart(new Date(through+'T12:00:00Z'));
 const station={id:'qa-mqt',name:'Marquette QA station',region:'eastern-up',lat:46.54,lon:-87.4,total:12.3,normal:10,pctOfNormal:123,missing:0,complete:true,first:null,firstSnowNormal:null};
 const last={...station,total:42,pctOfNormal:100};
 const other={...station,id:'qa-other',name:'Distant QA station',lat:47.1,lon:-88.5,total:20};
 if(mode==='local-zero'||mode==='local-missing'){station.total=0;station.pctOfNormal=0;}
 if(mode==='local-missing'){station.complete=false;station.missing=8;}
 if(mode==='local-invalid'){station.total=null;station.pctOfNormal=null;}
 if(mode==='local-partial'){station.complete=false;station.missing=8;}
 return {ok:mode!=='failed-season',generatedAt:mode==='invalid-season'?'not-a-date':new Date(now+(mode==='future-season'?3:mode==='stale-season'?-37:mode==='near-expiry-season'?-35.99:0)*3600000).toISOString(),season:{label:C.seasonLabel(start),start,through,anySnow:true,stations:[station,other]},lastSeason:{label:'Historical QA season',stations:[last]}};
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
 const report={fixture:'Synthetic NWS rows; pinned Leaflet; local fixture tiles, no live provider or ads',cases:[]};
 async function pageFor(width,mode='current',baseline=false,js=true,stationMode=null,clock=false,tileMode='normal'){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',javaScriptEnabled:js});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  if(clock)await page.clock.install({time:new Date(now)});
  let requests=0,tileRequests=0,tilesRecover=false;
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin){
    if(u.pathname==='/api/michigan-snow-totals'){
     requests++;
     const data=u.searchParams.has('view')?(stationMode?stationPayload(stationMode):{ok:true,generatedAt:new Date(now).toISOString(),season:null}):payload(mode);
     return route.fulfill({status:data.ok?200:503,json:data});
    }
    if(baseline==='local'&&u.pathname==='/assets/snow-totals-core.js')return route.fulfill({contentType:'application/javascript',body:coreBaseline});
    if(baseline&&u.pathname==='/assets/michigan-snow-totals.js')return route.fulfill({contentType:'application/javascript',body:baseline==='expiry'?expiryBaseline:baseline==='station'||baseline==='local'?stationBaseline:old});
    return route.continue();
   }
   if(u.hostname==='unpkg.com'&&u.pathname.startsWith('/leaflet@1.9.4/dist/')){
    const f=path.resolve(leaflet,u.pathname.slice('/leaflet@1.9.4/dist/'.length));
    if(f.startsWith(leaflet+path.sep)&&fs.existsSync(f))return route.fulfill({path:f,headers:{'access-control-allow-origin':'*','content-type':f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'image/png'}});
   }
   if(u.hostname.endsWith('.tile.openstreetmap.org')){
    tileRequests++;
    if(tileMode==='outage'&&!tilesRecover)return route.fulfill({status:503,body:'unavailable'});
    if(tileMode==='partial'&&tileRequests<=3)return route.fulfill({status:503,body:'unavailable'});
    return route.fulfill({body:png,contentType:'image/png'});
   }
   return route.abort();
  });
  await page.goto(url,{waitUntil:'domcontentloaded'});
  return {ctx,page,errors,requestCount:()=>requests,recoverTiles:()=>{tilesRecover=true;}};
 }
 async function screenshot(page,name,locator){await page.locator(locator).screenshot({path:path.join(out,name+'.png'),animations:'disabled'});}
 async function ready(page){await page.locator('#regionChips button[data-region="eastern-up"]').waitFor();}
 async function select(page,region){await page.locator('#regionChips button[data-region="'+region+'"]').click();}
 async function noOverflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 try{
  // Capture the actual previous renderer's contradictory regional result.
  const base=await pageFor(390,'current',true);
  await ready(base.page);await select(base.page,'eastern-up');
  assert.match(await base.page.locator('#snowSummary').innerText(),/anywhere in Michigan/);
  assert.match(await base.page.locator('#regionChips button[data-region="eastern-up"]').innerText(),/\b0$/);
  await screenshot(base.page,'before-390-regional-empty','.snow-answer');await base.ctx.close();
  for(const width of [360,390,768,1280,1440]){
   const {ctx,page,errors}=await pageFor(width);await ready(page);
   assert.match(await page.locator('#snowSummary').innerText(),/6\.4 in\./);
   await select(page,'eastern-up');
   const summary=page.locator('#snowSummary');
   assert.match(await summary.innerText(),/Eastern U\.P\./);assert.match(await summary.innerText(),/Actual snowfall is unknown/);
   assert.doesNotMatch(await summary.innerText(),/anywhere in Michigan|Herman/);
   assert.match(await page.locator('#regionChips button[data-region="eastern-up"]').innerText(),/No reports/);
   assert.match(await page.locator('#mapNote').innerText(),/Actual snowfall is unknown/);
   await noOverflow(page);
   if(width===390||width===1280)await screenshot(page,'after-'+width+'-regional-empty','.snow-answer');
   await select(page,'keweenaw');
   assert.match(await summary.innerText(),/6\.4 in\./);
   await page.locator('.report-table-disclosure summary').click();
   assert.match(await page.locator('#snowTable tbody').innerText(),/0 in\./);
   await select(page,'');
   assert.match(await summary.innerText(),/Michigan/);
   assert.equal(await page.locator('#regionChips button[data-region=""]').getAttribute('aria-pressed'),'true');
   await noOverflow(page);
   assert.deepEqual(errors,[]);
   report.cases.push({width,state:'current-empty-recovery',result:'PASS'});await ctx.close();
  }
  for(const mode of ['bulk','snapshot']){
   const {ctx,page,errors}=await pageFor(390,mode,false,true,null,true);
   await ready(page);
   const summary=page.locator('#snowSummary');
   assert.match(await page.locator('#snowStamp').innerText(),/backup export/);
   assert.match(await summary.innerText(),/Herman/);
   if(mode==='snapshot'){
    assert.match(await summary.innerText(),/Saved reports from/);
    await select(page,'eastern-up');
    assert.match(await summary.innerText(),/Newer reports may be missing/);
    assert.equal(await summary.getByRole('button',{name:'Refresh reports'}).count(),1);
    await page.clock.fastForward(3600000+1000);
    assert.match(await summary.innerText(),/rankings are paused/);
    assert.doesNotMatch(await summary.innerText(),/Herman|Saved reports/);
   }else assert.doesNotMatch(await summary.innerText(),/Saved reports/);
   await noOverflow(page);assert.deepEqual(errors,[]);
   report.cases.push({width:390,state:mode,result:'PASS'});await ctx.close();
  }
  for(const mode of ['quiet','stale','failed']){
   const {ctx,page,errors}=await pageFor(390,mode);
   const summary=page.locator('#snowSummary');
   if(mode==='quiet'){
    await ready(page);assert.match(await summary.innerText(),/Most recent archived report/);
    assert.match(await page.locator('#mapNote').innerText(),/Historical map/);
    await select(page,'eastern-up');
    assert.match(await summary.innerText(),/Actual snowfall is unknown/);
    assert.doesNotMatch(await summary.innerText(),/Historical fixture/);
    assert.doesNotMatch(await page.locator('#mapNote').innerText(),/Historical map/);
   }else{
    await page.waitForFunction(m=>document.querySelector('#snowSummary').textContent.includes(m),mode==='stale'?'rankings are paused':'did not respond');
    const first=await summary.innerText();
    if(mode==='failed')await page.locator('.windows button[data-window="168h"]').click();
    assert.equal(await summary.innerText(),first);
    await page.locator('#townSearch').fill('Marquette');
    await page.getByRole('button',{name:'Find',exact:true}).click();
    await page.locator('#townResult').getByText(/Current snow reports are not available/).waitFor();
    await page.locator('#townSearch').fill('Grayling');
    await page.getByRole('button',{name:'Find',exact:true}).click();
    await page.locator('#townResult a[href*="/trails/hanson/"]').waitFor({timeout:5000});
    assert.match(await page.locator('#townResult [data-ski-check="hill"]').getAttribute('href'),/hill=treetops#myHills/);
    assert.equal(await page.locator('#townResult .since-last,#townResult .near').count(),0);
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('ciz:michigan-snow-totals:towns:v1')).every(row=>!row.lastCheckedAt)));
    await screenshot(page,'town-ski-'+mode,'#townResult');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#townResult a[href*="/trails/hanson/"]').waitFor({timeout:5000});
    await page.locator('#townResult').getByText(/Current snow reports are not available/).waitFor();
    await page.locator('#townSearch').fill('Unknown town');
    await page.getByRole('button',{name:'Find',exact:true}).click();
    await page.locator('#townResult .town-ski').waitFor({state:'detached',timeout:5000});
    assert.equal(await page.locator('#shareBtn').isVisible(),false);
   }
   assert.deepEqual(errors,[]);await noOverflow(page);await screenshot(page,'after-390-'+mode,'.snow-answer');
   report.cases.push({width:390,state:mode,result:'PASS'});await ctx.close();
  }
  // The town is useful before any reports arrive, even if the request later fails.
  {
   const {ctx,page,errors}=await pageFor(390);
   await ready(page);
   let release;
   const pending=new Promise(resolve=>{release=resolve;});
   await page.route(origin+'/api/michigan-snow-totals',async route=>{await pending;await route.abort();});
   await page.goto(url+'&town=Grayling',{waitUntil:'domcontentloaded'});
   await page.locator('#townResult a[href*="/trails/hanson/"]').waitFor({timeout:5000});
   assert.match(await page.locator('#townResult').innerText(),/Checking for current snow reports/);
   release();
   await page.locator('#townResult').getByText(/Current snow reports are not available/).waitFor({timeout:5000});
   assert.equal(await page.locator('#townResult [data-ski-check]').count(),2);
   assert.equal(await page.locator('#shareBtn').isVisible(),false);
   await noOverflow(page);assert.deepEqual(errors,[]);await ctx.close();
   report.cases.push({width:390,state:'town links independent of report request',result:'PASS'});
  }
  // A partial tile failure must not remove the map; a complete failure offers a retry.
  const partial=await pageFor(390,'current',false,true,'fresh-season',false,'partial');
  await partial.page.locator('#snowMap img.leaflet-tile-loaded').first().waitFor();
  assert.equal(await partial.page.locator('#snowMap').isVisible(),true);
  assert.equal(await partial.page.locator('#snowMapRetry').isVisible(),false);
  assert.deepEqual(partial.errors,[]);await partial.ctx.close();
  const down=await pageFor(390,'current',false,true,'fresh-season',false,'outage');
  await down.page.locator('#snowMapRetry').waitFor();
  assert.equal(await down.page.locator('#snowMap').isVisible(),false);
  assert.match(await down.page.locator('#snowSummary').innerText(),/6\.4 in\./);
  assert.match(await down.page.locator('#snowTable tbody').innerText(),/Herman/);
  const beforeRetry=down.requestCount();down.recoverTiles();await down.page.locator('#snowMapRetry').click();
  await down.page.locator('#snowMap img.leaflet-tile-loaded').first().waitFor();
  assert.equal(await down.page.locator('#snowMap').isVisible(),true);
  assert.equal(await down.page.locator('#snowMapRetry').isVisible(),false);
  assert.equal(down.requestCount(),beforeRetry,'map retry does not refetch NWS observations');
  assert.deepEqual(down.errors,[]);await down.ctx.close();
  report.cases.push({width:390,state:'partial-tile-failure-and-total-outage-recovery',result:'PASS'});
  for(const width of [360,390,768,1280,1440]){
   const {page,ctx,errors}=await pageFor(width);
   await ready(page);
   async function lookup(name){
    await page.locator('#townSearch').fill(name);
    await page.getByRole('button',{name:'Find',exact:true}).click();
    await page.locator('#townResult').getByText(name,{exact:true}).first().waitFor({timeout:5000});
   }
   if(width<=390){
    await page.locator('.town-jump').click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'townSearch');
   }
   await lookup('Grayling');
   const xc=page.locator('#townResult [data-ski-check="xc"]');
   assert.match(await xc.getAttribute('href'),/\/trails\/hanson\/$/);
   await lookup('Gaylord');
   assert.match(await xc.getAttribute('href'),/\/trails\/aspen\/$/);
   assert.match(await page.locator('[data-ski-check="hill"]').getAttribute('href'),/hill=treetops#myHills/);
   await page.locator('[data-my-town]').filter({hasText:'Grayling'}).click();
   await page.locator('[href*="/trails/hanson/"]').waitFor({timeout:5000});
   await noOverflow(page);
   await screenshot(page,'town-ski-'+width,'#townResult');
   assert.deepEqual(errors,[]);await ctx.close();
  }
  // Same town, same report fixture, same season packet, pinned previous renderer.
  async function searchStation(page){
   await ready(page);
   await page.locator('#townSearch').fill('Marquette');
   await page.getByRole('button',{name:'Find',exact:true}).click();
   await page.locator('#townResult .season-line').waitFor();
   return page.locator('#townResult .season-line');
  }
  const prior=await pageFor(390,'current','station',true,'stale-season');
  const priorTown=await searchStation(prior.page);
  assert.match(await priorTown.innerText(),/Season so far.*12\.3 in\./);
  await screenshot(prior.page,'before-390-town-stale','#townResult');
  await prior.ctx.close();
  for(const width of [390,1280]){
   for(const stationMode of ['fresh-season','stale-season','future-season','invalid-season','failed-season']){
    const {ctx,page,errors}=await pageFor(width,'current',false,true,stationMode);
    const line=await searchStation(page);
    const value=await line.innerText();
    if(stationMode==='fresh-season'){
     assert.match(value,/Season so far.*12\.3 in\./);
     assert.doesNotMatch(value,/unavailable or out of date/);
    }else{
     assert.match(value,/Current-season station data is unavailable or out of date/);
     assert.doesNotMatch(value,/Season so far|12\.3 in\.|123% of normal/);
     assert.equal(await page.locator('#seasonCurrent').isVisible(),false);
    }
    assert.match(value,/Last winter.*42 in\./);
    await noOverflow(page);assert.deepEqual(errors,[]);
    if(stationMode==='stale-season'||stationMode==='fresh-season')await screenshot(page,'after-'+width+'-town-'+stationMode,'#townResult');
    report.cases.push({width,state:'town-'+stationMode,result:'PASS'});await ctx.close();
   }
  }
  const localPrior=await pageFor(390,'current','local',true,'local-zero');
  const localPriorLine=await searchStation(localPrior.page);
  assert.match(await localPriorLine.innerText(),/Season so far.*0 in\./);
  await screenshot(localPrior.page,'before-390-local-zero','#townResult');await localPrior.ctx.close();
  for(const width of [390,1280]){
   for(const mode of ['local-zero','local-missing','local-invalid','local-partial']){
    const {ctx,page,errors}=await pageFor(width,'current',false,true,mode);
    const line=await searchStation(page),value=await line.innerText();
    if(mode==='local-zero'){
     assert.match(value,/No measurable snow yet this season at the nearest climate station/);
    }else if(mode==='local-partial'){
     assert.match(value,/12\.3 in\./);
     assert.match(value,/reported total may be incomplete/);
     assert.doesNotMatch(value,/123% of normal/);
    }else{
     assert.match(value,/Season snowfall is not established/);
     assert.doesNotMatch(value,/No measurable snow yet|0 in\./);
    }
    assert.match(value,/Marquette QA station/);
    assert.match(value,/Last winter.*42 in\./);
    await noOverflow(page);assert.deepEqual(errors,[]);
    report.cases.push({width,state:mode,result:'PASS'});await ctx.close();
   }
  }
  // Real browser clock advancement with no extra requests or real-time wait.
  const oldTab=await pageFor(390,'current','expiry',true,'fresh-season',true);
  await searchStation(oldTab.page);
  await oldTab.page.clock.fastForward(2*3600000+1000);
  assert.equal(await oldTab.page.locator('.snow-peak-value').isVisible(),true);
  await oldTab.ctx.close();
  for(const width of [390,1280]){
   const tab=await pageFor(width,'current',false,true,'fresh-season',true);
   const {ctx,page,errors}=tab;await searchStation(page);
   await page.locator('#stormPulseList button').first().click();
   assert.equal(await page.locator('#selectedSnowReport').isVisible(),true);
   await page.locator('.season-data summary').click();
   assert.equal(await page.locator('#seasonCurrent').isVisible(),true,'fresh season table visible before report expiry');
   assert.equal(await page.locator('#seasonLiveBars').isVisible(),true);
   const initial=tab.requestCount();
   if(width===390)await page.clock.fastForward(2*3600000+1000);
   else {await page.clock.setSystemTime(new Date(now+2*3600000+1000));await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));}
   assert.match(await page.locator('#snowSummary').innerText(),/rankings are paused/);
   for(const selector of ['.snow-peak-value','#stormPulse','#selectedSnowReport','#snowMap','#showAll','#shareBtn'])assert.equal(Boolean(await page.locator(selector).count()&&await page.locator(selector).isVisible()),false,selector);
   assert.match(await page.locator('#snowTable tbody').innerText(),/unavailable/);
   assert.equal(await page.locator('#alertList').innerText(),'');
   assert.equal(await page.locator('.windows button').first().isDisabled(),true);
   assert.equal(await page.locator('#snowSummary button').innerText(),'Refresh reports');
   assert.equal(await page.locator('#seasonCurrent').isVisible(),true);
   assert.equal(await page.locator('#seasonLiveBars').isVisible(),true);
   assert.equal(tab.requestCount(),initial,'expiration adds no API requests');
   await noOverflow(page);assert.deepEqual(errors,[]);
   report.cases.push({width,state:'open-tab-report-expiry',result:'PASS'});await ctx.close();
  }
  const seasonTab=await pageFor(390,'current',false,true,'near-expiry-season',true);
  await searchStation(seasonTab.page);
  assert.match(await seasonTab.page.locator('#townResult').innerText(),/12\.3 in\./);
  await seasonTab.page.locator('.season-data summary').click();
  assert.equal(await seasonTab.page.locator('#seasonCurrent').isVisible(),true);
  assert.equal(await seasonTab.page.locator('#seasonLiveBars').isVisible(),true);
  const initial=seasonTab.requestCount();
  await seasonTab.page.clock.fastForward(120000);
  assert.match(await seasonTab.page.locator('#townResult').innerText(),/unavailable or out of date/);
  assert.doesNotMatch(await seasonTab.page.locator('#townResult').innerText(),/12\.3 in\./);
  assert.match(await seasonTab.page.locator('#townResult').innerText(),/Last winter.*42 in\./);
  assert.equal(await seasonTab.page.locator('#seasonCurrent').isVisible(),false);
  assert.equal(await seasonTab.page.locator('#seasonLiveBars').isVisible(),false);
  assert.equal(await seasonTab.page.locator('.snow-peak-value').isVisible(),true);
  assert.equal(seasonTab.requestCount(),initial);
  assert.deepEqual(seasonTab.errors,[]);
  report.cases.push({width:390,state:'open-tab-season-expiry',result:'PASS'});await seasonTab.ctx.close();
  const no=await pageFor(390,'current',false,false);
  assert.ok(await no.page.locator('#snowSummary a[href*="mesonet"]').isVisible());await noOverflow(no.page);await no.ctx.close();
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  console.log('Snow evidence-state browser acceptance passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
