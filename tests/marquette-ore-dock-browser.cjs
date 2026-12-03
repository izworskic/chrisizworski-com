'use strict';
// Optional repeatable browser gate: CHROME_PATH=/path/to/chromium NODE_PATH=/path/to/playwright node tests/marquette-ore-dock-browser.cjs
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../public/marquette-ore-dock');
const files=new Set(['index.html','watch.css','watch.mjs','watch-core.mjs','watch-map.mjs','watch-carto.mjs','shoreline.json','ore-dock-from-presque-isle.webp','replay-2025.json']);
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.webp':'image/webp','.json':'application/json'};
const app=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/assets/soo-vessel-icons.css')return res.writeHead(200,{'content-type':'text/css'}).end(fs.readFileSync(path.join(root,'../assets/soo-vessel-icons.css')));
 if(pathname==='/assets/seaway-vessel-icons.js')return res.writeHead(200,{'content-type':'text/javascript'}).end(fs.readFileSync(path.join(root,'../assets/seaway-vessel-icons.js')));
 if(['/vendor/leaflet/leaflet.js','/vendor/leaflet/leaflet.css'].includes(pathname))return res.writeHead(200,{'content-type':types[path.extname(pathname)]||'text/javascript'}).end(fs.readFileSync(path.join(root,'..',pathname.slice(1))));
 if(!pathname.startsWith('/marquette-ore-dock/'))return res.writeHead(404).end();
 const name=pathname.slice('/marquette-ore-dock/'.length)||'index.html';
 if(!files.has(name))return res.writeHead(404).end();
 const file=path.join(root,name);
 res.writeHead(200,{'content-type':types[path.extname(file)]}).end(fs.readFileSync(file));
});
(async()=>{
 await new Promise(r=>app.listen(0,'127.0.0.1',r));
 const url=`http://127.0.0.1:${app.address().port}/marquette-ore-dock/`;
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const width of [360,390,768,1280,1440]){
   const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   const page=await ctx.newPage(), errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url);
   const status=page.locator('.watch-now strong');
   assert.equal(await status.textContent(),'No live dock report verified');
   assert.ok((await status.boundingBox()).y<260,width+' entry answer visible');
   const overflow=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.right>innerWidth+1;}).slice(0,20).map(e=>[e.tagName,e.id,e.className?.baseVal??e.className,Math.round(e.getBoundingClientRect().right)]));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,width+' no overflow '+JSON.stringify(overflow));
   await page.locator('figure img').evaluate(img=>img.decode());
   assert.equal(await page.locator('figure img').evaluate(i=>i.naturalWidth),1200,'credited local photo loads');
   if(process.env.SCREENSHOTS&&[390,1280].includes(width)){
    const dest=String(process.env.SCREENSHOTS);fs.mkdirSync(dest,{recursive:true});await page.screenshot({path:path.join(dest,`first-${width}.png`)});
   }
   await page.locator('#replay-controls').waitFor();
   assert.match(await page.locator('#example-ore').innerText(),/GREAT REPUBLIC/);
   assert.match(await page.locator('#example-other').innerText(),/KAYE E BARKER/);
   await page.locator('#dock-plot.has-shoreline').waitFor();
   assert.ok((await page.locator('#map-frame').boundingBox()).y<470,width+' map starts in first viewport');
   assert.ok(await page.locator('.face-northeast').isVisible());
   assert.ok(await page.locator('.face-southwest').isVisible());
   assert.match(await page.locator('#vessels').innerText(),/GREAT REPUBLIC/);
   assert.match(await page.locator('#vessel-inspector').innerText(),/GREAT REPUBLIC.+northeast dock side.+193 m/s);
   assert.ok(await page.locator('.map-ship.type-cargo.size-large .ship-hull').first().isVisible());
   assert.equal(await page.locator('.map-ship.is-selected .ship-hull').first().evaluate(e=>getComputedStyle(e).fill),'rgb(185, 87, 42)');
   assert.equal(await page.locator('.map-ship.is-selected .ship-window').first().evaluate(e=>getComputedStyle(e).fill),'rgb(36, 72, 84)');
   assert.equal(await page.locator('#dock-plot').evaluate(n=>n.classList.contains('has-shoreline')),true);
   await page.locator('#map-harbor').focus();await page.keyboard.press('Enter');
   assert.equal(await page.locator('#map-harbor').getAttribute('aria-pressed'),'true');
   assert.match(await page.locator('#replay-announcement').textContent(),/Harbor approach view/);
   await page.locator('#map-dock').click();
   const ship=page.locator('.map-ship').first();await ship.focus();await page.keyboard.press('Enter');
   assert.equal(await ship.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('.ship-select').first().getAttribute('aria-pressed'),'true');
   assert.match(await page.locator('#vessel-inspector').innerText(),/GREAT REPUBLIC.+Northeast ore-loading side.+Visibility and loading not verified/s);
   await page.locator('#example-other').focus();
   await page.keyboard.press('Enter');
   assert.equal(await page.locator('#example-other').getAttribute('aria-pressed'),'true');
   assert.match(await page.locator('#vessel-inspector').innerText(),/KAYE E BARKER/);
   assert.match(await page.locator('#vessel-inspector').innerText(),/KAYE E BARKER.+southwest dock side/s);
   await page.locator('.ship-select').first().click();
   assert.match(await page.locator('#vessel-inspector').innerText(),/Southwest side of the mapped dock.+Visibility and loading not verified/);
   assert.match(await page.locator('#replay-announcement').textContent(),/KAYE E BARKER[.:] Near the southwest dock side/);
   const val=await page.locator('#replay-time').inputValue();
   await page.locator('#replay-time').focus();
   await page.keyboard.press('ArrowRight');
   assert.equal(Number(await page.locator('#replay-time').inputValue()),Number(val)+1);
   await page.locator('#replay-day').selectOption('0');
   assert.match(await page.locator('#vessels').innerText(),/No qualifying report/);
   assert.match(await page.locator('#replay-announcement').textContent(),/No qualifying reports/);
   assert.equal(await page.locator('#example-other').isDisabled(),true);
   await page.locator('#replay-day').selectOption('1');
   assert.match(await page.locator('#vessel-inspector').innerText(),/GREAT REPUBLIC.+northeast dock side/s);
   assert.equal(await page.locator('#example-other').isEnabled(),true);
   assert.ok(await page.locator('#dock-plot').isVisible());
   assert.deepEqual(errors,[]);
   if(process.env.SCREENSHOTS&&[390,1280].includes(width))await page.locator('#replay').screenshot({path:path.join(process.env.SCREENSHOTS,`replay-${width}.png`)});
   console.log(`${width}px: answer, photo, layout, keyboard, both faces and reversible quiet day passed`);
   await ctx.close();
  }
  const conflict=await browser.newPage();
  const t=Date.parse('2025-10-15T12:00:00Z')/1000;
  const at=dt=>[t+dt,46.57892,-87.38712,0.2];
  await conflict.route('**/replay-2025.json',r=>r.fulfill({json:{
   version:3,license:'CC0-1.0',days:[{utcDay:'2025-10-15',sha256:'a'.repeat(64),
    vessels:[{name:'CONFLICT FIXTURE',points:[at(0),at(61),at(122)],conflicts:[t+185]}]}]
  }}));
  await conflict.goto(url);
  await conflict.locator('#replay-controls').waitFor();
  assert.match(await conflict.locator('#vessels').innerText(),/CONFLICT FIXTURE.+Conflicting latest reports.+position withheld/s);
  assert.equal(await conflict.locator('.map-ship').count(),0);
  assert.ok(await conflict.locator('#example-ore').isDisabled());
  const mapOutage=await browser.newPage();
  await mapOutage.route('**/shoreline.json',r=>r.fulfill({status:503,body:'unavailable'}));
  await mapOutage.route('**/assets/seaway-vessel-icons.js',r=>r.abort());
  await mapOutage.goto(url);
  await mapOutage.locator('#replay-controls').waitFor();
  assert.match(await mapOutage.locator('#map-state').textContent(),/Shoreline unavailable/);
  assert.ok(await mapOutage.locator('.map-ship.type-unknown.size-unknown').first().isVisible());
  assert.match(await mapOutage.locator('#vessels').innerText(),/GREAT REPUBLIC/);
  const outage=await browser.newPage();
  await outage.route('**/replay-2025.json',r=>r.fulfill({status:503,body:'unavailable'}));
  await outage.goto(url);
  await outage.getByText('The recorded ship replay is unavailable.',{exact:false}).waitFor();
  assert.ok(await outage.getByRole('link',{name:/Check Marquette passages/}).isVisible());
  assert.ok(await outage.getByRole('link',{name:/Check city access/}).isVisible());
  assert.ok(await outage.locator('#replay-controls').isHidden());
  const staticPage=await browser.newPage({javaScriptEnabled:false});
  await staticPage.goto(url);
  assert.ok(await staticPage.getByText('The map opens with JavaScript.',{exact:false}).isVisible());
  assert.ok(await staticPage.getByRole('link',{name:/Check city access/}).isVisible());
  const carto=await browser.newPage({viewport:{width:390,height:844}});
  const real=process.env.CARTO_VERIFY_REAL==='1';
  const cli=require('node:util').promisify(require('node:child_process').execFile);
  const officialHeaders=['-H','Origin: https://chrisizworski.com'];
  const opts={encoding:'buffer',maxBuffer:600_000};
  const key=real?JSON.parse((await cli('curl',['-fsSL','--max-time','12',...officialHeaders,'https://chrisizworski.com/api/carto-basemap-config'],opts)).stdout).key:'qa-fixture';
  assert.ok(key);
  let requests=0, failedRequests=0, tileError=false, releaseTiles;
  const tileGate=new Promise(resolve=>{releaseTiles=resolve;});
  await carto.route('**/api/carto-basemap-config',r=>r.fulfill({json:{provider:'CARTO',key}}));
  await carto.route('https://a.basemaps.cartocdn.com/**',async route=>{
   requests++;
   await tileGate;
   if(tileError){failedRequests++;return route.abort();}
   if(real){
    try{
     const {stdout}=await cli('curl',['-fsSL','--max-time','12','-H','Referer: https://chrisizworski.com/marquette-ore-dock/',route.request().url()],opts);
     assert.equal(stdout.subarray(1,4).toString(),'PNG');
     return route.fulfill({status:200,contentType:'image/png',body:stdout});
    }catch{return route.abort();}
   }
   // Deterministic image bytes exercise the Leaflet success path without a service call.
   return route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=','base64')});
  });
  await carto.goto(url,{waitUntil:'domcontentloaded'});
  await carto.locator('#replay-controls').waitFor();
  await carto.getByText('Census shoreline fallback',{exact:false}).waitFor();
  const replayMarker=carto.locator('.map-ship').first();
  const markerLabel=await replayMarker.getAttribute('aria-label');
  await replayMarker.focus();
  await carto.keyboard.press('Enter');
  const beforeCarto=await carto.evaluate(()=>window.scrollY);
  releaseTiles();
  await carto.locator('#map-frame.carto-active').waitFor({timeout:14000});
  assert.ok(requests>0);
  assert.ok(await carto.locator('.leaflet-tile.leaflet-tile-loaded').first().isVisible());
  assert.equal(await carto.locator('#carto-map').getAttribute('aria-hidden'),'false');
  assert.ok(await carto.locator('#carto-map .leaflet-control-zoom-in').isVisible());
  assert.match(await carto.locator('#clock').innerText(),/2025/);
  assert.ok(await carto.getByText('Working ore dock',{exact:true}).last().isVisible());
  assert.ok(await carto.getByText('Presque Isle shore',{exact:true}).last().isVisible());
  assert.ok(await carto.locator('.map-ship').first().isVisible());
  assert.match(await carto.locator('.map-ship[aria-pressed=true] .map-ship-name').innerText(),/GREAT REPUBLIC/);
  assert.match(await carto.locator('#map-state').innerText(),/CARTO/);
  assert.equal(await carto.locator('.map-ship:focus').getAttribute('aria-label',{timeout:1500}),markerLabel);
  assert.equal(await carto.locator('.map-ship:focus').getAttribute('aria-pressed'),'true');
  assert.equal(await carto.evaluate(()=>window.scrollY),beforeCarto,'tile activation must not scroll the focused ship');

  if(real&&process.env.SCREENSHOTS)await carto.screenshot({path:path.join(process.env.SCREENSHOTS,'first-carto-390.png')});
  const beforeZoom=await carto.locator('.map-ship').first().evaluate(el=>[el.style.left,el.style.top]);
  await carto.locator('#carto-map .leaflet-control-zoom-in').click();
  await carto.waitForFunction(before=>{const e=document.querySelector('.map-ship');return e&&(e.style.left!==before[0]||e.style.top!==before[1]);},beforeZoom);
  await carto.locator('#map-dock').click();
  await carto.locator('#carto-map').focus();
  const beforePan=await carto.locator('.map-ship').first().evaluate(el=>el.style.left);
  await carto.keyboard.press('ArrowLeft');
  await carto.waitForFunction(before=>document.querySelector('.map-ship')?.style.left!==before,beforePan);
  await carto.locator('#map-dock').click();
  tileError=true;
  const focusedRow=carto.getByRole('button',{name:'GREAT REPUBLIC',exact:true});
  await focusedRow.focus();
  const beforeFailure=await carto.evaluate(()=>window.scrollY);
  // A background extent change starts a new batch while the list ship has focus.
  await carto.locator('#map-harbor').evaluate(button=>button.click());
  await carto.getByText('Census shoreline fallback',{exact:false}).waitFor();
  for(let i=0;failedRequests===0&&i<20;i++)await new Promise(resolve=>setTimeout(resolve,100));
  assert.ok(failedRequests>0);
  assert.ok(await carto.locator('.map-ship').first().isVisible());
  assert.equal(await carto.locator('.ship-select:focus').textContent({timeout:1500}),'GREAT REPUBLIC');
  assert.equal(await carto.evaluate(()=>window.scrollY),beforeFailure,'failed tiles must not scroll the focused ship row');
  console.log(real?'Actual licensed CARTO PNG tiles and outage fallback passed':'CARTO render/error fixtures passed');
  console.log('Outage and no-JS source/park fallback passed');
 }finally{if(browser)await browser.close();app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
