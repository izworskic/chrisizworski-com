'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const {createPageHandler}=require('../lib/freighter-page');
const {placeSearch}=require('../public/assets/visitor-map-links');
const publicParkLinks=[
 [
  "Bridge View Park",
  "St. Ignace",
  "https://stignace.com/attractions/bridge-view-park/",
  "Park information ↗"
 ],
 [
  "Straits State Park",
  "St. Ignace",
  "https://www.michigan.gov/recsearch/parks/straits",
  "DNR park information ↗"
 ],
 [
  "Alexander Henry Park",
  "Mackinaw City",
  "https://www.mackinawcity.org/services/parks-recreation",
  "Village park information ↗"
 ],
 [
  "Wawatam Park",
  "Mackinaw City",
  "https://www.michiganwatertrails.org/location.asp?aid=1781&ait=av",
  "Public access information ↗"
 ]
];
async function checkPublicParkLinks(region){
 assert.equal(await region.getByRole('link',{name:/^View in Google Maps:/}).count(),publicParkLinks.length);
 assert.equal(await region.locator('a[href*="/maps/dir/"]').count(),0);
 for(const [name,city,official,label] of publicParkLinks){
  const maps=region.getByRole('link',{name:'View in Google Maps: '+name,exact:true});
  assert.ok(await maps.isVisible());
  assert.equal(await maps.getAttribute('href'),placeSearch({role:'public-place',query:name+', '+city+', MI'}));
  const information=region.getByRole('link',{name:label,exact:true});
  assert.ok(await information.isVisible());
  assert.equal(await information.getAttribute('href'),official);
 }
}
const root=path.resolve('public');
const sample=require('../tests/fixtures/mackinac-noaa-passages.json').cases[1];
// Shift the same observed geometry by eight hours to exercise daylight without
// pretending the historical pre-dawn passage happened during the day.
const evidence=(fix,shift=8)=>({...fix,seen:new Date(Date.parse(fix.seen)+shift*3600000).toISOString(),source:'aishub',lengthMeters:207});
const prior=evidence(sample.prior), current=evidence(sample.current);
const nightPrior=evidence(sample.prior,0), nightCurrent=evidence(sample.current,0);
let seedFix=prior;
const firstTime=Date.parse(current.seen);
const route='/great-lakes-freighter-tracking/';
const feed=(fix)=>({ok:true,checkedAt:fix.seen,attribution:[{credit:'Replay fixture, not a live notice'}],vessels:[fix]});
let allowedSources=[];
const handler=createPageHandler(()=>fs.readFileSync(path.join(root,route,'index.html'),'utf8'),async()=>feed(seedFix),()=>allowedSources);
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://local');
 if(url.pathname===route){
  res.status=n=>{res.statusCode=n;return res;};res.send=body=>res.end(body);return handler(req,res);
 }
 const file=path.resolve(root,'.'+url.pathname);
 if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
 try{res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}
 catch{res.writeHead(404).end();}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const screenshotDir=process.env.SCREENSHOT_DIR;
 if(screenshotDir)fs.mkdirSync(screenshotDir,{recursive:true});
 try {
  for(const width of [390,1440]){
   allowedSources=['aishub'];let next=prior,failed=false,calls=0;
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   await context.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==base)return r.abort();
    if(u.pathname==='/api/freighter-ais'){
     calls++;return r.fulfill({status:failed?502:200,json:failed?{ok:false}:feed(next)});
    }
    if(u.pathname.startsWith('/api/'))return r.fulfill({status:503,json:{}});
    return r.continue();
   });
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(firstTime+60000)});
   await page.goto(base+route+'#mackinac');
   const heading=page.getByRole('heading',{name:'Next ship under the Mackinac Bridge'});
   const answer=page.locator('#mast-watch-answer');
   await heading.waitFor();
   await page.getByText('No supported bridge passage window yet',{exact:true}).waitFor();
   assert.equal(calls,1);
   next=current;
   await page.getByRole('button',{name:'Refresh vessels'}).click();
   await page.getByText(current.name,{exact:true}).filter({visible:true}).first().waitFor();
   await page.waitForFunction(name=>document.getElementById('mast-watch-answer').textContent===name,current.name);
   assert.match(await page.locator('#mast-watch-detail').innerText(),/Eastbound.*Estimated.*Position reported/);
   assert.equal(calls,2);
   assert.match(await page.locator('#mast-watch-plan').innerText(),/Bridge View Park overlook by .*five-minute/);
   await page.getByRole('button',{name:'Show ship on map'}).click();
   assert.equal(await page.locator('.tracker-ship-marker.type-cargo.size-large svg .ship-hull').count(),1);
   assert.equal(await page.locator('.mackinac-harbor-symbol .ship-glyph svg').count(),1);
   assert.equal(await page.locator('.mackinac-harbor-symbol .ship-window').first().evaluate(e=>getComputedStyle(e).fill),'rgb(36, 72, 84)');
   assert.equal(await page.locator('.mackinac-harbor-symbol.is-selected .ship-hull').evaluate(e=>getComputedStyle(e).fill),'rgb(185, 87, 42)');
   assert.equal(await page.locator('#ship-inspector-title').innerText(),current.name);
   assert.equal(await page.locator('div.leaflet-popup-content strong').innerText(),current.name);
   await page.getByRole('button',{name:'Show all viewing parks'}).click();
   assert.equal(await page.locator('#mast-park-map').count(),0);
   assert.equal(await page.locator('.mast-watch-place-pin').count(),4);
   const parkBoxes=await page.locator('#freighterMap').evaluate(map=>{
    const clip=map.getBoundingClientRect(),labels=[...map.querySelectorAll('.mast-pin-label')];
    return labels.map((el,i)=>{const a=el.getBoundingClientRect();return {name:el.textContent,clipped:a.left<clip.left||a.right>clip.right||a.top<clip.top||a.bottom>clip.bottom,overlap:labels.some((other,k)=>{if(i===k)return false;const b=other.getBoundingClientRect();return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;})};});
   });
   assert.equal(parkBoxes.length,4);
   assert.ok(parkBoxes.every(p=>!p.clipped&&!p.overlap),JSON.stringify(parkBoxes));
   for(const [place,name] of [['bridge-view','Bridge View Park'],['straits-state','Straits State Park'],['alexander-henry','Alexander Henry Park'],['wawatam','Wawatam Park']]){
    await page.locator('[data-mast-place="'+place+'"]').click();
    assert.equal(await page.locator('[data-mast-place="'+place+'"]').getAttribute('aria-pressed'),'true');
    await page.locator('#freighterMap .leaflet-popup-content strong').filter({hasText:name}).waitFor();
    await page.waitForFunction(()=>document.querySelectorAll('#freighterMap .leaflet-popup').length===1);
    assert.equal(await page.locator('#freighterMap .leaflet-popup-content strong').innerText(),name);
   }
   await page.getByRole('button',{name:'Show all viewing parks'}).click();
   assert.equal(await page.locator('[data-mast-place][aria-pressed=true]').count(),0);
   await page.locator('#freighterMap .leaflet-popup').waitFor({state:'detached',timeout:3000});
   assert.equal(await page.locator('#mast-video iframe').count(),0);
   const videoRequest=page.waitForRequest(r=>r.url().startsWith('https://www.youtube-nocookie.com/embed/oDDBvHSIBcA'));
   await page.getByRole('button',{name:'Watch live video'}).click();
   await videoRequest;
   assert.equal(await page.locator('#mast-video iframe').count(),1);
   assert.match(await page.getByRole('link',{name:/Open the Riviera video/}).getAttribute('href'),/watch\?v=oDDBvHSIBcA$/);
   await page.getByRole('button',{name:'Close live video'}).click();
   assert.equal(await page.locator('#mast-video iframe').count(),0);
   assert.equal(await page.getByRole('link',{name:'Data: AISHub contributors'}).getAttribute('href'),'https://www.aishub.net/');
   assert.equal(await page.getByRole('link',{name:'Official camera #3 ↗'}).getAttribute('href'),'https://www.mackinacbridge.org/fares-traffic/bridge-cam/');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(await page.evaluate(()=>document.getElementById('mackinac-ship-window').getBoundingClientRect().bottom<=document.getElementById('freighterMap').getBoundingClientRect().top));
   if(screenshotDir)await page.locator('#mackinac-ship-window').screenshot({path:path.join(screenshotDir,'mackinac-window-'+width+'.png')});
   await page.getByRole('tab',{name:'All Great Lakes'}).click();
   assert.equal(await heading.count(),0);
   assert.equal(await page.locator('#mast-shore-actions').isVisible(),false);
   assert.equal(await page.locator('.mast-watch-place-pin').count(),0);
   await page.getByRole('tab',{name:'Mackinac'}).click();
   assert.equal(await answer.innerText(),current.name);
   await page.clock.fastForward(300000);
   await page.getByText('No supported bridge passage window yet',{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Show ship on map'}).count(),0);
   assert.equal(await page.locator('#mast-watch-plan').isVisible(),false);
   failed=true;
   await page.getByRole('button',{name:'Refresh vessels'}).click();
   await page.getByText('Ship passage estimate unavailable',{exact:true}).waitFor();
   assert.deepEqual(errors,[]);
   await context.close();
  }
  // The viewport, not the corridor radius, controls visibility of real-time reports.
  // These explicitly synthetic fixtures exercise the UI, not current traffic.
  allowedSources=[];seedFix=prior;
  const broad=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce'});
  const near={...current,mmsi:'234567890',name:'TEST LOCAL VESSEL',lat:45.817,lon:-84.74};
  const far={...current,mmsi:'123456789',name:'TEST DISTANT VESSEL',lat:45.85,lon:-86.05};
  await broad.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base)return r.abort();if(u.pathname==='/api/freighter-ais')return r.fulfill({json:{...feed(current),vessels:[near,far]}});if(u.pathname.startsWith('/api/'))return r.fulfill({status:503,json:{}});return r.continue();});
  const broadPage=await broad.newPage();await broadPage.clock.install({time:new Date(firstTime+60000)});
  await broadPage.goto(base+route+'#mackinac');
  await broadPage.locator('.tracker-ship-marker[title="TEST LOCAL VESSEL"]').waitFor();
  await broadPage.clock.runFor(1000);
  await broadPage.locator('.tracker-ship-marker[title="TEST LOCAL VESSEL"]').click();await broadPage.clock.runFor(600);
  await broadPage.locator('#freighterMap .leaflet-popup-close-button').click();
  await broadPage.clock.runFor(350);
  await broadPage.locator('#freighterMap .leaflet-popup').waitFor({state:'detached'});
  assert.equal(await broadPage.locator('.tracker-ship-marker[title="TEST DISTANT VESSEL"]').count(),0);
  for(let i=0;i<5;i++){await broadPage.locator('#freighterMap .leaflet-control-zoom-out').click();await broadPage.clock.runFor(500);}
  await broadPage.locator('.tracker-ship-marker[title="TEST DISTANT VESSEL"]').waitFor();
  assert.equal(await broadPage.locator('.mast-watch-place-pin').count(),0,'Wide-scale shore labels must not cover ship markers');
  await broadPage.locator('.tracker-ship-marker[title="TEST DISTANT VESSEL"]').click();
  assert.equal(await broadPage.locator('#ship-inspector-title').innerText(),'TEST DISTANT VESSEL');
  assert.match(await broadPage.locator('#freighterMap .leaflet-popup-content').innerText(),/TEST DISTANT VESSEL/);
  await broadPage.locator('#freighterMap .leaflet-popup-close-button').click();
  await broadPage.clock.runFor(350);
  await broadPage.locator('#freighterMap .leaflet-popup').waitFor({state:'detached'});
  const vesselList=broadPage.locator('#freighterVessels');
  assert.equal(await vesselList.getByRole('button',{name:far.name,exact:true}).count(),1);
  const localListButton=vesselList.getByRole('button',{name:near.name,exact:true});
  await localListButton.focus();
  await broadPage.keyboard.press('Enter');
  await broadPage.clock.runFor(600);
  assert.equal(await vesselList.getByRole('button',{name:far.name,exact:true}).count(),0,'Selecting a list ship zooms in and removes out-of-viewport reports');
  assert.equal(await broadPage.locator('#ship-inspector-title').innerText(),near.name);
  assert.match(await broadPage.locator('#freighterMap .leaflet-popup-content').innerText(),/TEST LOCAL VESSEL/);
  const focusTitle=await broadPage.evaluate(()=>document.activeElement.title);
  assert.equal(focusTitle,near.name,'Keyboard focus follows the selected ship marker if zoom rebuilds the list');
  await broad.close();
  // The genuine observed passage timestamps put the window before dawn.
  allowedSources=['aishub'];seedFix=nightPrior;
  let nightFix=nightPrior;
  const night=await browser.newContext({viewport:{width:390,height:900}});
  await night.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==base)return r.abort();
   if(u.pathname==='/api/freighter-ais')return r.fulfill({json:feed(nightFix)});
   if(u.pathname.startsWith('/api/'))return r.fulfill({status:503,json:{}});
   return r.continue();
  });
  const nightPage=await night.newPage();
  await nightPage.clock.install({time:new Date(Date.parse(nightCurrent.seen)+60000)});
  await nightPage.goto(base+route+'#mackinac');
  await nightPage.getByText('No supported bridge passage window yet',{exact:true}).waitFor();
  nightFix=nightCurrent;
  await nightPage.getByRole('button',{name:'Refresh vessels'}).click();
  await nightPage.waitForFunction(name=>document.getElementById('mast-watch-answer').textContent===name,nightCurrent.name);
  assert.match(await nightPage.locator('#mast-watch-detail').innerText(),/Estimated/);
  assert.match(await nightPage.locator('#mast-watch-plan').innerText(),/Try the camera.*not park hours/);
  assert.ok(!(await nightPage.locator('#mast-watch-plan').innerText()).includes('overlook by'));
  await night.close();
  seedFix=prior;
  allowedSources=[];
  const context=await browser.newContext();
  await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const page=await context.newPage();
  await page.goto(base+route+'#mackinac');
  await page.getByText('Live passage windows are not available yet',{exact:true}).waitFor();
  assert.equal(await page.locator('#mast-watch-tag').innerText(),'Passage timing unavailable');
  assert.equal(await page.locator('#mast-vessel-map').isVisible(),false);
  assert.ok(await page.getByRole('button',{name:'Show all viewing parks'}).isVisible());
  assert.equal(await page.locator('[data-mast-place]').count(),4);
  await checkPublicParkLinks(page.locator('#mast-shore-actions'));
  assert.equal(await page.locator('#mast-park-map').count(),0);
  assert.ok(await page.getByRole('link',{name:'Official camera #3 ↗'}).isVisible());
  assert.equal(await page.locator('#mast-video iframe').count(),0);
  if(screenshotDir){
   await page.locator('#mackinac-ship-window').screenshot({path:path.join(screenshotDir,'mackinac-default-off.png')});
   await page.locator('#freighterMap').screenshot({path:path.join(screenshotDir,'mackinac-default-off-map.png')});
  }
  await context.close();

  // Real public base imagery, with historical fixture positions and derivative rights OFF.
  if(screenshotDir)for(const width of [390,1280]){
    const real=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
    await real.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.hostname==='tile.openstreetmap.org')return r.continue({headers:{...r.request().headers(),referer:'https://chrisizworski.com/great-lakes-freighter-tracking/'}});
      if(u.origin!==base)return r.abort();
      return r.continue();
    });
    const rp=await real.newPage();
    await rp.goto(base+route+'#mackinac');
    await rp.getByText('Live passage windows are not available yet',{exact:true}).waitFor();
    await rp.locator('.mast-pin-label').first().waitFor();
    await rp.waitForFunction(()=>{const all=[...document.querySelectorAll('#freighterMap .leaflet-tile-current')];const tiles=all.length?all:[...document.querySelectorAll('#freighterMap .leaflet-tile-loaded')];return tiles.length>0&&tiles.every(i=>i.complete&&i.naturalWidth>32);},null,{timeout:20000});
    await rp.locator('#freighterMap').screenshot({path:path.join(screenshotDir,'mackinac-real-map-'+width+'.png')});
    await rp.locator('#mast-shore-actions').screenshot({path:path.join(screenshotDir,'mackinac-parks-'+width+'.png')});
    await real.close();
  }

  allowedSources=['other-provider'];
  const unauthorized=await browser.newContext();
  await unauthorized.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==base)return r.abort();
   if(u.pathname==='/api/freighter-ais')return r.fulfill({json:feed(current)});
   if(u.pathname.startsWith('/api/'))return r.fulfill({status:503,json:{}});
   return r.continue();
  });
  const unauthorizedPage=await unauthorized.newPage();
  await unauthorizedPage.clock.install({time:new Date(firstTime+60000)});
  await unauthorizedPage.goto(base+route+'#mackinac');
  // Both positions are valid, but neither contributor can be used for this derivative.
  await unauthorizedPage.getByText('No supported bridge passage window yet',{exact:true}).waitFor();
  await unauthorizedPage.waitForFunction(()=>document.getElementById('freighterCredits').textContent.includes('Replay fixture'));
  assert.equal(await unauthorizedPage.locator('#mast-watch-answer').innerText(),'No supported bridge passage window yet');
  assert.equal(await unauthorizedPage.getByRole('link',{name:'Data: AISHub contributors'}).count(),0);
  await unauthorized.close();

  // The park links also work without Leaflet and without JavaScript.
  allowedSources=[];
  const noLeaflet=await browser.newContext({viewport:{width:390,height:900}});
  await noLeaflet.route('**/*',r=>{
   const u=new URL(r.request().url());
   return u.origin===base && u.pathname!=='/vendor/leaflet/leaflet.js'?r.continue():r.abort();
  });
  const unmapped=await noLeaflet.newPage();
  await unmapped.goto(base+route+'#mackinac');
  await unmapped.getByText('Live passage windows are not available yet',{exact:true}).waitFor();
  assert.equal(await unmapped.locator('[data-mast-place]:disabled').count(),4);
  await checkPublicParkLinks(unmapped.locator('#mast-shore-actions'));
  assert.equal(await unmapped.locator('.mast-watch-place-pin').count(),0);
  await noLeaflet.close();

  const noJs=await browser.newContext({javaScriptEnabled:false});
  await noJs.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const staticPage=await noJs.newPage();
  await staticPage.goto(base+route+'#mackinac');
  assert.equal(await staticPage.getByRole('heading',{name:'Next ship under the Mackinac Bridge'}).count(),0);
  assert.ok(await staticPage.getByRole('link',{name:'the official bridge cameras'}).isVisible());
  assert.equal(await staticPage.locator('#mast-shore-fallback button').count(),0);
  await checkPublicParkLinks(staticPage.locator('#mast-shore-fallback'));
  await noJs.close();
  console.log('Mackinac route: 390/1440, trusted capability, two fixes, no additional request, expiry, outage, tab changes and no-JS fallback passed.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
