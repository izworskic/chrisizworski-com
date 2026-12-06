'use strict';
// Real-browser check of Sturgeon Bay Ship Watch against fixture data: answer card, canal line, map,
// cameras, bridge rule card, fleet timeline, outage and empty states, no-JS fallback and layout overflow.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve('public'),out=path.resolve('artifacts/sturgeon-bay-browser');fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{let file=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
const fixture=mode=>{const now=new Date().toISOString();const vessels=mode==='empty'?[]:[
 {mmsi:'111111111',name:'FIXTURE INBOUND',lat:44.808,lon:-87.333,seen:now,speedKnots:6.4,course:308,source:'aishub',lengthMeters:305},
 {mmsi:'222222222',name:'FIXTURE MOORED',lat:44.8409,lon:-87.3827,seen:now,speedKnots:0,course:330,source:'aishub',lengthMeters:68}];
 return {ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:now,attribution:[{source:'aishub',credit:'TEST FIXTURE ONLY'}],vessels};};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,route=base+'/sturgeon-bay-ship-watch/';
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [360,390,768,1280,1440]){
   const c=await b.newContext({viewport:{width,height:900},reducedMotion:'reduce'});const cams=[];
   await c.route('**/*',r=>{const u=new URL(r.request().url());
    if(u.pathname==='/api/freighter-ais')return r.fulfill({json:fixture('ships')});
    if(u.pathname==='/api/carto-basemap-config')return r.fulfill({status:503,json:{}});
    if(u.hostname==='www.youtube-nocookie.com'){cams.push(u.href);return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>fixture player</title>'});}
    return u.origin===base?r.continue():r.abort();});
   const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(route);
   await p.waitForFunction(()=>document.querySelector('#now-title').textContent.includes('moving'));
   assert.equal(await p.locator('#now-title').innerText(),'A ship is moving in the canal, 1 more stopped');
   const first=await p.locator('.now-ships li').first().innerText();
   assert.match(first,/FIXTURE INBOUND/);assert.match(first,/Moving west toward downtown at 6\.4 knots, in the ship canal, east of the Bayview Bridge/);assert.match(first,/Next bridge on its heading: Bayview Bridge/);
   assert.match(await p.locator('.now-ships li').nth(1).innerText(),/Stopped just past the Michigan Street Bridge/);
   assert.equal(await p.locator('#canal-ships .ship-dot .ship-glyph svg').count(),2);assert.equal(await p.locator('#canal-ships .ship-dot.to-east').count(),0);
   assert.equal(await p.locator('#harbor-map .map-vessel .ship-glyph svg').count(),2);
   assert.match(await p.locator('#ans-bridges').innerText(),/not live bridge status\.$/);
   assert.equal(await p.locator('table.data td.today').count(),3);
   await p.waitForFunction(()=>!document.querySelector('#fleet-timeline').hidden);assert.equal(await p.locator('#tl-list li').count(),4);
   assert.match(await p.locator('#fleet-answer').innerText(),/Recorded arrivals in past winters came Jan 5 to Jan 21\.|^\d+ dated Sturgeon Bay report/);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no page-level sideways scroll at '+width);
   // Dots sit inside the canal strip on every width
   const inside=await p.evaluate(()=>{const box=document.querySelector('#canal').getBoundingClientRect();return [...document.querySelectorAll('#canal-ships .ship-dot')].every(d=>{const r=d.getBoundingClientRect();return r.left>=box.left-20&&r.right<=box.right+20&&r.top>=box.top-20&&r.bottom<=box.bottom+20;});});
   assert.ok(inside,'ship dots inside the canal line at '+width);
   assert.deepEqual(cams,[],'no camera request before the viewer is reached');
   await p.screenshot({path:path.join(out,'first-screen-'+width+'.png')});
   const below=()=>p.locator('#map-title').evaluate(el=>el.getBoundingClientRect().top+scrollY);const before=await below();
   await p.locator('#cam-frame').scrollIntoViewIfNeeded();await p.locator('#cam-frame iframe').waitFor();
   assert.equal(await below(),before,'camera load does not move the page');
   assert.match(await p.locator('#cam-frame iframe').getAttribute('src'),/embed\/ZYKB7IqxMZ4\?/);
   await p.getByRole('button',{name:'Tower View South'}).click();assert.match(await p.locator('#cam-frame iframe').getAttribute('src'),/bUomNllBJRU/);assert.equal(await p.locator('#cam-frame iframe').count(),1);
   assert.equal(await p.getByRole('button',{name:'Tower View South'}).getAttribute('aria-pressed'),'true');
   const size=await p.locator('#cam-frame').evaluate(el=>{const r=el.getBoundingClientRect();return r.width/r.height;});assert.ok(Math.abs(size-16/9)<.03,'camera 16:9');
   await p.locator('#ais-vessels button').first().click();assert.equal(await p.locator('#ais-vessels button').first().getAttribute('aria-pressed'),'true');
   assert.deepEqual(errors,[]);
   await p.screenshot({path:path.join(out,'page-'+width+'.png'),fullPage:true});await c.close();
  }
  for(const mode of ['empty','fail']){
   const c=await b.newContext({viewport:{width:390,height:844}});
   await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname==='/api/freighter-ais')return r.fulfill(mode==='fail'?{status:502,json:{}}:{json:fixture('empty')});return u.origin===base?r.continue():r.abort();});
   const p=await c.newPage();await p.goto(route);
   const want=mode==='fail'?'Ship reports are unavailable right now':'No ships reported in the harbor right now';
   await p.waitForFunction(t=>document.querySelector('#now-title').textContent===t,want);
   assert.equal(await p.locator('#canal-ships .ship-dot').count(),0);await c.close();
  }
  const no=await b.newContext({javaScriptEnabled:false});const p=await no.newPage();await p.goto(route);
  const body=await p.locator('body').innerText();
  assert.match(body,/not live bridge status/);assert.match(body,/No public arrival schedule exists/);
  assert.equal(await p.locator('#cam-sources a[data-camera-video]').count(),2);assert.equal(await p.locator('#cam-viewer').isHidden(),true);
  assert.equal(await p.locator('[data-js-only]').first().isHidden(),true);
  await p.screenshot({path:path.join(out,'no-js.png'),fullPage:true});await no.close();
  console.log('PASS: five widths with fixture ships, canal placement, map markers, camera on reach and switch, empty, outage and no-JS.');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
