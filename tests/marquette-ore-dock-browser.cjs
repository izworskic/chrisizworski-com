'use strict';
// Optional repeatable browser gate: CHROME_PATH=/path/to/chromium NODE_PATH=/path/to/playwright node tests/marquette-ore-dock-browser.cjs
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../public/marquette-ore-dock');
const files=new Set(['index.html','watch.css','watch.mjs','watch-core.mjs','watch-map.mjs','shoreline.json','ore-dock-from-presque-isle.webp','replay-2025.json']);
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.webp':'image/webp','.json':'application/json'};
const app=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/assets/seaway-vessel-icons.js')return res.writeHead(200,{'content-type':'text/javascript'}).end(fs.readFileSync(path.join(root,'../assets/seaway-vessel-icons.js')));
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
   const status=page.locator('#status-title');
   assert.equal(await status.textContent(),'When should you go?');
   assert.ok((await status.boundingBox()).y<650,width+' entry answer visible');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,width+' no overflow');
   await page.locator('figure img').evaluate(img=>img.decode());
   assert.equal(await page.locator('figure img').evaluate(i=>i.naturalWidth),1200,'credited local photo loads');
   if(process.env.SCREENSHOTS&&[390,1280].includes(width)){
    const dest=String(process.env.SCREENSHOTS);fs.mkdirSync(dest,{recursive:true});await page.screenshot({path:path.join(dest,`first-${width}.png`)});
   }
   await page.locator('#replay-workbench').waitFor();
   assert.match(await page.locator('#vessels').innerText(),/GREAT REPUBLIC.+northeast dock side.+193 m/s);
   assert.ok(await page.locator('.map-ship.type-cargo.size-large .ship-hull').first().isVisible());
   assert.equal(await page.locator('#dock-plot').evaluate(n=>n.classList.contains('has-shoreline')),true);
   await page.locator('#map-harbor').focus();await page.keyboard.press('Enter');
   assert.equal(await page.locator('#map-harbor').getAttribute('aria-pressed'),'true');
   assert.match(await page.locator('#replay-announcement').textContent(),/Harbor approach view/);
   await page.locator('#map-dock').click();
   const ship=page.locator('.map-ship').first();await ship.focus();await page.keyboard.press('Enter');
   assert.equal(await ship.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('.ship-select').first().getAttribute('aria-pressed'),'true');
   await page.locator('#example-other').focus();
   await page.keyboard.press('Enter');
   assert.match(await page.locator('#vessels').innerText(),/KAYE E BARKER.+southwest dock side/s);
   assert.match(await page.locator('#replay-announcement').textContent(),/KAYE E BARKER: Near the southwest dock side/);
   const val=await page.locator('#replay-time').inputValue();
   await page.locator('#replay-time').focus();
   await page.keyboard.press('ArrowRight');
   assert.equal(Number(await page.locator('#replay-time').inputValue()),Number(val)+1);
   await page.locator('#replay-day').selectOption('0');
   assert.match(await page.locator('#vessels').innerText(),/No qualifying report/);
   assert.match(await page.locator('#replay-announcement').textContent(),/No qualifying reports/);
   assert.equal(await page.locator('#example-other').isDisabled(),true);
   await page.locator('#replay-day').selectOption('1');
   assert.match(await page.locator('#vessels').innerText(),/GREAT REPUBLIC.+northeast dock side/s);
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
  await conflict.locator('#replay-workbench').waitFor();
  assert.match(await conflict.locator('#vessels').innerText(),/CONFLICT FIXTURE.+Conflicting latest reports.+position withheld/s);
  assert.equal(await conflict.locator('.map-ship').count(),0);
  assert.ok(await conflict.locator('#example-ore').isDisabled());
  const mapOutage=await browser.newPage();
  await mapOutage.route('**/shoreline.json',r=>r.fulfill({status:503,body:'unavailable'}));
  await mapOutage.route('**/assets/seaway-vessel-icons.js',r=>r.abort());
  await mapOutage.goto(url);
  await mapOutage.locator('#replay-workbench').waitFor();
  assert.match(await mapOutage.locator('#map-state').textContent(),/Shoreline unavailable/);
  assert.ok(await mapOutage.locator('.map-ship.type-unknown.size-unknown').first().isVisible());
  assert.match(await mapOutage.locator('#vessels').innerText(),/GREAT REPUBLIC/);
  const outage=await browser.newPage();
  await outage.route('**/replay-2025.json',r=>r.fulfill({status:503,body:'unavailable'}));
  await outage.goto(url);
  await outage.getByText('The recorded ship replay is unavailable.',{exact:false}).waitFor();
  assert.ok(await outage.getByRole('link',{name:/recent Marquette passages/}).isVisible());
  assert.ok(await outage.getByRole('link',{name:/Check city access/}).isVisible());
  assert.ok(await outage.locator('#replay-workbench').isHidden());
  const staticPage=await browser.newPage({javaScriptEnabled:false});
  await staticPage.goto(url);
  assert.ok(await staticPage.getByText('The ship replay requires JavaScript.',{exact:false}).isVisible());
  assert.ok(await staticPage.getByRole('link',{name:/Check city access/}).isVisible());
  console.log('Outage and no-JS source/park fallback passed');
 }finally{if(browser)await browser.close();app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
