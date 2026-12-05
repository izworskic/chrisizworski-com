'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve('public');
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://local').pathname;let file=path.resolve(root,'.'+p);if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const real=process.env.SHIP_WATCH_REAL_TILES==='1';
 const cli=require('node:util').promisify(require('node:child_process').execFile),opts={encoding:'buffer',maxBuffer:600000};
 const key=real?JSON.parse((await cli('curl',['-fsSL','--max-time','12','-H','Origin: https://chrisizworski.com','https://chrisizworski.com/api/carto-basemap-config'],opts)).stdout).key:null;
 if(real)assert.ok(key,'Existing CARTO configuration unavailable');
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{for(const route of ['/saginaw-river-ship-watch/','/marquette-ore-dock/','/mackinac-bridge-ship-watch/'].filter(p=>!process.env.SHIP_WATCH_SITE||p.includes(process.env.SHIP_WATCH_SITE)))for(const width of (real?[390,1440]:[360,390,768,1440])){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});let fail=false,blocked=false,empty=false,calls=0,offset=0;const now=Date.now();
  const v=(mmsi,name,lat,lon)=>({mmsi,name,lat,lon,seen:new Date(now-60000).toISOString(),speedKnots:9,course:100,shipType:70,lengthMeters:210,source:'fixture',destination:'Reported port'});
  const mackinac=route.includes('mackinac');
  const local=route.includes('saginaw')?v('123456789','TEST LOCAL',43.6,-83.89):mackinac?v('123456789','TEST LOCAL',45.80,-84.76):v('123456789','TEST LOCAL',46.57965,-87.38720);
  const distant=mackinac?v('234567890','TEST DISTANT',47.5,-87.0):v('234567890','TEST DISTANT',45.83,-84.75);
  const expired={...v('345678901','TEST EXPIRED',local.lat,local.lon),seen:new Date(now-31*60000).toISOString()};
  await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname==='/api/freighter-ais'){calls++;assert.equal(u.searchParams.get('shipWatch'),'1');return r.fulfill({status:blocked?403:fail?502:200,json:blocked?{code:'AIS_DISPLAY_NOT_AUTHORIZED'}:fail?{}:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:new Date(now).toISOString(),vessels:empty?[]:[{...local,lat:local.lat+offset},distant,expired],attribution:[{source:'fixture',credit:'TEST FIXTURE ONLY'}]}});}if(u.pathname==='/api/carto-basemap-config')return r.fulfill(real?{json:{provider:'CARTO',key}}:{status:503,json:{}});if(u.origin===base)return r.continue();if(real&&u.hostname.endsWith('cartocdn.com')){try{const {stdout}=await cli('curl',['-fsSL','--max-time','12','-H','Referer: https://chrisizworski.com'+route,u.href],opts);if(stdout.subarray(1,4).toString()!=='PNG')return r.abort();return r.fulfill({status:200,contentType:'image/png',body:stdout});}catch{return r.abort();}}return r.abort();});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+route);await page.getByText('2 recent Great Lakes AIS reports',{exact:true}).waitFor();
  assert.equal(await page.locator('#archive,#replay-controls,#case-selector').count(),0);
  assert.equal(await page.locator('.live-vessel-marker').count(),2);
  assert.equal(await page.locator('#live-vessels').getByRole('button',{name:'TEST LOCAL'}).count(),1);
  assert.equal(await page.locator('#live-vessels').getByRole('button',{name:'TEST DISTANT'}).count(),0);
  const map=page.locator('#live-ship-map');
  const tileZoom=async()=>{await page.waitForFunction(()=>!!document.querySelector('#live-ship-map .leaflet-tile[src]'));return map.locator('.leaflet-tile[src]').last().evaluate(e=>Number(new URL(e.src).pathname.split('/').at(-3)));};
  const localZoom=await tileZoom();assert.ok(localZoom>=(route.includes('marquette')?12:11)&&localZoom<=14,'Unexpected local opening zoom '+localZoom);
  if(!real&&route.includes('marquette')&&width===390){
   const dial=page.locator('#dial-ships [data-dock-ship="123456789"]');
   const answer=page.locator('#dock-now-body').getByRole('button',{name:'Show on map: TEST LOCAL'});
   await dial.waitFor();await answer.waitFor();
   // Actual pointer hit-test: the dock dot cannot cover the ship marker.
   await dial.locator('path,circle').first().click();
   await page.locator('#live-inspector').getByRole('heading',{name:'TEST LOCAL'}).waitFor();
   await page.locator('#live-inspector').getByRole('button',{name:'Close'}).click();
   const render=async (vessels)=>page.evaluate(vessels=>document.dispatchEvent(new CustomEvent('shipwatch:update',{detail:{site:'marquette',data:{vessels}}})),vessels);
   await answer.focus();await render([local,distant]);
   assert.ok(await answer.evaluate(el=>document.activeElement===el),'answer action retains focus on refresh');
   await dial.focus();await render([local,distant]);
   assert.ok(await dial.evaluate(el=>document.activeElement===el),'dial marker retains focus on refresh');
   await render([{...local,speedKnots:null}]);
   assert.match(await page.locator('#dock-now-body').innerText(),/Position reported/i);
   assert.equal(await dial.locator('path').count(),0,'unknown motion is not drawn as a directional arrow');
   await render([{...distant,lat:46.62,lon:-86.70,course:268}]);
   assert.match(await page.locator('#dock-now-title').innerText(),/^No ship reported at the dock/);
   assert.equal(await page.locator('#dock-now-title').evaluate(el=>document.activeElement===el),true,'expired selected ship has a stable focus target');
   await render([local,distant]);
   await page.getByRole("button",{name:"Upper Harbor",exact:true}).click();
   await page.waitForFunction(z=>[...document.querySelectorAll("#live-ship-map .leaflet-tile[src]")].some(e=>Number(new URL(e.src).pathname.split("/").at(-3))===z),localZoom);
  }
  if(!real&&mackinac){
   const answer=page.locator('#span-now-body').getByRole('button',{name:'Show on map: TEST LOCAL'});
   const strip=page.locator('#strip-ships [data-strip-ship="123456789"]');
   const render=async vessels=>page.evaluate(vessels=>document.dispatchEvent(new CustomEvent('shipwatch:update',{detail:{site:'mackinac',data:{vessels}}})),vessels);
   await answer.waitFor();
   await strip.focus();await render([local]);
   assert.ok(await strip.evaluate(el=>document.activeElement===el),'strip retains keyboard focus');
   await page.keyboard.press('Enter');
   await page.locator('#live-inspector').getByRole('heading',{name:'TEST LOCAL'}).waitFor();
   await page.locator('#live-inspector').getByRole('button',{name:'Close'}).click();
   await strip.focus();await render([]);
   assert.ok(await page.locator('#straits-title').evaluate(el=>document.activeElement===el),'removed strip ship falls back to its heading');
   await render([local]);await answer.focus();await render([local]);
   assert.ok(await answer.evaluate(el=>document.activeElement===el),'answer retains keyboard focus');
   const west=v('445678901','TEST LONG WEST ENDPOINT NAME',45.80,-85.55);
   const east={...v('545678902','TEST LONG EAST ENDPOINT NAME',45.82,-84.0),course:278};
   await render([west,east,{...local,lat:45.8153,lon:-84.728,seen:new Date(now-29*60000).toISOString()}]);
   assert.match(await page.locator('#span-now-body').innerText(),/Current movement is unknown/);
   assert.ok(!/center span/.test(await page.locator('#span-now-title').innerText()));
   assert.equal(await strip.locator('.arrow').innerText(),'●');
   assert.ok(await page.locator('#strip-ships').evaluate(lane=>{
     const bounds=lane.getBoundingClientRect(), endpoints=[...lane.querySelectorAll('.beyond')];
     return endpoints.length===2 && endpoints.every(button=>{
       const b=button.getBoundingClientRect();return b.left>=bounds.left && b.right<=bounds.right;
     });
   }),'both long endpoint buttons fit inside the strip');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow with endpoint ships visible');
   await answer.focus();await render([]);
   assert.ok(await page.locator('#span-now-title').evaluate(el=>document.activeElement===el),'removed answer ship falls back to its heading');
   await render([local,distant]);
  }
  // Verify both shore/harbor scale and the opening selected vessel without moving the map.
  assert.ok(await map.locator('.live-vessel-marker[title="TEST LOCAL"]').isVisible());
  if(real)await page.waitForFunction(()=>document.getElementById('live-map-note').textContent.startsWith('CARTO ·')&&[...document.querySelectorAll('#live-ship-map .leaflet-tile-loaded')].some(i=>i.naturalWidth>32),null,{timeout:20000});
  if(process.env.SCREENSHOTS){fs.mkdirSync(process.env.SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.SCREENSHOTS,route.split('/')[1]+'-opening-'+width+'.png'),fullPage:true});}
  await map.locator('.leaflet-control-zoom-out').click();
  await page.waitForFunction(z=>[...document.querySelectorAll('#live-ship-map .leaflet-tile[src]')].some(e=>Number(new URL(e.src).pathname.split('/').at(-3))===z-1),localZoom);
  await page.getByRole('button',{name:'Great Lakes',exact:true}).click();
  await page.locator('#live-vessels').getByRole('button',{name:'TEST DISTANT'}).waitFor();
  await page.locator('.live-vessel-marker[title="TEST DISTANT"]').click();
  await page.locator('#live-inspector').getByRole('heading',{name:'TEST DISTANT'}).waitFor();
  assert.match(await page.locator('#live-inspector').innerText(),/Reported port/);
  assert.equal(await page.locator('.live-vessel-marker.is-selected .ship-hull').evaluate(e=>getComputedStyle(e).fill),'rgb(185, 87, 42)');
  const before=await map.locator('.leaflet-map-pane').getAttribute('style');
  await page.locator('#live-inspector').getByRole('button',{name:'Close'}).click();
  await map.scrollIntoViewIfNeeded();const b=await map.boundingBox();await page.mouse.move(b.x+b.width*.28,b.y+b.height*.72);await page.mouse.down();await page.mouse.move(b.x+b.width*.28+75,b.y+b.height*.72-40,{steps:8});await page.mouse.up();
  assert.notEqual(await map.locator('.leaflet-map-pane').getAttribute('style'),before);
  await map.locator('.leaflet-control-zoom-in').click();
  await map.locator('.leaflet-control-zoom-out').click();
  await page.locator('#live-search').fill('TEST DISTANT');assert.equal(await page.locator('.live-vessel-marker').count(),1);
  await page.locator('#live-search').fill('');await page.getByRole('button',{name:'Great Lakes',exact:true}).click();const listButton=page.locator('#live-vessels').getByRole('button',{name:'TEST DISTANT'});await listButton.focus();await page.keyboard.press('Enter');assert.equal(await listButton.evaluate(e=>e===document.activeElement),true);offset=.001;await page.getByRole('button',{name:'Refresh vessels'}).click();await page.waitForFunction(()=>!document.getElementById('live-refresh').disabled);
  assert.equal(calls,2);assert.match(await page.locator('#live-inspector').innerText(),/TEST DISTANT/);
  if(!real){await listButton.focus();await page.clock.install();await page.clock.runFor(16000);assert.equal(await listButton.evaluate(e=>e===document.activeElement),true);const close=page.locator('#live-inspector').getByRole('button',{name:'Close'});await close.focus();await page.clock.runFor(16000);assert.equal(await close.evaluate(e=>e===document.activeElement),true);}
  for(let i=0;i<3;i++){await page.locator('#live-search').fill('TEST DISTANT');assert.equal(await page.locator('.live-vessel-marker').count(),1);await page.locator('#live-search').fill('');assert.equal(await page.locator('.live-vessel-marker').count(),2);}
  if(real){await page.waitForFunction(()=>document.getElementById('live-map-note').textContent.startsWith('CARTO ·')&&[...document.querySelectorAll('#live-ship-map .leaflet-tile-loaded')].some(i=>i.naturalWidth>32),null,{timeout:20000});}
  if(process.env.SCREENSHOTS){fs.mkdirSync(process.env.SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.SCREENSHOTS,route.split('/')[1]+'-'+width+'.png'),fullPage:true});}
  fail=true;await page.getByRole('button',{name:'Refresh vessels'}).click();await page.getByText('Refresh failed · retained recent reports',{exact:true}).waitFor();assert.equal(await page.locator('.live-vessel-marker').count(),2);
  fail=false;empty=true;await page.getByRole('button',{name:'Refresh vessels'}).click();await page.getByText('0 recent Great Lakes AIS reports',{exact:true}).waitFor();assert.equal(await page.locator('.live-vessel-marker').count(),0);
  blocked=true;await page.getByRole('button',{name:'Refresh vessels'}).click();await page.getByText('Live AIS unavailable on this page',{exact:true}).waitFor();assert.equal(await page.locator('.live-vessel-marker').count(),0);assert.equal(await page.locator('#live-inspector').isVisible(),false);assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(!real&&route.includes('saginaw')&&width===390){
   const notice=page.getByRole('link',{name:/Read the Coast Guard notice/});
   const contrast=await notice.evaluate(a=>{
    const luminance=rgb=>rgb.match(/\d+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[0.2126,0.7152,0.0722][i],0);
    const c=luminance(getComputedStyle(a).color),bg=luminance(getComputedStyle(a.closest('.rule-card')).backgroundColor);
    return (Math.max(c,bg)+0.05)/(Math.min(c,bg)+0.05);
   });
   assert.ok(contrast>=4.5,'the Coast Guard notice link meets normal text contrast');
   blocked=false;empty=false;fail=false;
   await page.reload();
   const riverShip=page.locator('#river-now-body').getByRole('button',{name:'Show on map: TEST LOCAL'});
   await riverShip.waitFor();await riverShip.focus();
   await page.clock.install();await page.clock.runFor(16000);
   assert.equal(await riverShip.evaluate(e=>document.activeElement===e),true,'river updates preserve the focused vessel');
   await page.route('**/saginaw-river-ship-watch/corridor.json',r=>r.fulfill({status:503,body:'{}'}));
   await page.reload();
   await page.getByRole('heading',{name:'River-mile details are unavailable'}).waitFor();
   assert.ok(await page.getByRole('link',{name:'Current passage reports ↗'}).first().isVisible());
   assert.ok(await page.locator('#river-line').isVisible());
  }
  await context.close();
  console.log(route+' '+width+' pan, zoom, selection, refresh, empty, stale, auth and outage passed');
  if(!real&&(width===390||width===1440)){
   const staticContext=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:900}});
   let apiRequests=0;
   await staticContext.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/api/')){apiRequests++;return r.abort();}return u.origin===base?r.continue():r.abort();});
   const bare=await staticContext.newPage();await bare.goto(base+route);
   const fallback=bare.locator('#live-no-js'),saginaw=route.includes('saginaw'),mackinac=route.includes('mackinac');
   assert.ok(await fallback.isVisible());
   assert.equal(await fallback.getByRole('link',{name:/Current .+ passage reports/}).getAttribute('href'),'https://ais.boatnerd.com/passage/port/'+(saginaw?'saginaw-river':mackinac?'straits-of-mackinac':'Marquette'));
   assert.equal(await bare.getByText('Checking current AIS reports…',{exact:true}).isVisible(),false);
   assert.equal(await bare.getByRole('button',{name:'Refresh vessels'}).count(),0);
   assert.equal(await bare.locator('#live-ship-map').isVisible(),false);
   assert.equal(await bare.getByRole('button',{name:'Show on map'}).count(),0);
   assert.equal(await bare.getByRole('searchbox').count(),0);
   if(saginaw){
    assert.equal(await bare.getByRole('link',{name:'Find park ↗',exact:true}).count(),3);
    assert.ok(await bare.getByRole('link',{name:'Open camera on YouTube ↗'}).isVisible());
   }else if(mackinac){
    assert.equal(await bare.getByRole('link',{name:'Find park ↗',exact:true}).count(),4);
    assert.ok(await bare.getByRole('link',{name:'Official camera #3 ↗'}).isVisible());
   }else{
    assert.ok(await bare.getByRole('link',{name:'Find the public park ↗'}).isVisible());
    assert.ok(await bare.getByRole('link',{name:'Check city access and hours ↗'}).isVisible());
    await bare.getByText('Map sources and cameras',{exact:true}).click();
    assert.ok(await bare.getByRole('link',{name:'Presque Isle Middle Bay ↗'}).isVisible());
    assert.ok(await bare.getByRole('link',{name:'WZMQ’s waterfront camera ↗'}).isVisible());
   }
   assert.equal(apiRequests,0);
   await staticContext.close();
   console.log(route+' '+width+' no-JavaScript passage, shore and camera links passed');
  }
 }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
