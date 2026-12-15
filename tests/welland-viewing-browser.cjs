'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve('public'),out='artifacts/welland-viewing';
fs.mkdirSync(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 let f=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
 if(!f.startsWith(root+path.sep))return res.writeHead(403).end();
 try{if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')}catch{}
 fs.readFile(f,(e,b)=>{if(e)return res.writeHead(404).end();res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(b)});
});
const T=Date.parse('2026-11-25T15:00:00Z'),iso=t=>new Date(t).toISOString();
const lock3={lat:43.155230,lon:-79.193058},lock7={lat:43.123446,lon:-79.193895},lock8={lat:42.899122,lon:-79.246166};
const overlap={lat:(lock3.lat+lock7.lat)/2,lon:(lock3.lon+lock7.lon)/2};
const ship=(id,point,now,age=2*60000,type=70)=>({mmsi:String(366000000+id),name:'FIXTURE '+id,...point,seen:iso(now-age),shipType:type,speedKnots:3,course:180,destination:null,source:'QA fixture'});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 try{
 for(const width of [360,390,768,1280,1440]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  let mode='single',now=T;
  await page.clock.install({time:new Date(T)});
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.pathname==='/api/welland-canal'){
    if(mode==='failed')return route.fulfill({status:503,contentType:'application/json',body:'{}'});
    let vessels=mode==='single'?[ship(1,lock7,now)]:mode==='multiple'?[ship(1,lock3,now),ship(2,lock8,now,120000,80)]:mode==='overlap'?[ship(3,overlap,now)]:mode==='expiry'?[ship(4,lock7,now,14*60000+59000)]:mode==='other'?[ship(5,lock7,now,120000,37)]:[];
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,checkedAt:iso(now),vessels,attribution:[{credit:'QA fixture only'}]})});
   }
   if(u.hostname==='127.0.0.1')return route.continue();
   return route.abort();
  });
  const answer=page.locator('#shoreComparisonAnswer'),choice=page.locator('#shoreComparisonChoose');
  const expect=async(re)=>{await page.waitForFunction(({source,flags})=>new RegExp(source,flags).test(document.getElementById('shoreComparisonAnswer').textContent),{source:re.source,flags:re.flags});};
  const refresh=async(next)=>{mode=next;now=await page.evaluate(()=>Date.now());await page.locator('#refreshShips').click();await page.waitForFunction(()=>!document.getElementById('refreshShips').disabled);};
  await page.goto(base+'/welland-canal/',{waitUntil:'domcontentloaded'});
  await expect(/Lock 7 is the only/);
  assert.equal(await choice.innerText(),'Compare Lock 7');
  await page.locator('#shoreComparison').screenshot({path:out+'/single-'+width+'.png'});
  // Verify the result in the viewport. A matching URL alone can still leave the map off screen.
  const jumpToMap=async selector=>{
   await page.locator(selector).focus();
   await page.keyboard.press('Enter');
   await page.waitForFunction(()=>{
    const rect=document.getElementById('shipMap').getBoundingClientRect();
    return location.hash==='#canal-map' && document.activeElement.id==='canal-map' &&
      rect.top>=0 && rect.top+Math.min(rect.height,innerHeight/2)<=innerHeight;
   },null,{timeout:5000});
  };
  await jumpToMap('.hero a.primary');
  // Reproduce the production failure after a browser restores the old
  // offset despite assigning the correct fragment and keyboard focus.
  if(width===390||width===1280){
   const restorePreviousOffset=()=>page.evaluate(()=>{
    const picker=document.getElementById('canal-map');
    picker.blur();
    picker.focus({preventScroll:true});
    window.scrollTo({top:document.body.scrollHeight,behavior:'instant'});
    return document.activeElement===picker&&picker.getBoundingClientRect().bottom<0;
   });
   assert.equal(await restorePreviousOffset(),true);
   await page.clock.runFor(1100);
   assert.ok(await page.evaluate(()=>{
    const map=document.getElementById('shipMap').getBoundingClientRect();
    return document.activeElement.id==='canal-map'&&map.top>=0&&map.top+300<=innerHeight;
   }),'restore the requested map after scroll restoration');
   assert.equal(await restorePreviousOffset(),true);
   await page.keyboard.press('Home');
   await page.waitForFunction(()=>scrollY===0,null,{polling:25,timeout:2500});
   await page.clock.runFor(1100);
   assert.ok(await page.evaluate(()=>scrollY===0),'never pull back a visitor who chose to scroll away');
   await jumpToMap('.hero a.primary');
  }
  await page.screenshot({path:out+'/map-landing-'+width+'.png'});
  await choice.focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('[data-spot="7"]').getAttribute('aria-pressed'),'true');
  assert.equal(await choice.isHidden(),true);
  await jumpToMap('.lock-section__return');
  assert.equal(await page.locator('[data-spot="7"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-spot="3"]').click();
  assert.equal(await choice.innerText(),'Compare Lock 7');
  await refresh('multiple');await expect(/Lock 3, Lock 8/);
  assert.match(await answer.innerText(),/No basis to favor/);assert.equal(await choice.isHidden(),true);
  await refresh('overlap');await expect(/shared between overlapping/);
  assert.match(await answer.innerText(),/Lock 3, Lock 7/);
  await page.locator('#shoreComparison').screenshot({path:out+'/overlap-'+width+'.png'});
  await refresh('other');await expect(/No qualifying cargo or tanker reports/);
  assert.match(await answer.innerText(),/does not mean the canal is empty/);
  await refresh('failed');await expect(/fresh comparison is unavailable/);assert.equal(await choice.isHidden(),true);
  await refresh('expiry');await expect(/Lock 7 is the only/);
  await page.clock.fastForward(16000);await expect(/No qualifying cargo or tanker reports/);
  assert.equal(await choice.isHidden(),true);
  await refresh('single');await expect(/Lock 7 is the only/);
  assert.equal(await page.locator('[data-spot="3"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'overflow '+width);
  assert.deepEqual(errors,[],'page errors '+width);
  await context.close();
 }
 // Exercise one continuous visitor session, including a different device
 // timezone, refresh, storage, a direct link and a failed service.
 for(const width of [320,390,768,1366]){
  const context=await browser.newContext({viewport:{width,height:width<500?844:910},reducedMotion:'reduce',timezoneId:'America/Los_Angeles'});
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  let now=T,mode='recent';
  await page.clock.setFixedTime(new Date(now));
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.pathname==='/api/welland-canal'){
    if(mode==='failed')return route.fulfill({status:503,body:'{}'});
    const ships=[ship(1,{...lock3,lat:lock3.lat+(now===T ? .013 : .004)},now),
     ship(2,lock8,now),ship(3,lock7,now),ship(4,lock8,now)];
    return route.fulfill({json:{ok:true,checkedAt:iso(mode==='stale'?now-300001:now),vessels:mode==='empty'?[]:ships}});
   }
   if(mode==='offline'&&u.pathname.endsWith('/leaflet.js'))return route.abort();
   if(u.hostname==='127.0.0.1')return route.continue();
   return route.abort();
  });
  const get=sel=>page.locator(sel),open=async(suffix='')=>{
   await page.goto(base+'/welland-canal/'+suffix);
   await get('.wc-ship').first().waitFor();
  };
  const select=id=>get('#lockRail button[data-lock="'+id+'"]').click();
  const refresh=async next=>{
   mode=next;
   await get('#refreshShips').click();
   await page.waitForFunction(()=>!document.getElementById('refreshShips').disabled);
  };
  const capture=name=>page.screenshot({path:out+'/'+name+'-'+width+'.png'});
  const bounded=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow '+width);
  await open();
  await bounded();
  await page.evaluate(()=>document.fonts.ready);
  const layout=await page.evaluate(()=>{
   const top=s=>Math.round(document.querySelector(s).getBoundingClientRect().top);
   return {report:top('.wc-ship'),map:top('#shipMap'),locks:[...document.querySelectorAll('#lockRail button')].every(b=>{
    const r=b.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth && r.height>=44;
   })};
  });
  assert.ok(layout.map<(width<500?760:910) && layout.report<(width<500?580:800) && layout.locks,JSON.stringify({width,layout}));
  assert.equal(await get('.welland-ship-marker').count(),4);
  await capture('arrival');
  if(width<900){
   await get('#showReports').click();
   assert.equal(await get('.wc-ship').count(),4);
  }
  await get('#canalSearch').fill('366000001');
  assert.equal(await get('.wc-ship').count(),1);
  await get('.wc-ship').click();
  assert.match(await get('#vesselSpotlightTitle').innerText(),/FIXTURE 1/);
  assert.equal(await get('.welland-ship-marker.is-selected').count(),1);
  await get('#watch-selected').click();
  assert.equal(await get('#watch-selected').getAttribute('aria-pressed'),'true');
  await bounded();
  await capture('ship');
  await get('#planSelected').click();
  assert.equal(await get('[data-placement="welland-visit"]').getAttribute('href'),'https://www.seaway-greatlakes.com/vessel-transit');
  assert.match(await get('#visitCheck').innerText(),/Next Location.*nearby wall/);
  assert.equal(await get('#visitLock').inputValue(),'3');
  assert.equal(await get('#visitEta').inputValue(),'');
  assert.match(await get('#planShip').innerText(),/FIXTURE 1/);
  const check=async(time,expected)=>{
   await get('#visitEta').fill(time);
   await get('#visitForm button').click();
   assert.match(await get('#visitResult').innerText(),expected);
  };
  await check('10:10',/20 min after/);
  await check('13:00',/departure between.*11:30 AM.*12:30 PM/);
  await check('11:05',/fits your visit/);
  await get('#visitCheck').evaluate(e=>e.scrollIntoView());
  await bounded();
  await capture('visit');
  await get('#visitLock').selectOption('7');
  assert.equal(await get('#visitResult').textContent(),'');
  assert.equal(await get('#visitEta').inputValue(),'');
  assert.equal(await get('[data-spot="7"]').getAttribute('aria-pressed'),'true');
  assert.equal(await get('#planShip').isVisible(),true);
  assert.match(await get('#planShip').innerText(),/FIXTURE 1/);
  await select('3');
  await get('#pinLock').click();
  await open();
  assert.equal(await get('#visitLock').inputValue(),'3');
  assert.equal(await get('#fleet-list li').count(),1);
  await get('#savedOnly').click();
  assert.equal(await get('.wc-ship').count(),1);
  assert.match(await get('.wc-ship').innerText(),/FIXTURE 1/);
  now+=3*60000;await page.clock.setFixedTime(new Date(now));
  await refresh('recent');
  assert.match(await get('.wc-ship').innerText(),/1.0 km closer to Lock 3/);
  await get('#canal-map').evaluate(e=>e.scrollIntoView());
  await capture('return');
  await open('?lock=8');
  assert.equal(await get('#visitLock').inputValue(),'8');
  await get('#savedOnly').click();
  assert.equal(await get('.wc-ship').count(),0);
  await get('.wc-reset').click();
  await get('.wc-ship').first().click();
  await refresh('stale');
  assert.equal(await get('#vesselSpotlight').isHidden(),true);
  assert.equal(await get('.welland-ship-marker').count(),0);
  assert.match(await get('#trafficBriefState').innerText(),/unavailable/);
  await refresh('empty');
  assert.match(await get('#trafficBriefRows').innerText(),/doesn’t mean the canal is empty/);
  await refresh('failed');
  await page.evaluate(()=>window.scrollTo(0,0));
  await capture('unavailable');
  await refresh('recent');
  assert.ok(await get('.wc-ship').count()>0);
  if(width===390){
   mode='offline';
   await context.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage disabled');}}));
   now=Date.parse('2027-01-25T15:00Z');await page.clock.setFixedTime(new Date(now));
   await open('?lock=3');
   assert.equal(await get('#mapFallback').isVisible(),true);
   await get('#pinLock').click();
   assert.match(await get('#lockSaved').innerText(),/storage is unavailable/);
   await get('.wc-ship').first().click();
   assert.equal(await get('#vesselSpotlight').isVisible(),true);
   await check('11:00',/outside the regular transit season/);
   await page.evaluate(()=>document.querySelector('#seawaySeasonData').textContent='{}');
   await check('11:45',/season could not be checked/);
  }
  assert.deepEqual(errors,[]);
  await context.close();
 }
 const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:900}}),page=await context.newPage();
 await page.goto(base+'/welland-canal/',{waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('#shoreComparison').isHidden(),true);
 await page.locator('.hero a.primary').click();
 assert.equal(await page.locator('#canal-map a[href="#ship-schedule"]').isVisible(),true);
 assert.equal(await page.locator('#canal-map a[href="#watch-spots"]').isVisible(),true);
 for(const id of ['3','7','8']){const link=page.locator('[data-shore-spot-google="'+id+'"]');assert.equal(await link.isVisible(),true);assert.match(await link.getAttribute('href'),/google\.com\/maps\/search/);}
 await context.close();
 console.log('Welland viewing comparison fixture browser acceptance complete. External tiles, live AIS and public deployment not tested.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
