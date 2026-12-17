#!/usr/bin/env node
'use strict';
// Actual checked-in Duluth page and Leaflet. AIS and third-party video/ads
// are isolated fixtures, never a statement about live harbor traffic.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../artifacts/duluth-pilot');
const leaflet=path.dirname(require.resolve('leaflet/dist/leaflet.js'));
fs.mkdirSync(out,{recursive:true});
let mode='reports';
const visitNow=Date.parse('2026-12-17T17:00:00Z'); // 11 am at Canal Park.
function fixture(){
 const now=mode==='visit'?visitNow:Date.now(),seen=new Date(now-120000).toISOString(),shift=mode==='shifted'?25*60000:0;
 const ship=(n,shipType,speedKnots,lat,lon,lengthMeters)=>({mmsi:String(366000000+n),name:'QA FIXTURE '+n,shipType,speedKnots,lat,lon,lengthMeters,seen,destination:'DULUTH'});
 const pick={...ship(1,70,10,46.79,-92.035,300),direction:'arrival',evidenceType:'lake-approach',confidence:.85,distanceNm:3,ageMinutes:2,sizeLabel:'cargo vessel',window:{start:new Date(now+900000+shift).toISOString(),midpoint:new Date(now+1200000+shift).toISOString(),end:new Date(now+1500000+shift).toISOString()}};
 if(mode==='visit'){
  const later={...pick,...ship(2,70,10,46.8,-92.035,300),window:Object.fromEntries(
   Object.entries(pick.window).map(([key,value])=>[key,new Date(Date.parse(value)+25*60000).toISOString()]))};
  return {ok:true,checkedAt:new Date(now).toISOString(),attribution:[],mapVessels:[pick,later],candidates:[pick,later],watchPick:pick};
 }
 return {ok:true,checkedAt:new Date(now).toISOString(),attribution:[{credit:'QA fixture, not live AIS'}],mapVessels:mode==='empty'?[]:[pick,ship(2,52,5,46.80,-92.065,25),ship(3,null,null,46.77,-92.05,200),ship(4,37,0,46.76,-92.075,12)],candidates:mode==='empty'?[]:[pick],watchPick:mode==='empty'?null:pick};
}
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname==='/api/duluth-canal'){
   res.writeHead(mode==='failed'?503:200,{'Content-Type':'application/json'});
   return res.end(JSON.stringify(mode==='failed'?{ok:false}:fixture()));
  }
  if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/_vercel/')){res.writeHead(404);return res.end();}
  const name=['/duluth-canal-park/','/great-lakes-freighter-tracking/'].includes(u.pathname)?u.pathname+'index.html':u.pathname;
  const file=path.resolve(root,'.'+name);
  if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
  const data=await fs.promises.readFile(file).catch(()=>null);
  if(!data){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(data);
 }catch{res.writeHead(500);res.end();}
});
const tile=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZkAAAAASUVORK5CYII=','base64');
async function main(){
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const origin='http://127.0.0.1:'+server.address().port,url=origin+'/duluth-canal-park/';
 let browser;const report={fixture:'Synthetic AIS, pinned real Leaflet, fixture tiles on all widths except 390 live tile smoke',cases:[]};
 async function context(width,opts={}){
  const ctx=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1,reducedMotion:'reduce',javaScriptEnabled:opts.js!==false});
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin)return route.continue();
   if(u.hostname==='unpkg.com'&&u.pathname.startsWith('/leaflet@1.9.4/dist/')){
    if(opts.noLeaflet)return route.abort();
    const file=path.resolve(leaflet,u.pathname.slice('/leaflet@1.9.4/dist/'.length));
    if(file.startsWith(leaflet+path.sep)&&fs.existsSync(file))return route.fulfill({path:file,headers:{'access-control-allow-origin':'*','content-type':mime[path.extname(file)]||'application/octet-stream'}});
    return route.abort();
   }
   if(u.hostname==='tile.openstreetmap.org'){
    if(opts.liveTiles)return route.continue();
    return route.fulfill({body:tile,contentType:'image/png'});
   }
   // No ads, analytics, external embeds, cameras or third-party side effects.
   return route.abort();
  });
  return ctx;
 }
 async function overflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow');}
 async function screenshot(page,name){await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});}
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true});
  for(const width of [360,390,768,1280,1440]){
   mode='reports';
   const ctx=await context(width,{liveTiles:width===390}),page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.locator('.ship-map-marker.is-selected.type-cargo').waitFor();
   assert.equal(await page.locator('.ship-map-marker').count(),4,'candidate deduplicated from local reports');
   assert.equal(await page.locator('.ship-map-marker.type-tug.is-local').count(),1);
   assert.equal(await page.locator('.ship-map-marker.type-unknown.is-motion-unknown').count(),1);
   assert.equal(await page.locator('.ship-map-marker.type-pleasure.is-stopped').count(),1);
   assert.equal(await page.locator('.watch-spot-marker').count(),3);
   await page.locator('.camera-network-marker').first().waitFor();
   await overflow(page);
   const save=page.locator('#saveDuluthShip');
   assert.equal(await page.locator('#cameraPlayer iframe').count(),0);
   assert.deepEqual(await page.locator('.watch-shortcuts a').evaluateAll(links=>links.map(link=>link.getAttribute('href'))),
    ['#ship-board','#cameraMonitor','#live-map','#lift-bridge','/great-lakes-freighter-tracking/#my-ships']);
   assert.ok(await page.locator('#cameraPlayer').evaluate(el=>el.getBoundingClientRect().top<844),'camera on first screen at '+width);
   assert.equal(await page.locator('#published-arrivals a[data-track-tool="duluth-harborlookout-forecast"]').isVisible(),true);
   assert.equal(await page.locator('.watch-shortcuts a').last().getAttribute('href'),'/great-lakes-freighter-tracking/#my-ships');
   assert.match(await page.locator('#watchPick .arrival-time').innerText(),/ CT$/);
   assert.match(await page.locator('#watchPick .arrival-detail').innerText(),/AIS report .* CT/);
   assert.ok(await page.locator('#watchPick .arrival-time').evaluate(el=>el.getBoundingClientRect().bottom<=844));
   assert.ok(await save.evaluate(el=>el.getBoundingClientRect().bottom<=844),'ship save on first screen at '+width);
   await screenshot(page,'duluth-watch-'+width);
   await page.locator('[data-show="departure"]').click();
   assert.equal(await page.locator('#anticipatedShips .timed').count(),0);
   assert.match(await page.locator('#anticipatedShips').innerText(),/No estimated departures/);
   await page.locator('[data-show="nearby"]').click();
   assert.equal(await page.locator('#anticipatedShips .ship-row').count(),3);
   assert.doesNotMatch(await page.locator('#anticipatedShips').innerText(),/QA FIXTURE 1/);
   await page.locator('[data-show="arrival"]').click();
   await page.locator('#anticipatedShips .timed summary').click();
   const plan=page.locator('#anticipatedShips .trip-plan');
   await plan.getByRole('button',{name:'5 min',exact:true}).click();
   assert.match(await plan.innerText(),/Aim to leave by .* CT/);
   await plan.getByRole('button',{name:'30 min',exact:true}).click();
   assert.match(await plan.innerText(),/miss the start/);
   await page.locator('[data-show="all"]').click();
   await save.click();
   assert.equal(await save.getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ciz:soo-locks:ships:v1'))[0].id),'QA FIXTURE 1');
   await page.locator('#watchPick').getByRole('button',{name:'Locate this ship'}).click();
   await page.locator('.leaflet-popup-content').getByText('AIS type: Freighter / cargo',{exact:true}).waitFor();
   assert.match(await page.locator('.leaflet-popup-content').innerText(),/Arrival planning window/);
   assert.match(await page.locator('.leaflet-popup-content').innerText(),/AIS 2 min old/);
   assert.equal(await page.locator('.leaflet-popup-content').getByRole('button',{name:'Open live camera monitor'}).count(),1);
   await page.locator('#duluthVesselMap').scrollIntoViewIfNeeded();
   await page.waitForTimeout(700);
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.leaflet-tile-loaded')).some(i=>i.complete&&i.naturalWidth>0),null,{timeout:20000});
   assert.match(await page.locator('.leaflet-control-attribution').innerText(),/OpenStreetMap/);
   if(width===390||width===1280)await screenshot(page,'duluth-'+width+'-selected');
   const close=page.locator('.leaflet-popup-close-button');
   // Assert the real click target is within the map, not clipped by its toolbar.
   try {
    await page.waitForFunction(()=>{
     const p=document.querySelector('.leaflet-popup-close-button'),m=document.getElementById('duluthVesselMap'),popup=document.querySelector('.duluth-vessel-popup');
     if(!p||!m||!popup)return false;
     const a=p.getBoundingClientRect(),b=m.getBoundingClientRect(),c=popup.getBoundingClientRect(),x=a.x+a.width/2,y=a.y+a.height/2;
     return c.left>=b.left-1&&c.right<=b.right+1&&c.top>=b.top-1&&c.bottom<=b.bottom+1&&x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom&&p.contains(document.elementFromPoint(x,y));
    },null,{timeout:10000});
   } catch (error) {
    await screenshot(page,'duluth-'+width+'-popup-failure');
    console.error('Popup geometry',await page.evaluate(()=>{
     const read=s=>{const e=document.querySelector(s);return e?{bounds:e.getBoundingClientRect().toJSON(),className:e.className,style:e.getAttribute('style')}:null;};
     const p=document.querySelector('.leaflet-popup-close-button'),r=p?.getBoundingClientRect();
     return {map:read('#duluthVesselMap'),popup:read('.duluth-vessel-popup'),close:read('.leaflet-popup-close-button'),hit:r?document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,300):null};
    }));
    throw error;
   }
   await close.click();
   await page.locator('.leaflet-popup').waitFor({state:'detached'});
   await page.locator('.leaflet-control-zoom-in').click();
   await page.locator('.leaflet-control-zoom-out').click();
   await page.locator('#resetCanal').click();
   await page.waitForTimeout(600);
   const unknown=page.locator('.ship-map-marker.type-unknown');
   await unknown.focus();
   await unknown.press('Enter');
   await page.locator('.leaflet-popup-content').getByText('AIS type: Type unknown',{exact:true}).waitFor();
   assert.match(await page.locator('.leaflet-popup-content').innerText(),/speed unavailable/);
   if(width===390||width===1280)await screenshot(page,'duluth-'+width+'-unknown');
   assert.deepEqual(errors,[]);
   if(width===390){
    mode='failed';await page.locator('#refreshVessels').click();
    await page.locator('#watchPick .stale-warning').waitFor();
    assert.match(await page.locator('#mapStatus').innerText(),/Last successful AIS picture retained.*passage estimates withheld/);
    assert.equal(await page.locator('#watchPick .arrival-time').count(),0);
    assert.equal(await page.locator('#anticipatedShips .timed').count(),0);
    await page.locator('.map-guide summary').click();
    assert.match(await page.locator('#monitorNext').innerText(),/Current passage estimate unavailable/);
    assert.equal(await page.locator('#focusNext').isDisabled(),true);
    assert.equal(await page.locator('.ship-map-marker.is-selected, .ship-map-marker.is-candidate').count(),0);
    assert.equal(await page.locator('.ship-map-marker').count(),4);
    assert.equal(await page.locator('.leaflet-popup-content').count(),0,'old vessel detail removed when evidence changes');
    const retained=page.locator('.ship-map-marker.type-cargo');
    await retained.focus(); await retained.press('Enter');
    await page.locator('.leaflet-popup-content').getByText(/Last-known position/).waitFor();
    assert.equal(await page.locator('.leaflet-popup-content').count(),1,'only one retained vessel detail');
    assert.doesNotMatch(await page.locator('.leaflet-popup-content').innerText(),/planning window/i);
    await screenshot(page,'duluth-390-retained-failure');
    mode='empty';await page.locator('#refreshVessels').click();
    await page.locator('#watchPick').getByText(/No approaching ship confirmed/).waitFor();
    assert.equal(await page.locator('.ship-map-marker').count(),0);
    assert.equal(await page.locator('.watch-spot-marker').count(),3);
    mode='reports';await page.locator('#refreshVessels').click();
    await page.locator('.ship-map-marker.is-selected').waitFor();
    assert.equal(await page.locator('#watchPick .arrival-time').count(),1);
    assert.equal(await save.getAttribute('aria-pressed'),'true');
    const tracker=await ctx.newPage();
    await tracker.goto(new URL(await page.locator('.watch-shortcuts a').last().getAttribute('href'),url).href,{waitUntil:'domcontentloaded'});
    await tracker.locator('#my-ships[open] #fleet-list').filter({hasText:'QA FIXTURE 1'}).waitFor({timeout:8000});
    await tracker.close();
    await save.click();
    assert.equal(await page.evaluate(()=>localStorage.getItem('ciz:soo-locks:ships:v1')),null);
    assert.equal(await page.locator('#focusNext').isDisabled(),false);
   }
   report.cases.push({width,result:'PASS',tiles:width===390?'live OSM':'fixture',markerCount:4});
   await ctx.close();
  }
  for(const width of [390,1280]){
   mode='reports';const ctx=await context(width),page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.locator('#watchPick .arrival-time').waitFor();
   assert.equal(await page.locator('#duluthWatchChanges').isHidden(),true);
   mode='shifted';await page.locator('#refreshVessels').click();
   await page.locator('#duluthWatchChanges').filter({hasText:'inbound passage estimate midpoint moved 25 min later'}).waitFor();
   await page.locator('#watchPick').screenshot({path:path.join(out,'duluth-changing-'+width+'.png')});
   mode='empty';await page.locator('#refreshVessels').click();
   await page.locator('#duluthWatchChanges').filter({hasText:'no longer listed among the current candidates'}).waitFor();
   mode='failed';await page.locator('#refreshVessels').click();
   await page.locator('#watchPick .stale-warning').waitFor();assert.equal(await page.locator('#duluthWatchChanges').isHidden(),true);
   mode='reports';await page.locator('#refreshVessels').click();
   await page.locator('#duluthWatchChanges').filter({hasText:'Fresh AIS check available again'}).waitFor();
   await overflow(page);assert.deepEqual(errors,[]);await ctx.close();
  }
  mode='reports';
  const noMap=await context(390,{noLeaflet:true}),p=await noMap.newPage();
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.getByText('Map could not load. Live vessel details remain available above.',{exact:true}).waitFor();
  assert.match(await p.locator('#watchPick').innerText(),/QA FIXTURE 1/);
  assert.equal(await p.locator('#cameraPlayer iframe').count(),0);
  await p.locator('#watchPick').getByRole('button',{name:'Open live camera'}).click();
  const player=p.locator('#cameraPlayer iframe');
  assert.match(await player.getAttribute('src'),/youtube-nocookie\.com\/embed\/HPS48TMmNag/);
  assert.ok(await p.locator('#cameraOnMap').isDisabled());
  await p.locator('.camera-tab[data-camera-id="lodge"]').click();
  assert.match(await player.getAttribute('src'),/H6cm5Hf-yFY/);
  mode='failed';await p.locator('#refreshVessels').click();
  await p.locator('#watchPick .stale-warning').waitFor();
  assert.equal(await p.locator('#saveDuluthShip').count(),0);
  await p.locator('.watch-shortcuts a[href="#cameraMonitor"]').click();
  assert.match(await player.getAttribute('src'),/HPS48TMmNag/);
  assert.ok(await p.locator('#published-arrivals a[href="https://harborlookout.com/"]').isVisible());
  mode='reports';
  await p.evaluate(()=>{
   const store=CizMemory.createSavedList({key:'ciz:soo-locks:ships:v1',maxItems:8,maxIdLength:64,normalizeId:SooWatchlist.normalizeShipName});
   for(let i=1;i<=8;i++)store.save('KEEP '+i,new Date().toISOString());
  });
  await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('#saveDuluthShip').click();
  assert.match(await p.locator('#watchPick .ship-feedback').innerText(),/eight spots are full/);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('ciz:soo-locks:ships:v1')).filter(x=>x.id.startsWith('KEEP ')).length),8);
  await noMap.close();
  mode='visit';
  const visit=await context(390),v=await visit.newPage();
  await v.clock.setFixedTime(visitNow);
  await v.goto(url,{waitUntil:'domcontentloaded'});
  const plan=v.locator('#watchPlan'),by=plan.locator('input[type=time]');
  await plan.locator('summary').click();
  await plan.getByRole('button',{name:'30 min',exact:true}).click();
  await by.fill('11:55');
  assert.match(await plan.innerText(),/arrive too late/);
  await plan.getByRole('button',{name:/Try QA FIXTURE 2/}).click();
  const other=v.locator('.timed[data-ship="366000002"]');
  assert.equal(await other.locator('input[type=time]').inputValue(),'11:55');
  assert.match(await other.innerText(),/whole estimated window/);
  await other.locator('input[type=time]').fill('11:45');
  assert.match(await other.innerText(),/Part of the window/);
  assert.equal(await by.inputValue(),'11:45');
  await other.locator('input[type=time]').fill('11:35');
  assert.match(await other.innerText(),/leave before the passage/);
  assert.doesNotMatch(await other.innerText(),/Aim to leave by/);
  await overflow(v);
  await other.getByRole('button',{name:'Open Canal Cam'}).click();
  assert.equal(await v.locator('#cameraPlayer iframe').count(),1);
  await visit.close();
  report.cases.push({case:'Visit deadline, alternative passage and camera recovery',result:'PASS'});
  mode='reports';
  const blocked=await context(390,{noLeaflet:true});
  await blocked.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('unavailable');}}));
  const temp=await blocked.newPage();
  await temp.goto(url,{waitUntil:'domcontentloaded'});
  await temp.locator('#saveDuluthShip').click();
  assert.match(await temp.locator('#watchPick .ship-feedback').innerText(),/only to this tab/);
  assert.equal(await temp.locator('#saveDuluthShip').getAttribute('aria-pressed'),'true');
  await blocked.close();
  const noJs=await context(390,{js:false}),q=await noJs.newPage();
  await q.goto(url,{waitUntil:'domcontentloaded'});
  assert.ok(await q.locator('noscript .harbor-noscript').isVisible());
  assert.equal(await q.locator('#published-arrivals a[href="https://harborlookout.com/"]').count(),1);
  await overflow(q);await screenshot(q,'duluth-390-no-js');await noJs.close();
  report.cases.push({case:'map unavailable and JS disabled',result:'PASS'});
 }finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  if(browser)await browser.close();server.close();
 }
 console.log('Duluth browser acceptance passed at all five widths; screenshots retained.');
}
main().catch(e=>{console.error(e);process.exitCode=1;server.close();});
