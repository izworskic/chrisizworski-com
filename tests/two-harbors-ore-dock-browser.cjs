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
 const local=v('123456789','FIXTURE DOCK',47.01547,-91.67412,{speedKnots:.2}),approach=v('234567890','FIXTURE APPROACH',46.85,-91.672168),stale=v('345678901','FIXTURE EXPIRED',47.01613,-91.67534,{seen:new Date(Date.now()-31*60000).toISOString()});
 await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname==='/api/freighter-ais')return r.fulfill(state==='blocked'?{status:403,json:{code:'AIS_DISPLAY_NOT_AUTHORIZED'}}:state==='fail'?{status:502,json:{}}:{json:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:new Date().toISOString(),vessels:state==='empty'?[]:[local,approach,stale],attribution:[{source:'fixture',credit:'TEST FIXTURE ONLY'}]}});if(u.pathname==='/api/carto-basemap-config')return r.fulfill({status:503,json:{}});if(u.origin===base)return r.continue();return r.abort();});
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base+route);await p.locator('#ais-vessels').getByRole('button',{name:'FIXTURE DOCK'}).waitFor();assert.equal(await p.locator('.live-vessel-marker').count(),2);
 assert.match(await p.locator('#dock-evidence').innerText(),/berth and loading unconfirmed/);assert.equal(await p.locator('#ais-vessels').getByText('FIXTURE EXPIRED').count(),0);
 await p.locator('#ais-vessels').getByRole('button',{name:'FIXTURE APPROACH'}).click();assert.match(await p.locator('#ais-detail').innerText(),/FIXTURE APPROACH/);
 await p.locator('#ais-vessels').getByRole('button',{name:'FIXTURE DOCK'}).click();assert.match(await p.locator('#ais-detail').innerText(),/FIXTURE DOCK/);
 for(const id of ['dock1','dock2','dock1']){await p.locator('[data-place="'+id+'"]').click();assert.equal(await p.locator('[data-place="'+id+'"]').getAttribute('aria-pressed'),'true');}
 await p.locator('#map-status').getByText(/Base map unavailable/).waitFor();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(out,'fixture-'+width+'.png'),fullPage:true});
 for(const key of ['launch','depot','launch']){await p.locator('[data-camera="'+key+'"]').click();assert.equal(await p.locator('#camera-player iframe').count(),1);}
 await p.locator('#close-camera').click();assert.equal(await p.locator('#camera-player iframe').count(),0);assert.equal(await p.locator('[data-camera="launch"]').evaluate(e=>e===document.activeElement),true);
 state='fail';await p.locator('#ais-refresh').click();await p.locator('#ais-status').getByText(/Refresh failed/).waitFor();assert.equal(await p.locator('.live-vessel-marker').count(),2);
 state='empty';await p.locator('#ais-refresh').click();await p.locator('#ais-answer').getByText(/No qualifying/).waitFor();assert.equal(await p.locator('.live-vessel-marker').count(),0);
 state='fresh';await p.locator('#ais-refresh').click();await p.locator('#ais-vessels').getByRole('button',{name:'FIXTURE DOCK'}).waitFor();
 state='blocked';await p.locator('#ais-refresh').click();await p.locator('#ais-status').getByText(/authorization unavailable/).waitFor();assert.equal(await p.locator('.live-vessel-marker').count(),0);assert.deepEqual(errors,[]);await context.close();
}
const c=await b.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});const p=await c.newPage();await p.goto(base+route);assert.match(await p.locator('body').innerText(),/Dock occupancy is unknown/);assert.equal(await p.getByRole('link',{name:/Harbor Lookout/}).count(),1);await c.close();
console.log('PASS: five-width fixture browser, selection reversal, map failure, camera switch/close, feed failure/empty/revocation and no JS. No real tile or camera playback certified.');
}finally{await b.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
