#!/usr/bin/env node
'use strict';
/* Browser verification: real checked-in HTML and JS; CARTO 503 intentionally
   tests live OpenStreetMap fallback. Screenshots retained as workflow artifacts. */
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const chromium=require('playwright').chromium;
const root=path.resolve(__dirname,'../public'),out=path.resolve(__dirname,'../artifacts/lspp');
fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg'};
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1');
    if(url.pathname==='/api/carto-basemap-config'){res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"test OSM fallback"}');return;}
    const route=url.pathname==='/lake-superior-provincial-park/'?'/lake-superior-provincial-park/index.html':url.pathname;
    const f=path.resolve(root,'.'+route);
    if(!f.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
    const st=await fs.promises.stat(f).catch(()=>null);
    if(!st?.isFile()){res.writeHead(404);res.end('Not found');return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(f).toLowerCase()]||'application/octet-stream'});
    res.end(await fs.promises.readFile(f));
  }catch{res.writeHead(500);res.end('Server error');}
});
function need(v,msg){if(!v)throw Error(msg);}
async function main(){
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port+'/lake-superior-provincial-park/';
 let browser;const report={date:new Date().toISOString(),cases:[],screens:[],failures:[]};
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const size of [{name:'phone',width:390,height:844},{name:'desktop',width:1366,height:900}]){
   const ctx=await browser.newContext({viewport:{width:size.width,height:size.height},deviceScaleFactor:1});
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});
   need(response.status()===200,size.name+' HTML status');
   need(await page.locator('#cards article.card').count()===10,size.name+' static card count');
   await page.waitForFunction(()=>window.L && document.querySelectorAll('.leaflet-marker-icon').length>=6,null,{timeout:25000});
   await page.waitForTimeout(7000);
   const overflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth,screen:window.innerWidth}));
   need(overflow.page<=overflow.screen+2,size.name+' horizontal overflow '+JSON.stringify(overflow));
   need(errors.length===0,size.name+' JavaScript errors '+errors.join('; '));
   const photos=await page.locator('.hero-gallery img').evaluateAll(nodes=>nodes.map(x=>({complete:x.complete,width:x.naturalWidth,src:x.currentSrc})));
   need(photos.length===2&&photos.every(x=>x.complete&&x.width>0),size.name+' real hero photos '+JSON.stringify(photos));
   await page.screenshot({path:path.join(out,size.name+'-top.png')});report.screens.push(size.name+'-top.png');
   // Show every guide card before testing its lazy image; default filters
   // intentionally hide closed hikes and longer walks.
   await page.locator('#season').selectOption('future');
   await page.locator('#budget').selectOption('480');
   await page.locator('#showClosed').check();
   const cardPhotos=page.locator('.card-photo img');
   need(await cardPhotos.count()===7,size.name+' seven licensed card photos');
   for(let pi=0;pi<await cardPhotos.count();pi++){
     const photo=cardPhotos.nth(pi);
     await photo.scrollIntoViewIfNeeded();
     await page.waitForFunction(index=>{
       const i=document.querySelectorAll('.card-photo img')[index];
       return i && i.complete;
     },pi,{timeout:15000});
     const state=await photo.evaluate(el=>({src:el.currentSrc,width:el.naturalWidth}));
     need(state.width>0,size.name+' card photo '+pi+' did not load '+state.src);
   }
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.locator('#access-map').scrollIntoViewIfNeeded();
   await page.waitForTimeout(5500);
   const tiles=await page.locator('.leaflet-tile-loaded').evaluateAll(nodes=>nodes.filter(x=>x.complete&&x.naturalWidth>0).length);
   need(tiles>=3,size.name+' needed three live fallback tiles, found '+tiles);
   const pins=await page.locator('.leaflet-marker-icon').count();
   need(pins>=6,size.name+' six official site pins, found '+pins);
   await page.locator('#access-map').screenshot({path:path.join(out,size.name+'-map.png')});report.screens.push(size.name+'-map.png');
   // Every government-located bubble needs a Google Maps place link.
   // Five confirmed destination positions may show driving directions for a future
   // operating season; the closed Agawa Rock pictograph site must remain view-only.
   // Check the actual snapshot first. Separately exercise both sides of the
   // 30-day deadline with a browser clock. Never edit the source dates.
   const reviewed=JSON.parse(fs.readFileSync(path.join(root,'assets/lake-superior-provincial-park-access.json'),'utf8')).researchedAt;
   const deadline=Date.parse(reviewed+'T12:00:00Z')+30*86400000;
   need(Number.isFinite(deadline),'missing access review date');
   async function checkMap(target,expired){
     need((await target.locator('#source-expiry-warning').isVisible())===expired,size.name+' access review warning');
     const bubbleLabels=[];
     for(let mi=0;mi<pins;mi++){
       await target.locator('.leaflet-marker-icon').nth(mi).dispatchEvent('click');
       const popup=target.locator('.leaflet-popup-content:visible').last();
       await popup.waitFor({state:'visible',timeout:5000});
       const place=popup.locator('a.lspp-google-place');
       need(await place.count()===1,size.name+' marker '+mi+' Google Maps location link');
       const placeUrl=new URL(await place.getAttribute('href'));
       need(placeUrl.hostname==='www.google.com' && placeUrl.pathname==='/maps/search/' && placeUrl.searchParams.get('api')==='1',
         size.name+' marker '+mi+' Google Maps location URL invalid');
       const name=await popup.locator('strong').first().innerText();
       const directions=popup.locator('a.lspp-google-directions');
       if(name.includes('Agawa Rock')){
         need(await directions.count()===0,size.name+' sacred pictograph marker must never give driving directions');
         need((await popup.innerText()).includes('closed'),size.name+' sacred pictograph marker must explain closure');
       }else if(expired){
         need(await directions.count()===0,size.name+' expired '+name+' offered directions');
         need((await popup.innerText()).includes('Driving directions are paused'),size.name+' expired pin explanation');
       }else{
         need(await directions.count()===1,size.name+' '+name+' missing driving directions');
         const driveUrl=new URL(await directions.getAttribute('href'));
         need(driveUrl.hostname==='www.google.com' && driveUrl.pathname==='/maps/dir/' && driveUrl.searchParams.get('api')==='1',
           size.name+' '+name+' Google directions URI invalid');
         need(/^47\.[0-9]+,-84\.[0-9]+$/.test(driveUrl.searchParams.get('destination')||''),
           size.name+' '+name+' directions destination missing coordinates');
         need(driveUrl.searchParams.get('travelmode')==='driving' && !driveUrl.searchParams.has('origin'),
           size.name+' '+name+' directions should use visitor-supplied current origin');
       }
       bubbleLabels.push(name);
     }
     need(bubbleLabels.length===6,size.name+' all six map bubbles tested');

     await target.locator('#season').selectOption('future');
     await target.locator('#budget').selectOption('480');
     await target.locator('#build').click();
     need(!(await target.locator('#planStops').innerText()).includes('Agawa Rock'),size.name+' Agawa not recommended');
     const route=target.locator('#verified-drive-route a[href*="maps/dir"]');
     if(expired){
       need(await route.count()===0,size.name+' expired access must block future route links');
     }else{
       need(await route.count()===1,size.name+' future map route link');
       need(!(await route.getAttribute('href')).includes('47.370316'),size.name+' no sacred site routing');
     }
     return bubbleLabels;
   }
   const expired=Date.now()>deadline;
   const bubbleLabels=await checkMap(page,expired);
   for(const offset of [0,1000]){
     const atBoundary=await ctx.newPage();
     await atBoundary.clock.setFixedTime(new Date(deadline+offset));
     await atBoundary.goto(url,{waitUntil:'domcontentloaded'});
     await atBoundary.waitForFunction(()=>document.querySelectorAll('.leaflet-marker-icon').length===6,null,{timeout:20000});
     await atBoundary.locator('#season').selectOption('future');
     await atBoundary.locator('#budget').selectOption('480');
     await atBoundary.locator('#showClosed').check();
     await checkMap(atBoundary,offset>0);
     await atBoundary.close();
   }
   // The Playwright clock is shared by pages in this context.
   await page.clock.setFixedTime(new Date());
   // Test a fresh default-season load independently of the future-season run.
   // This avoids Leaflet's transient cached popup nodes after sequential pin checks.
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#season')?.value==='current'
      && document.querySelectorAll('.leaflet-marker-icon').length>=6,null,{timeout:24000});
   await page.locator('.leaflet-marker-icon[title="Old Woman Bay day-use area"]').dispatchEvent('click');
   const currentPopup=page.locator('.leaflet-popup-content:visible').last();
   await currentPopup.locator('a.lspp-google-place').waitFor({state:'visible',timeout:5000});
   need(await currentPopup.locator('a.lspp-google-place').count()===1,
     size.name+' off-season bubble still allows viewing Google Maps location');
   need(await currentPopup.locator('a.lspp-google-directions').count()===0,
     size.name+' off-season bubble must not give driving directions');
   await page.locator('#build').click();
   need((await page.locator('#planIntro').innerText()).includes('No current-season itinerary'),size.name+' off-season access gate');
   need(await page.locator('#verified-drive-route a[href*="maps/dir"]').count()===0,size.name+' no current driving route');
   report.cases.push({viewport:size.name,photos:photos.length,tiles,pins,googleMapsPopups:bubbleLabels.length,accessExpired:expired,boundaryChecked:true,closedSiteViewOnly:true,overflow:false,routeGuard:true});
   await ctx.close();
  }
  const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  const page=await ctx.newPage();await page.goto(url,{waitUntil:'domcontentloaded'});
  need(await page.locator('#cards article.card').count()===10,'no-JS cards');
  need(await page.locator('#verified-location-list li').count()===6,'no-JS sources');
  need(await page.locator('a[href*="ontarioparks.ca/park/lakesuperior/alerts"]').count()>=1,'no-JS official alerts');
  await ctx.close();report.cases.push({viewport:'no-js',cards:10,locations:6});
  // Verify the new-season state transitions independently using a synthetic,
  // clearly test-only official-source snapshot (no live status is asserted here).
  const future=await browser.newContext({viewport:{width:390,height:844}});
  const futurePage=await future.newPage();
  const sample={
    schemaVersion:1,status:'no-current-closure-posted',checkedAt:new Date().toISOString().slice(0,10),
    currentDayUseActive:true,dayUse:{year:2027,start:'2027-05-01',end:'2027-10-25'},
    source:{alerts:'https://www.ontarioparks.ca/park/lakesuperior/alerts',operatingDates:'https://www.ontarioparks.ca/park/lakesuperior'}
  };
  await futurePage.route('**/assets/lspp-agawa-status.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(sample)}));
  await futurePage.goto(url,{waitUntil:'domcontentloaded'});
  await futurePage.waitForFunction(()=>window.LSPP_AGAWA_STATE==='no-current-closure-posted',null,{timeout:20000});
  need(await futurePage.locator('#stop-agawa').getAttribute('data-status')==='unknown','new-season no-current-closure must become planning-eligible but NOT confirmed open');
  need((await futurePage.locator('#agawa-auto-status').innerText()).includes('opening not independently confirmed'),'must explain unconfirmed opening');
  need(await futurePage.locator('#season option[value="current"]').innerText()!=='After the 2026 operating season','season selector must roll forward');
  await futurePage.waitForFunction(()=>document.querySelectorAll('.leaflet-marker-icon').length>=6,null,{timeout:20000});
  await futurePage.locator('.leaflet-marker-icon[title*="Agawa Rock"]').dispatchEvent('click');
  const sacredPopup=futurePage.locator('.leaflet-popup-content:visible').last();
  need(await sacredPopup.locator('a.lspp-google-directions').count()===0,'sacred site still has no unverified parking directions after status rollover');
  await future.close();
  report.cases.push({viewport:'future-season-simulation',agawa:'no-current-closure-posted',planningEligible:true,directionsToSacredSite:false});

  console.log('LSPP browser QA PASSED',JSON.stringify(report.cases));
 }catch(e){report.failures.push(e.stack||String(e));console.error('LSPP browser QA FAILED',e.stack||e);process.exitCode=1;}
 finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');await browser?.close();await new Promise(ok=>server.close(ok));}
}
main();
