#!/usr/bin/env node
'use strict';
// Browser acceptance against real build-generated HTML/JS; mocked API scenarios
// are explicitly test-only, never claims of a real resort's operating status.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const chromium=require('playwright').chromium;
const {RESORTS}=require('../lib/michigan-ski/resorts');
const root=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../artifacts/michigan-ski');
fs.mkdirSync(out,{recursive:true});
let mode='one-open',tileOutage=false,mixedForecast=false;
// Deterministic test-only tiles; real provider visibility is a separate production gate.
const fixtureTile=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jxZkAAAAASUVORK5CYII=','base64');
async function mockTiles(ctx){await ctx.route('https://*.basemaps.cartocdn.com/**',route=>tileOutage?route.abort():route.fulfill({contentType:'image/png',body:fixtureTile}));}
const beforeTarget=Date.parse('2026-11-25T17:00:00Z'),afterTarget=Date.parse('2026-11-27T17:00:00Z');
let fixtureNow=beforeTarget,operatorAge=3600000,apiRequests=0;
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
function snapshot(){
 const now=new Date(fixtureNow).toISOString(),report=new Date(fixtureNow-operatorAge).toISOString();
 return {ok:true,generatedAt:now,season:'2026-27',policy:'PROVISIONAL',health:{nwsAlerts:'UNAVAILABLE',localStormReports:'UNAVAILABLE',nwsGridAvailable:0,officialReportsChecked:16,officialReportsParsed:mode==='one-open'?2:0},resorts:RESORTS.map(r=>{
  const isOpen=mode==='one-open'&&r.slug==='caberfae-peaks';
  const isClosed=mode==='one-open'&&r.slug==='nubs-nob';
  return {...r,official:isClosed?{status:'CLOSED_PER_OPERATOR',url:r.snow,lifts:{open:0,total:5},reportUpdatedAt:report,checkedAt:now}:r.slug==='alpine-valley'?{status:'NOT_CONNECTED',url:null,checkedAt:now}:isOpen?
   {status:'OPEN_PER_OPERATOR',url:'https://caberfaepeaks.com/snow-report/',lifts:{open:2,total:5},trails:{open:8,total:27},reportUpdatedAt:report,checkedAt:now}:
   mode==='undated'&&r.slug==='pine-knob'?
   {status:'UNVERIFIED',url:r.snow,reason:'UNDATED_OPERATOR_REPORT',lifts:{open:0,total:13},reportUpdatedAt:null,checkedAt:now}:
   mode==='undated'&&r.slug==='snowriver'?
   {status:'UNVERIFIED',url:r.snow,reason:'UNDATED_OPERATOR_REPORT',lifts:{open:1,total:10},operatorStatusText:'Anticipated opening December 5',reportUpdatedAt:null,checkedAt:now}:
   {status:'UNVERIFIED',url:r.snow,reason:'SOURCE_UNAVAILABLE',reportUpdatedAt:null,checkedAt:now},
   ranking:{score:null,verdict:'OFF_SEASON_PLANNING',components:{travelValue:0}},
   weather:{alerts:[],weatherCoverage:'NWS_GRID_UNAVAILABLE',skiDays:{
    saturday:{date:'2026-11-28',snowInches:mixedForecast?(r.slug==='pine-knob'?0:r.slug==='mt-bohemia'?3.5:null):null,lowF:null,highF:null},
    sunday:{date:'2026-11-29',snowInches:null,lowF:null,highF:null}},
    report24:null,report48:null,forecastSnowInches:null,lakeEffectWind:{status:'DATA_UNAVAILABLE'},
    snowmaking:{status:'UNAVAILABLE'}}};
 })};
}
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/api/michigan-ski'){apiRequests++;res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(snapshot()));return;}
  if(url.pathname==='/api/carto-basemap-config'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({provider:'CARTO',key:'test-only-not-a-real-key'}));return;}
  const route=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
  const file=path.resolve(root,'.'+route);
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  const st=await fs.promises.stat(file).catch(()=>null);
  if(!st?.isFile()){res.writeHead(404);res.end('Not found');return;}
  // Model an edge-cached API and slow secondary deferred script, reproducing the public event race.
  if(url.pathname==='/assets/michigan-ski-map.js')await new Promise(resolve=>setTimeout(resolve,500));
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
  res.end(await fs.promises.readFile(file));
 }catch{res.writeHead(500);res.end('Error');}
});
function need(ok,label){if(!ok)throw Error(label);}
async function run(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/michigan-ski-hills/';
 const report={date:new Date().toISOString(),cases:[],screenshots:[],errors:[]};
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const width of [360,390,768,1280,1440]){
   mode='one-open';fixtureNow=beforeTarget;
   const ctx=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1,reducedMotion:'reduce',hasTouch:width<=390,isMobile:width<=390});
   await mockTiles(ctx);
   const page=await ctx.newPage(),errors=[];
   await page.clock.setFixedTime(new Date(fixtureNow));
   page.on('pageerror',e=>errors.push(e.message));
   const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
   need(response.status()===200,width+' hub loads');
   await page.waitForFunction(()=>document.querySelector('#ski-open-count')?.textContent.includes('1 confirmed open'),null,{timeout:20000});
   need(await page.locator('#ski-operating-list .ski-operation-row').count()===17,width+' displays all downhill hills');
   need((await page.locator('#ski-operating-list').innerText()).includes('Caberfae Peaks'),width+' shows named official result');
   const closedRow=page.locator('.ski-operation-row').filter({hasText:"Nub's Nob"});
   need((await closedRow.innerText()).includes('lists zero lifts running'),width+' closed report has consistent evidence');
   need(!(await closedRow.innerText()).includes('could not be established'),width+' no contradictory closure note');
   const openRow=page.locator('.ski-operation-row').filter({hasText:'Caberfae Peaks'});
   need((await openRow.innerText()).includes('confirms lifts running'),width+' open report has consistent evidence');
   await page.waitForFunction(()=>document.querySelectorAll('#ski-resort-carousel .ski-carousel-card').length===18,null,{timeout:20000});
   await page.waitForFunction(()=>document.querySelectorAll('#ski-point-map .ski-dot').length===18);
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('#ski-point-map .leaflet-tile')).some(img=>img.complete&&img.naturalWidth>0));
   need(await page.locator('#ski-point-map.leaflet-container').count()===1,width+' uses real Leaflet renderer');
   need(await page.locator('#ski-point-map .ski-marker-value.neutral .ski-location-dot').count()===18,width+' missing forecasts use neutral pins');
   need((await page.locator('#ski-point-map .ski-marker-value').allTextContents()).every(v=>v===''),width+' no question marks or fabricated values');
   need((await page.locator('#ski-map-forecast-note').innerText()).includes('Snowfall amounts are not available'),width+' explains missing forecast once above map');
   need((await page.locator('script[src*="michigan-ski-map.js"]').getAttribute('src')).includes('?v=carto-'),width+' map uses release-versioned script');
   need((await page.locator('link[href*="michigan-ski.css"]').getAttribute('href')).includes('?v=carto-'),width+' map uses release-versioned styles');
   need((await page.locator('#ski-point-map .leaflet-control-attribution').innerText()).includes('CARTO'),width+' CARTO attribution');
   if(width<=390){need(await page.locator('#ski-map-drag').isVisible(),width+' deliberate touch dragging toggle');await page.locator('#ski-map-drag').click();need(await page.locator('#ski-map-drag').getAttribute('aria-pressed')==='true',width+' touch dragging enabled');await page.locator('#ski-map-drag').click();}
   const mapImage=path.join(out,width+'-carto-fixture.png');await page.locator('.ski-map-explorer').screenshot({path:mapImage});report.screenshots.push(path.basename(mapImage));
   need(await page.locator('#ski-resort-carousel .is-selected').count()===1,width+' exactly one selected card');
   const dynamicMaps=await page.locator('.ski-carousel-card').evaluateAll(cards=>cards.map(card=>({name:card.querySelector('.ski-card-select').textContent,href:card.querySelector('.ski-card-maps')?.href,staticHref:document.querySelector('.ski-directory a[href="/michigan-ski-hills/'+card.dataset.slug+'/"]')?.parentElement.querySelector('.ski-directory-maps')?.href})));
   need(dynamicMaps.every(v=>v.href&&v.href===v.staticHref&&new URL(v.href).pathname==='/maps/search/'&&new URL(v.href).searchParams.get('query').startsWith(v.name+',')),width+' named resort search matches no-JS link');
   const first=await page.locator('#ski-resort-carousel .is-selected').getAttribute('data-slug');
   await page.locator('#ski-carousel-next').click();
   need(await page.locator('#ski-resort-carousel .is-selected').getAttribute('data-slug')!==first,width+' next arrow changes selected hill');
   need(await page.locator('#ski-point-map .ski-dot.selected').getAttribute('data-slug')===await page.locator('#ski-resort-carousel .is-selected').getAttribute('data-slug'),width+' pin and carousel match');
   await page.locator('#ski-carousel-prev').click();
   need(await page.locator('#ski-resort-carousel .is-selected').getAttribute('data-slug')===first,width+' A-B-A selection is reversible');
   await page.locator('#ski-point-map .ski-dot[data-slug="mt-bohemia"]').click();
   need(await page.locator('#ski-resort-carousel .is-selected').getAttribute('data-slug')==='mt-bohemia',width+' selecting map pin opens the correct card');
   await page.locator('#ski-map-selected').click();
   need(await page.locator('#ski-point-map .ski-dot.selected').getAttribute('data-slug')==='mt-bohemia',width+' zoom preserves selected resort');
   // Native carousel scrolling after zoom must reveal a distant selected pin without a reset.
   const pinInMap=slug=>page.evaluate(slug=>{
    const map=document.querySelector('#ski-point-map').getBoundingClientRect();
    const pin=document.querySelector('#ski-point-map .ski-dot[data-slug="'+slug+'"]').getBoundingClientRect();
    return pin.left>=map.left&&pin.right<=map.right&&pin.top>=map.top&&pin.bottom<=map.bottom;
   },slug);
   need(!(await pinInMap(first)),width+' distant resort is initially outside the zoomed map');
   await page.locator('#ski-resort-carousel').evaluate((track,slug)=>{
    const card=Array.from(track.querySelectorAll('.ski-carousel-card')).find(card=>card.dataset.slug===slug);
    const origin=track.getBoundingClientRect().left+track.clientLeft+(parseFloat(getComputedStyle(track).scrollPaddingLeft)||0);
    track.scrollTo({left:track.scrollLeft+card.getBoundingClientRect().left-origin,behavior:'instant'});
   },first);
   await page.waitForFunction(slug=>document.querySelector('#ski-resort-carousel .is-selected')?.dataset.slug===slug,first);
   need(await pinInMap(first),width+' native carousel scroll reveals distant selected marker');
   need(!(await pinInMap('mt-bohemia')),width+' native scroll retains close zoom instead of resetting statewide');
   await page.locator('#ski-map-reset').click();
   await page.locator('#ski-point-map .ski-dot[data-slug="mt-bohemia"]').focus();await page.keyboard.press('Enter');
   need(await page.locator('#ski-resort-carousel .is-selected').getAttribute('data-slug')==='mt-bohemia',width+' keyboard marker selection');
   // Horizontal scrolling must reach every trailing card, not just the arrows.
   const cardSlugs=await page.locator('#ski-resort-carousel .ski-carousel-card').evaluateAll(cards=>cards.map(card=>card.dataset.slug));
   for(const slug of cardSlugs.slice(-3)){
    await page.locator('#ski-resort-carousel').evaluate((track,slug)=>{
     const card=Array.from(track.querySelectorAll('.ski-carousel-card')).find(card=>card.dataset.slug===slug);
     const origin=track.getBoundingClientRect().left+parseFloat(getComputedStyle(track).scrollPaddingLeft);
     track.scrollTo({left:track.scrollLeft+card.getBoundingClientRect().left-origin,behavior:'instant'});
    },slug);
    try{
     await page.waitForFunction(slug=>document.querySelector('#ski-resort-carousel .is-selected')?.dataset.slug===slug,slug,{timeout:5000});
    }catch(error){
     const state=await page.locator('#ski-resort-carousel').evaluate(track=>({left:track.scrollLeft,max:track.scrollWidth-track.clientWidth,selected:track.querySelector('.is-selected')?.dataset.slug,positions:Array.from(track.querySelectorAll('.ski-carousel-card')).slice(-3).map(card=>({slug:card.dataset.slug,left:card.getBoundingClientRect().left-track.getBoundingClientRect().left}))}));
     throw Error(width+' trailing scroll failed for '+slug+' '+JSON.stringify(state),{cause:error});
    }
    need(await page.locator('#ski-point-map .ski-dot.selected').getAttribute('data-slug')===slug,width+' trailing scroll selects matching pin '+slug);
   }
   need(await page.locator('#ski-carousel-next').isDisabled(),width+' last card disables next');
   await page.locator('#ski-day').selectOption('sunday');
   need((await page.locator('#ski-resort-carousel .is-selected').innerText()).includes('Sunday'),width+' carousel switches the NWS day');
   await page.locator('#ski-day').selectOption('saturday');
   const overflow=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
   need(overflow.scroll<=overflow.viewport+2,width+' horizontal overflow '+JSON.stringify(overflow));
   const title=await page.title();
   need(title==='Is there snow on Michigan ski hills today? | NOAA snow depth',width+' title gate');
   const top=path.join(out,width+'-top.png');
   await page.screenshot({path:top});report.screenshots.push(path.basename(top));
   const board=path.join(out,width+'-operator-board.png');
   await page.locator('.ski-operations').screenshot({path:board});report.screenshots.push(path.basename(board));
   await page.locator('#ski-open-filter').click();
   need(await page.locator('#ski-open-filter').getAttribute('aria-pressed')==='true',width+' open filter pressed');
   need(await page.locator('#ski-operating-list .ski-operation-row').count()===1,width+' filtered operating board');
   need(await page.locator('#resort-list .hill').count()===1,width+' filtered all hills list');
   need(await page.locator('#ski-resort-carousel .ski-carousel-card').count()===1,width+' open-now filter changes carousel');
   need(await page.locator('#ski-point-map .ski-dot').count()===1,width+' open-now filter changes map');
   await page.locator('#ski-plan-filter').click();
   need(await page.locator('#ski-plan-filter').getAttribute('aria-pressed')==='true',width+' plans filter pressed');
   need(await page.locator('#ski-open-filter').getAttribute('aria-pressed')==='false',width+' exclusive filters');
   need(await page.locator('#ski-operating-list .ski-operation-row').count()===6,width+' six published plans');
   need(await page.locator('#resort-list .hill').count()===6,width+' resort comparison follows planned view');
   need(await page.locator('#ski-resort-carousel .ski-carousel-card').count()===6,width+' opening plans filter changes carousel');
   need(await page.locator('#ski-point-map .ski-dot').count()===6,width+' opening plans filter changes map');
   need((await page.locator('#ski-operating-list .ski-operation-row').first().innerText()).includes('Ski Brule'),width+' earliest plan first');
   need((await page.locator('#ski-filter-result').innerText()).includes('not confirmed openings'),width+' no plan treated as open');
   await page.locator('#region').selectOption('northern-lower');
   need(await page.locator('#region').inputValue()==='northern-lower',width+' one shared area selection');
   need(await page.locator('#ski-operating-list .ski-operation-row').count()===4,width+' four northern lower plans');
   need(await page.locator('#resort-list .hill').count()===4,width+' main list area sync');
   need(await page.locator('#ski-resort-carousel .ski-carousel-card').count()===4,width+' region filters map carousel');
   await page.locator('#region').selectOption('western-up');
   need(await page.locator('#ski-resort-carousel .ski-carousel-card').count()===1,width+' western UP filter updates carousel');
   await page.locator('#region').selectOption('all');
   await page.locator('#ski-open-filter').click();
   need(await page.locator('#ski-operating-list .ski-operation-row').count()===1,width+' plans to open');
   need(await page.locator('#ski-plan-filter').getAttribute('aria-pressed')==='false',width+' plans mode reset');
   await page.locator('#ski-open-filter').click();
   need(await page.locator('#ski-operating-list .ski-operation-row').count()===17,width+' A-B-A restores all');
   need(await page.locator('#resort-list .hill').count()===18,width+' full ranking includes Nordic option');
   need(await page.locator('#ski-resort-carousel .ski-carousel-card').count()===18,width+' reset restores all map carousel cards');
   mode='all-down';
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#ski-open-count')?.textContent.includes('0 confirmed open'),null,{timeout:20000});
   need(await page.locator('#ski-operating-list .ski-operation-row').count()===17,width+' all-down links retained');
   const failure=await page.locator('#ski-operating-list').innerText();
   need(failure.includes('No dated operator reports were verified'),width+' all-down caution visible');
   need(!failure.includes('Open per operator'),width+' no false open when all operator sources fail');
   need((await page.locator('#ski-operating-list').innerText()).includes('Next operator-announced opening target: Ski Brule'),width+' operator opening plan shown during source failures');
   need(await page.locator('.ski-unconfirmed').count()===1,width+' groups source gaps into an expandable summary');
   const down=path.join(out,width+'-all-sources-down.png');
   await page.locator('.ski-operations').screenshot({path:down});report.screenshots.push(path.basename(down));
   fixtureNow=afterTarget;
   await page.clock.setFixedTime(new Date(fixtureNow));
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#ski-open-count')?.textContent.includes('0 confirmed open'),null,{timeout:20000});
   const nextTarget=await page.locator('.ski-next-opening').innerText();
   need(nextTarget.includes('Next operator-announced opening target: Crystal Mountain'),width+' expired November 26 target excluded');
   need(!nextTarget.includes('Ski Brule'),width+' past target not labeled upcoming');
   mode='undated';
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#ski-open-count')?.textContent.includes('0 confirmed open'),null,{timeout:20000});
   await page.locator('.ski-unconfirmed summary').click();
   const uncertain=await page.locator('#ski-operating-list').innerText();
   need(uncertain.includes('0 lifts listed · undated'),width+' zero-lift count is explicitly undated');
   need(uncertain.includes('Lift count undated'),width+' undated positive count cannot claim open');
   need(!uncertain.includes('Open per operator'),width+' no invented opening from a stale one-lift count');
   need(errors.length===0,width+' browser exceptions '+errors.join('; '));
   report.cases.push({width,initial:17,openFiltered:1,plansFiltered:6,regionFiltered:4,allSourcesDownNoOpen:true,overflow:false,jsErrors:errors.length});
   await ctx.close();
  }
  for(const width of [390,1280]){
   mode='one-open';fixtureNow=beforeTarget;operatorAge=36*3600000-60000;
   const live=await browser.newContext({viewport:{width,height:900}});
   await mockTiles(live);
   const page=await live.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(fixtureNow)});
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#ski-open-count')?.textContent.includes('1 confirmed open'));
   await page.waitForFunction(()=>document.querySelectorAll('#ski-point-map .ski-dot').length===18);
   const initial=apiRequests;
   await page.clock.fastForward(120000);
   need((await page.locator('#ski-open-count').innerText()).includes('0 confirmed open'),width+' operator report expires independently');
   need(await page.locator('#ski-point-map .ski-status-ring').count()===0,width+' stale operating markers removed');
   need(await page.locator('#ski-resort-carousel .ski-carousel-card').count()===18,width+' fresh forecast map remains');
   if(width===390)await page.clock.fastForward(2*3600000);
   else{await page.clock.setSystemTime(new Date(fixtureNow+2*3600000+1000));await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));}
   need((await page.locator('#updated').innerText()).includes('expired'),width+' expired snapshot warning');
   for(const sel of ['#ski-point-map .ski-dot','#ski-resort-carousel .ski-carousel-card','#resort-list .hill','#ski-decision-results .decision-candidate','#ski-operating-list .ski-operation-row'])need(await page.locator(sel).count()===0,width+' removes stale '+sel);
   await page.locator('#ski-day').selectOption('sunday');
   need(await page.locator('#ski-point-map .ski-dot').count()===0,width+' map cannot resurrect expired evidence');
   need(await page.locator('.ski-directory a:not(.ski-directory-maps)').count()===18,width+' static directory preserved');
   need(apiRequests===initial,width+' no automatic API requests');
   need(errors.length===0,width+' browser errors '+errors.join('; '));
   report.cases.push({width,operatorExpiry:true,bundleExpiry:true,noPolling:true});await live.close();
  }
  operatorAge=3600000;mode='one-open';fixtureNow=beforeTarget;tileOutage=true;
  const downCtx=await browser.newContext({viewport:{width:390,height:900}});await mockTiles(downCtx);
  const downPage=await downCtx.newPage();await downPage.clock.setFixedTime(new Date(fixtureNow));
  await downPage.goto(url,{waitUntil:'domcontentloaded'});
  await downPage.waitForFunction(()=>document.querySelector('#ski-map-status')?.textContent.includes('CARTO tiles unavailable'));
  await downPage.waitForFunction(()=>document.querySelectorAll('#ski-point-map .ski-dot').length===18);
  need(await downPage.locator('#ski-point-map .michigan-point-svg').count()===1,'outline fallback retains actual mapped resorts');
  need(await downPage.locator('#ski-point-map .ski-map-pin.neutral').count()===18,'outline fallback also uses neutral pins');
  need(await downPage.locator('#ski-resort-carousel .ski-carousel-card').count()===18,'tile outage preserves carousel');
  await downPage.locator('.ski-map-explorer').screenshot({path:path.join(out,'390-carto-outage.png')});report.screenshots.push('390-carto-outage.png');
  await downPage.locator('#ski-point-map .ski-dot[data-slug="mt-bohemia"]').click();
  need(await downPage.locator('#ski-resort-carousel .is-selected').getAttribute('data-slug')==='mt-bohemia','fallback selection still works');
  // Allow native scroll events and layout to settle before exercising recovery.
  await downPage.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const recoveryState=()=>downPage.locator('#ski-resort-carousel').evaluate(track=>({selected:track.querySelector('.is-selected')?.dataset.slug,left:track.scrollLeft,viewport:track.clientWidth}));
  const beforeRetry=await recoveryState();
  need(beforeRetry.selected==='mt-bohemia','fallback selection persists before retry '+JSON.stringify(beforeRetry));
  tileOutage=false;
  await downPage.locator('#ski-map-retry').click();
  await downPage.waitForFunction(()=>document.querySelector('#ski-map-status')?.textContent.includes('CARTO map ready'));
  need(await downPage.locator('#ski-point-map.leaflet-container').count()===1,'retry restores CARTO without reload');
  need(await downPage.locator('#ski-point-map .ski-dot').count()===18,'retry restores all resort markers');
  const afterRetry=await recoveryState();
  need(afterRetry.selected==='mt-bohemia','retry preserves selection '+JSON.stringify({beforeRetry,afterRetry}));
  need(await downPage.locator('#ski-point-map .ski-dot.selected').getAttribute('data-slug')==='mt-bohemia','retry preserves selected map marker');
  await downCtx.close();report.cases.push({width:390,cartoOutageFallback:true,cartoRecovery:true});
  mixedForecast=true;
  const mixedCtx=await browser.newContext({viewport:{width:390,height:900}});await mockTiles(mixedCtx);
  const mixedPage=await mixedCtx.newPage();await mixedPage.clock.setFixedTime(new Date(fixtureNow));
  await mixedPage.goto(url,{waitUntil:'domcontentloaded'});
  await mixedPage.waitForFunction(()=>document.querySelectorAll('#ski-point-map .ski-marker-value').length===18);
  need(await mixedPage.locator('#ski-point-map .ski-marker-value.neutral').count()===16,'mixed forecasts preserve neutral markers');
  need(await mixedPage.locator('#ski-point-map [data-slug="pine-knob"] .ski-marker-value').innerText()==='0','valid zero is not missing');
  need(await mixedPage.locator('#ski-point-map [data-slug="mt-bohemia"] .ski-marker-value').innerText()==='3.5','numeric snowfall preserved');
  need((await mixedPage.locator('#ski-map-forecast-note').innerText()).includes('Numbers show NWS forecast snowfall'),'mixed availability legend');
  await mixedCtx.close();mixedForecast=false;
  const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:360,height:900}});
  const page=await ctx.newPage();
  await page.goto(url,{waitUntil:'domcontentloaded'});
  need(await page.locator('.ski-opening-evidence tbody tr').count()===17,'no-JS opening date table');
  need(await page.locator('#ski-operations-title').isVisible()&&
    (await page.locator('#ski-operations-title').innerText())==='Which Michigan ski resorts are open today?','no-JS answer');
  need(!(await page.locator('#ski-open-filter').isVisible()),'no-JS Open now hidden');
  need(!(await page.locator('#ski-plan-filter').isVisible()),'no-JS Opening plans hidden');
  need(!(await page.locator('#ski-resort-carousel').isVisible()),'no-JS map carousel hidden without working script');
  need(await page.locator('.ski-directory a:not(.ski-directory-maps)').count()===18,'all 18 guide links available with no JavaScript');
  need(await page.locator('.ski-directory-maps').count()===18,'all 18 named Google Maps searches available with no JavaScript');
  const staticMaps=await page.locator('.ski-directory-maps').evaluateAll(links=>links.map(a=>a.href));
  need(staticMaps.every(h=>new URL(h).pathname==='/maps/search/'&&new URL(h).searchParams.has('query')),'static links are searches, not directions');
  const img=path.join(out,'360-no-javascript.png');await page.screenshot({path:img});report.screenshots.push(path.basename(img));
  report.cases.push({width:360,javaScript:false,openingRows:17,answerVisible:true});
  await ctx.close();
  await require('./verify-michigan-ski-window.cjs').verify(browser);
 }catch(e){report.errors.push(String(e.stack||e));throw e;}
 finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
 }
}
run().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
