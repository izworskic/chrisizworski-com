'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve('public'),out=path.resolve('artifacts/two-harbors');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,route='/two-harbors-ore-dock/';
const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
for(const width of [360,390,768,1280,1440]){
 const context=await b.newContext({viewport:{width,height:900},reducedMotion:'reduce'});let state='fresh';
 const v=(mmsi,name,lat,lon,extra={})=>({mmsi,name,lat,lon,seen:new Date(Date.now()-60000).toISOString(),shipType:70,lengthMeters:305,speedKnots:10,course:0,destination:'TWO HARBORS',source:'fixture',...extra});
 const local=v('123456789','FIXTURE DOCK',47.01547,-91.67412,{speedKnots:.2,seen:new Date(Date.now()-5*60000).toISOString()}),approach=v('234567890','FIXTURE APPROACH',46.85,-91.672168),stale=v('345678901','FIXTURE EXPIRED',47.01613,-91.67534,{seen:new Date(Date.now()-31*60000).toISOString()});
 await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname==='/api/freighter-ais')return r.fulfill(state==='blocked'?{status:403,json:{code:'AIS_DISPLAY_NOT_AUTHORIZED'}}:state==='fail'?{status:502,json:{}}:{json:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:new Date().toISOString(),vessels:state==='empty'?[]:[state==='second'?{...local,seen:new Date(Date.now()-60000).toISOString()}:local,approach,stale],attribution:[{source:'fixture',credit:'TEST FIXTURE ONLY'}]}});if(u.pathname==='/api/carto-basemap-config')return r.fulfill({status:503,json:{}});if(u.origin===base)return r.continue();return r.abort();});
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base+route);await p.locator('#ais-vessels').getByRole('button',{name:'FIXTURE DOCK'}).waitFor();assert.equal(await p.locator('.live-vessel-marker').count(),2);
 if(width===390){
  const marker=p.locator('[data-ship-marker="123456789"]');await marker.focus();
  await p.evaluate(()=>{window.__twoHarborsFocusedFixture=document.activeElement;});
  await p.waitForFunction(()=>document.activeElement!==window.__twoHarborsFocusedFixture&&document.activeElement?.dataset.shipMarker==='123456789',{},{timeout:22000});
  assert.equal(await marker.evaluate(el=>el===document.activeElement),true);
  console.log('PASS: keyboard vessel-marker focus survives periodic redraw');
 }
 assert.match(await p.locator('#dock-evidence').innerText(),/berth and loading unconfirmed/);assert.equal(await p.locator('#ais-vessels').getByText('FIXTURE EXPIRED').count(),0);
 await p.locator('#ais-vessels').getByRole('button',{name:'FIXTURE APPROACH'}).click();assert.match(await p.locator('#ais-detail').innerText(),/FIXTURE APPROACH/);
 await p.locator('#ais-vessels').getByRole('button',{name:'FIXTURE DOCK'}).click();assert.match(await p.locator('#ais-detail').innerText(),/FIXTURE DOCK/);assert.match(await p.locator('#ais-detail').innerText(),/Stockpile-fed conveyor/);state='second';await p.locator('#ais-refresh').click();await p.locator('#dock-changes').getByText(/Two low-speed reports beside the same dock face/).waitFor();assert.match(await p.locator('#dock-changes').innerText(),/TEST FIXTURE ONLY/);
 for(const id of ['dock1','dock2','dock1']){await p.locator('[data-place="'+id+'"]').click();assert.equal(await p.locator('[data-place="'+id+'"]').getAttribute('aria-pressed'),'true');}
 await p.locator('#map-status').getByText(/Base map unavailable/).waitFor();assert.equal(await p.locator('#place-detail a[href*="google.com/maps"]').count(),0);await p.locator('[data-place="shore"]').click();assert.equal(await p.locator('#place-detail a[href*="google.com/maps/search"]').count(),1);await p.locator('[data-place="dock1"]').click();await p.mouse.move(2,2);assert.ok(await p.locator('#harbor-map .leaflet-tooltip').count()<=1);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(out,'fixture-'+width+'.png'),fullPage:true});
 for(const key of ['launch','depot','launch']){await p.locator('[data-camera="'+key+'"]').click();assert.equal(await p.locator('#camera-player iframe').count(),1);}
 await p.locator('#close-camera').click();assert.equal(await p.locator('#camera-player iframe').count(),0);assert.equal(await p.locator('[data-camera="launch"]').evaluate(e=>e===document.activeElement),true);
 state='fail';await p.locator('#ais-refresh').click();await p.locator('#ais-status').getByText(/Refresh failed/).waitFor();assert.equal(await p.locator('.live-vessel-marker').count(),2);assert.match(await p.locator('#dock-change-note').innerText(),/Current comparison unavailable/);assert.equal(await p.locator('#dock-changes li').count(),0);
 state='empty';await p.locator('#ais-refresh').click();await p.locator('#ais-answer').getByText(/No qualifying/).waitFor();assert.equal(await p.locator('.live-vessel-marker').count(),0);
 state='fresh';await p.locator('#ais-refresh').click();await p.locator('#ais-vessels').getByRole('button',{name:'FIXTURE DOCK'}).waitFor();
 state='blocked';await p.locator('#ais-refresh').click();await p.locator('#ais-status').getByText(/authorization unavailable/).waitFor();assert.equal(await p.locator('.live-vessel-marker').count(),0);assert.deepEqual(errors,[]);await context.close();
}
const c=await b.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});const p=await c.newPage();await p.goto(base+route);assert.match(await p.locator('body').innerText(),/Dock occupancy is unknown/);assert.equal(await p.getByRole('link',{name:/Harbor Lookout/}).count(),1);assert.equal(await p.locator('#place-detail a[href*="google.com/maps/search"]').count(),1);await c.close();
// Positive and partial-failure tile regression using actual bundled Leaflet with deterministic PNG fixtures.
for(const partial of [false,true]){
 const tc=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),tp=await tc.newPage();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');let count=0;
 await tc.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname==='/api/carto-basemap-config')return r.fulfill({json:{provider:'CARTO',key:'fixture-only'}});if(u.origin===base&&u.pathname==='/api/freighter-ais')return r.fulfill({status:503,json:{}});if(u.hostname==='a.basemaps.cartocdn.com')return partial&&++count===1?r.abort():r.fulfill({contentType:'image/png',body:png});if(u.origin===base)return r.continue();return r.abort();});
 await tp.goto(base+route);
 await tp.waitForFunction(()=>document.querySelectorAll('#harbor-map .leaflet-tile').length>0&&[...document.querySelectorAll('#harbor-map .leaflet-tile')].every(t=>t.complete));
 await tp.waitForFunction(partial=>document.querySelector('#map-status').textContent.startsWith(partial?'Base map unavailable':'CARTO base map'),partial);
 if(partial){
  const pan=await tp.evaluate(()=>{const map=document.querySelector('#harbor-map').getBoundingClientRect(),tile=document.querySelector('#harbor-map .leaflet-tile:not(.leaflet-tile-loaded)'),r=tile.getBoundingClientRect();const choices=[['ArrowRight',r.right-map.left],['ArrowLeft',map.right-r.left],['ArrowDown',r.bottom-map.top],['ArrowUp',map.bottom-r.top]].sort((a,b)=>a[1]-b[1]);return {key:choices[0][0],steps:Math.max(1,Math.ceil((choices[0][1]+4)/80)),src:tile.src};});
  await tp.locator('#harbor-map').focus();
  for(let i=0;i<pan.steps;i++){await tp.keyboard.press(pan.key);await tp.waitForTimeout(400);}
  await tp.waitForFunction(()=>document.querySelector('#map-status').textContent.startsWith('CARTO base map'));
  const retained=await tp.locator('#harbor-map .leaflet-tile').evaluateAll((ts,src)=>ts.some(t=>t.src===src&&!t.naturalWidth),pan.src);
  assert.equal(retained,true,'failed tile remains buffered but no longer visible');
  console.log('PASS: buffered offscreen tile failure does not prevent viewport recovery');
 }
 if(!partial){
  await tp.locator('.leaflet-control-zoom-in').click();await tp.waitForFunction(()=>document.querySelector('#map-status').textContent.startsWith('CARTO base map'));assert.ok(await tp.locator('#harbor-map .leaflet-tile-loaded').count()>0);
  const minus=tp.locator('.leaflet-control-zoom-out');
  for(let i=0;i<20;i++){if(await minus.getAttribute('aria-disabled')==='true')break;await minus.click();await tp.waitForFunction(()=>document.querySelector('#map-status').textContent.startsWith('CARTO base map'));}
  assert.equal(await minus.getAttribute('aria-disabled'),'true','minimum world zoom reached');
   // Wait for the minimum-zoom tile itself, not an earlier viewport's ready text.
   await tp.waitForFunction(()=>document.querySelector('#map-status').textContent.startsWith('CARTO base map')&&
     [...document.querySelectorAll('#harbor-map .leaflet-tile-loaded')].some(tile=>/\/0\/0\/0(?:@2x)?\.png$/.test(new URL(tile.src).pathname)&&tile.complete&&tile.naturalWidth>0));
  console.log('PASS: world zoom does not require invalid polar tile rows');
 }
 await tc.close();
}
// Real-provider smoke uses the existing public config endpoint only. Never print key, URL or raw config.
const live=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});const lp=await live.newPage();let realState='NOT_VERIFIED',stage='public config';try{const conf=await live.request.get('https://chrisizworski.com/api/carto-basemap-config',{timeout:12000});if(!conf.ok())throw Error('public CARTO configuration unavailable');const config=await conf.json();if(config.provider!=='CARTO'||typeof config.key!=='string'||!config.key.trim())throw Error('CARTO config invalid');stage='tile render';await live.route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname==='/api/carto-basemap-config'&&u.origin===base)return r.fulfill({json:config});if(u.pathname==='/api/freighter-ais'&&u.origin===base)return r.fulfill({status:503,json:{}});if(u.origin===base||u.hostname==='a.basemaps.cartocdn.com')return r.continue();return r.abort();});await lp.goto(base+route);await lp.waitForFunction(()=>document.querySelector('#map-status').textContent.startsWith('CARTO base map'),{},{timeout:18000});await lp.locator('.leaflet-control-zoom-in').click();await lp.waitForFunction(()=>document.querySelector('#map-status').textContent.startsWith('CARTO base map'),{},{timeout:18000});const tiles=await lp.locator('#harbor-map .leaflet-tile-loaded').evaluateAll(ts=>ts.length>0&&ts.every(t=>t.complete&&t.naturalWidth>0));if(!tiles)throw Error('tile images not fully decoded');realState='LIVE_CARTO_TILES_RENDERED';await lp.screenshot({path:path.join(out,'real-carto-390.png'),fullPage:true});}catch{realState='NOT_VERIFIED at '+stage;}finally{console.log('Two Harbors real CARTO browser:',realState);await live.close();}
// Bounded independent video playback observation; a reachable embed is not playback.
const cc=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});const cp=await cc.newPage();
try{
 await cc.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===base&&['/api/carto-basemap-config','/api/freighter-ais'].includes(u.pathname))return r.fulfill({status:503,json:{}});return r.continue();});
 await cp.goto(base+route);
 for(const key of ['launch','depot']){
  let result='NOT_VERIFIED';
  try{
   await cp.locator('[data-camera="'+key+'"]').click();
   const f=cp.frameLocator('#camera-player iframe'),player=f.locator('video').first();
   await f.locator('.ytp-large-play-button').click({timeout:10000});
   await player.waitFor({state:'attached',timeout:10000});
   const initial=await player.evaluate(v=>v.currentTime);
   await player.evaluate(v=>{v.muted=true;});
   await player.evaluate(v=>new Promise((resolve,reject)=>{const start=v.currentTime,deadline=Date.now()+10000;function check(){if(!v.paused&&v.readyState>=2&&v.currentTime>start+0.5)return resolve(true);if(Date.now()>deadline)return reject(Error('no advancing video'));setTimeout(check,200);}check();}));
   const final=await player.evaluate(v=>({time:v.currentTime,width:v.videoWidth}));if(final.width>0&&final.time>initial+0.5){result='LIVE_VIDEO_ADVANCING';await cp.screenshot({path:path.join(out,'real-camera-'+key+'.png'),fullPage:true});}
  }catch{}
  console.log('Two Harbors provider camera '+key+': '+result);
  await cp.locator('#close-camera').click();
 }
}finally{await cc.close();}
console.log('PASS: five-width fixture browser, selection reversal, map failure, camera switch/close, feed failure/empty/revocation and no JS. Actual provider results are separately reported.');
}finally{await b.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
