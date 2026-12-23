'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve('public');
const server=http.createServer((req,res)=>{let u=decodeURIComponent(req.url.split('?')[0]),f=path.resolve(root,'.'+u);if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return}try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch{}fs.readFile(f,(e,b)=>{if(e){res.writeHead(404).end();return}res.setHeader('content-type',({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'})[path.extname(f)]||'application/octet-stream');res.end(b)})});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});try{
 for(const width of [360,390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});const page=await context.newPage();let fail=false;
  await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.pathname==='/vendor/leaflet/leaflet.js')return route.abort();if(u.pathname==='/api/freighter-ais'){if(fail)return route.fulfill({status:503,contentType:'application/json',body:'{}'});let now=new Date().toISOString();return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,checkedAt:now,attribution:[{credit:'Test feed'}],vessels:[{mmsi:'366904950',name:'LEE A. TREGURTHA',lat:46.5036,lon:-84.36,seen:now,speedKnots:12,course:90,shipType:70,source:'test',destination:'DULUTH',lengthMeters:250},{mmsi:'367000002',name:'OTHER VESSEL',lat:43.657,lon:-83.874,seen:now,speedKnots:null,course:null,shipType:70,source:'test',destination:null,lengthMeters:null}]})})}if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
  await page.goto(base+'/great-lakes-freighter-tracking/',{waitUntil:'domcontentloaded'});await page.locator('#activity-grid button').first().waitFor();assert.equal(await page.locator('#activity-grid button').count(),6);assert.match(await page.locator('[data-activity-key=soo]').innerText(),/1 recent report/);
  await page.locator('[data-activity-key=soo]').click();assert.equal(await page.locator('[data-activity-key=soo]').getAttribute('aria-pressed'),'true');await page.locator('#freighterVessels button').first().click();assert.equal(await page.locator('#ship-inspector-title').innerText(),'LEE A. TREGURTHA');assert.match(await page.locator('#ship-inspector-facts').innerText(),/DULUTH/);await page.locator('#ship-story').waitFor({state:'visible'});assert.match(await page.locator('#ship-story').innerText(),/wartime tanker/);await page.locator('#ship-story img').evaluate(img=>img.decode());assert.equal(await page.locator('#ship-story img').evaluate(img=>img.complete && img.naturalWidth>0),true);assert.match(await page.locator('#ship-story').innerText(),/Historical photograph, not live/);fs.mkdirSync('artifacts/freighter-action',{recursive:true});await page.locator('#ship-inspector').screenshot({path:'artifacts/freighter-action/story-'+width+'.png'});
  await page.locator('#ship-inspector-close').click();assert.equal(await page.locator('#ship-inspector').isHidden(),true);await page.locator('[data-activity-key=saginaw]').click();await page.locator('#freighterVessels button').first().click();assert.equal(await page.locator('#ship-inspector-title').innerText(),'OTHER VESSEL');assert.match(await page.locator('#ship-inspector-facts').innerText(),/Not reported/);assert.equal(await page.locator('#ship-story').isHidden(),true);
  fail=true;await page.locator('#mapRefresh').click();await page.getByText(/Refresh failed; showing retained reports/).waitFor();assert.equal(await page.locator('#ship-inspector-title').innerText(),'OTHER VESSEL');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'overflow '+width);assert.ok(await page.locator('.map-stage').evaluate(el=>el.getBoundingClientRect().height)<=120,'compact map fallback '+width);fs.mkdirSync('artifacts/freighter-action',{recursive:true});await page.locator('.tracker-shell').screenshot({path:'artifacts/freighter-action/desk-'+width+'.png'});await context.close();
 }
 // Exercise the actual Leaflet marker path as well as the map-unavailable fallback above.
 {const context=await browser.newContext({viewport:{width:390,height:900}}),page=await context.newPage();
 await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.pathname==='/api/freighter-ais'){let now=new Date().toISOString();return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,checkedAt:now,attribution:[{credit:'Test'}],vessels:[{mmsi:'366904950',name:'LEE A. TREGURTHA',lat:46.5036,lon:-84.36,seen:now,speedKnots:12,course:90,shipType:70,source:'test',destination:'DULUTH',lengthMeters:250},{mmsi:'367000002',name:'TANKER',lat:46.51,lon:-84.35,seen:now,speedKnots:0,course:null,shipType:80,source:'test',destination:null,lengthMeters:90},{mmsi:'367000003',name:'UNKNOWN',lat:46.52,lon:-84.34,seen:now,speedKnots:null,course:null,shipType:null,source:'test',destination:null,lengthMeters:null}]})})}if(u.hostname==='127.0.0.1')return route.continue();return route.abort()});
 await page.goto(base+'/great-lakes-freighter-tracking/',{waitUntil:'domcontentloaded'});await page.locator('.tracker-ship-marker').first().waitFor();assert.equal(await page.locator('.tracker-ship-marker').count(),3);assert.equal(await page.locator('.type-cargo.size-large.is-moving').count(),1);assert.equal(await page.locator('.type-tanker.size-medium.is-stopped').count(),1);assert.equal(await page.locator('.type-other.size-unknown.is-unknown').count(),1);
 assert.ok(await page.locator('.basin-scale .leaflet-overlay-pane path').count()>0,'lake outlines render with remote tiles blocked');
 const mapBounds=await page.locator('.map-stage').boundingBox();
 assert.ok(mapBounds && mapBounds.y<520,'first screen exposes search and most of the map');
 console.log('390px tracker map top',mapBounds.y);
 const search=page.locator('#freighterNameSearch');
 assert.ok((await search.boundingBox()).y<260);
 // Exercise the server summary too, without replacing the static-page checks.
 const seen=new Date().toISOString();
 const opening=require('../lib/freighter-page').renderReports(fs.readFileSync(path.join(root,'great-lakes-freighter-tracking/index.html'),'utf8'),
   {ok:true,vessels:[{mmsi:'366904950',name:'LEE A. TREGURTHA',lat:46.5,lon:-84.36,source:'fixture',speedKnots:12,seen}],attribution:[]});
 const summary=await context.newPage();
 await summary.route(base+'/great-lakes-freighter-tracking/',route=>route.fulfill({contentType:'text/html',body:opening}));
 await summary.goto(base+'/great-lakes-freighter-tracking/',{waitUntil:'domcontentloaded'});
 await summary.locator('.tracker-ship-marker').first().waitFor();
 assert.ok(await summary.locator('#freighterOpening').isVisible());
 const top=(await summary.locator('.map-stage').boundingBox()).y;
 console.log('390px tracker map top with position',top);
 assert.ok(top<520 && (await summary.locator('#freighterNameSearch').boundingBox()).y<260,'first screen with AIS summary');
 await summary.close();
 await page.evaluate(()=>{window.trackerEvents=[];window.gtag=(...args)=>window.trackerEvents.push(args);});
 await page.locator('#finder-type').selectOption('cargo');
 assert.equal(await page.locator('#freighterVessels button').count(),1);
 await search.fill('tanker');
 assert.equal(await page.locator('#freighterVessels button').count(),0);
 await page.locator('#freighterSearchAll').click();
 assert.equal(await page.locator('#freighterVessels button').count(),1);
 await search.fill('366904950');
 await search.press('Enter');
 assert.equal(await page.locator('#finder-local').getAttribute('href'),'/soo-locks/');
 assert.match(await page.locator('#finder-location').innerText(),/within 1 mi of Soo Locks/);
 assert.equal(await page.locator('.leaflet-tile-container').first().evaluate(el=>getComputedStyle(el).position),'absolute','Leaflet CSS must actually apply, not just load a JS map');
 await page.locator('#watch-selected').click();
 assert.equal(await page.locator('#watch-selected').getAttribute('aria-pressed'),'true');
 await page.locator('#finder-local').evaluate(a=>{a.addEventListener('click',e=>e.preventDefault());a.click();});
 await page.locator('#finder-expand').click();
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('#finder-expand').getAttribute('aria-pressed'),'false');
 await page.locator('#finder-frame').click();
 await page.locator('#freighterVessels button').click();
 const events=await page.evaluate(()=>window.trackerEvents.filter(e=>String(e[1]).startsWith('tracker_')));
 for(const e of ['tracker_search','tracker_search_found','tracker_ship_open','tracker_save','tracker_type_filter','tracker_map_expand','tracker_local_watch']){
   assert.equal(events.filter(row=>row[1]===e).length,1,e);
 }
 assert.doesNotMatch(JSON.stringify(events),/TREGURTHA|366904950|tanker/i);
 await page.locator('#ship-inspector-close').click();
 await page.locator('#freighterClearSearch').click();
 await page.evaluate(()=>window.scrollTo(0,0));
 assert.equal(await page.getByRole('button',{name:'Zoom in'}).isVisible(),true);
 assert.equal(await page.getByRole('button',{name:'Refresh vessels'}).isVisible(),true);
 await page.screenshot({path:'artifacts/freighter-action/map-entry-390.png'});
 await page.locator('[data-activity-key=soo]').click();await page.locator('.type-cargo').focus();await page.keyboard.press('Enter');await page.locator('#ship-inspector').waitFor({state:'visible'});assert.equal(await page.locator('#ship-inspector-title').innerText(),'LEE A. TREGURTHA');await page.locator('#ship-story').waitFor({state:'visible'});await page.locator('.map-stage').screenshot({path:'artifacts/freighter-action/ships-map-390.png'});await context.close();}
 // A returning visitor uses the list even when a different corridor is selected.
 for (const width of [390,1280]) {
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
  const page=await context.newPage(), errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  let time=Date.parse('2026-12-15T15:00:00Z');
  const vessel=(name,mmsi,lat,lon)=>({name,mmsi,lat,lon,seen:new Date(time).toISOString(),shipType:70,
    speedKnots:10,course:90,lengthMeters:250,source:'fixture',destination:'DULUTH'});
  await page.clock.setFixedTime(new Date(time));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/api/freighter-ais'||url.pathname==='/api/soo-ais'){
      const vessels=[vessel('LEE A. TREGURTHA','366904950',46.5036,-84.36)];
      if(url.pathname==='/api/freighter-ais')vessels.push(vessel('OTHER VESSEL','367000002',43.657,-83.874));
      const data={ok:true,checkedAt:new Date(time).toISOString(),vessels,attribution:[{credit:'Test feed'}]};
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
    }
    if(url.hostname==='127.0.0.1')return route.continue();
    return route.abort();
  });
  await page.goto(base+'/great-lakes-freighter-tracking/#my-ships',{waitUntil:'domcontentloaded'});
  for (const name of ['OTHER VESSEL','Lee A Tregurtha']) {
    await page.locator('#fleet-name').fill(name);
    await page.locator('#fleet-form button').click();
  }
  await page.reload({waitUntil:'domcontentloaded'});
  const report=page.getByRole('button',{name:/Show report for LEE A. TREGURTHA/});
  await report.waitFor();
  await page.locator('[data-activity-key=saginaw]').click();
  await report.click();
  await page.locator('.leaflet-popup-content').filter({hasText:'LEE A. TREGURTHA'}).waitFor();
  assert.equal(await page.locator('#ship-inspector-title').innerText(),'LEE A. TREGURTHA');
  await page.locator('#my-ships').scrollIntoViewIfNeeded();
  await report.focus();
  // Expire the focused report between render and activation. The next control
  // in list order would remove a different ship.
  time+=31*60000;
  await page.clock.setFixedTime(new Date(time));
  await page.keyboard.press('Enter');
  await page.locator('#fleet-feedback').filter({hasText:'That report has expired.'}).waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'fleet-name');
  assert.equal(await page.locator('#fleet-list li').count(),2);
  // Expiry removes every proximity link. Named winter lookups survive without AIS.
  assert.equal(await page.locator('#fleet-list a:not([href^="/great-lakes-freighter-winter-layup/#ship="])').count(),0);
  assert.equal(await page.locator('#fleet-list a[href^="/great-lakes-freighter-winter-layup/#ship="]').count(),2);
  await page.locator('#mapRefresh').click();
  await report.waitFor();
  assert.equal(await page.locator('#fleet-feedback').innerText(),'');
  const link=page.locator('#fleet-list a[href="/soo-locks/#soo-watchlist"]');
  assert.equal(await link.count(),1);
  await link.focus();
  await page.locator('#my-ships').screenshot({path:'artifacts/freighter-action/return-watch-'+width+'.png'});
  await page.keyboard.press('Enter');
  await page.waitForURL('**/soo-locks/#soo-watchlist');
  await report.waitFor();
  assert.ok(await page.locator('#my-ships').evaluate(el=>el.open));
  assert.equal(await page.locator('#fleet-list li').count(),2);
  assert.match(await page.locator('#fleet-list').innerText(),/No recent name match/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.locator('#my-ships').screenshot({path:'artifacts/freighter-action/soo-watch-'+width+'.png'});
  assert.deepEqual(errors,[]);
  await context.close();
 }
 // Thunder Bay's independent grain-season planner and destination report watch.
 for(const width of [390,1280]){const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[];let fail=false;page.on('pageerror',e=>errors.push(e.message));await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.pathname==='/api/freighter-ais'){const now=new Date().toISOString(),ship=(i,name,lat,lon)=>({mmsi:'99900000'+i,name,lat,lon,seen:now,speedKnots:8,course:280,shipType:70,source:'aisstream',destination:'CATHU'});return route.fulfill({status:fail?503:200,contentType:'application/json',body:JSON.stringify(fail?{}:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:now,attribution:[{source:'aisstream',credit:'Fixture credit'}],vessels:[ship(1,'Far report',47.8,-87.9),ship(2,'Near report',48.2,-89.0),ship(3,'North local',48.4536,-89.1845),ship(4,'South local',48.374867,-89.212332)]})});}return u.hostname==='127.0.0.1'?route.continue():route.abort();});await page.goto(base+'/thunder-bay-freighter-watch/',{waitUntil:'domcontentloaded'});assert.match(await page.getByRole('link',{name:'Find Mission Island Marsh on map'}).getAttribute('href'),/google\.com\/maps\/search\/\?api=1&query=Mission%20Island%20Marsh/);await page.locator('#remote-list button').first().waitFor();assert.equal(await page.locator('#remote-list button').first().textContent(),'Near report');assert.match(await page.locator('#shore-summary').textContent(),/North local.*0.0 km/);await page.locator('[data-shore="south"]').click();assert.match(await page.locator('#shore-summary').textContent(),/South local.*0.0 km/);await page.locator('#shore-nearest').click();assert.match(await page.locator('#ship-shore-detail').textContent(),/South local.*Mission Island Marsh.*0.0 km/);assert.equal(await page.locator('#shore-guide').getAttribute('href'),'#shore-south');await page.locator('[data-shore="north"]').click();assert.match(await page.locator('#shore-summary').textContent(),/North local/);await page.locator('#season-year').selectOption('2024');assert.equal(await page.locator('#season-visits').textContent(),'504');await page.locator('#season-date').fill('2027-07-01');await page.locator('#season-date').dispatchEvent('change');assert.match(await page.locator('#date-history').textContent(),/10 of 10 completed seasons/);await page.locator('#season-date').fill('2027-02-01');await page.locator('#season-date').dispatchEvent('change');assert.match(await page.locator('#date-history').textContent(),/0 of 10 completed seasons/);await page.locator('#remote-list button').first().click();assert.equal(await page.locator('#all-view').getAttribute('aria-pressed'),'true');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'artifacts/freighter-action/thunder-bay-'+width+'.png',fullPage:true});fail=true;await page.locator('#refresh').click();await page.getByText('Recent ship reports unavailable',{exact:true}).waitFor();assert.match(await page.locator('#remote-list').textContent(),/Current reports unavailable/);assert.equal(await page.locator('#shore-nearest').isDisabled(),true);assert.match(await page.locator('#shore-summary').textContent(),/Current local reports unavailable/);assert.equal(await page.locator('#season-visits').textContent(),'504');assert.deepEqual(errors,[]);await context.close();}
 }finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
