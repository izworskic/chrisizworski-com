// Replay reported movement without any live AIS calls, tracking or external embeds.
// Run with CHROME_PATH or a Playwright Chromium installation.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const index = process.argv.indexOf('--source-root');
const proof = index !== -1;
const root = path.resolve(proof ? process.argv[index+1] : '.', 'public');
const now = Date.parse('2026-12-17T15:00:00Z');
const seen = minutes=>new Date(now-minutes*60000).toISOString();
const ship = {mmsi:'366101001',name:'TEST RIVER SHIP',shipType:70,source:'aishub',lat:43.6085,
  lon:-83.8835,speedKnots:4,course:230,seen:seen(1)};
const feed = vessels=>({site:'saginaw',data:{ok:true,displayPolicy:'authorized-ship-watch-v1',
  checkedAt:seen(0),attribution:[{source:'aishub',credit:'Synthetic fixture'}],vessels}});
const cases = [];
const record = (id,passed,observed)=>cases.push({id,passed,observed});
async function check(browser,width){
  const page=await browser.newPage({viewport:{width,height:860},timezoneId:'America/Los_Angeles',reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.clock.install({time:new Date(now-1000)});
  await page.clock.pauseAt(new Date(now));
  const emit=detail=>page.evaluate(detail=>document.dispatchEvent(new CustomEvent('shipwatch:update',{detail})),detail);
  const park=id=>page.evaluate(id=>{
    const select=document.getElementById('passage-park');
    select.value=id; select.dispatchEvent(new Event('change'));
  },id);
  await page.route('**/*',req=>{
    const u=new URL(req.request().url());
    if(u.hostname!=='river.test')return req.abort();
    if(u.pathname==='/api/freighter-ais')return req.fulfill({json:feed([ship]).data});
    const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return req.abort();
    return req.fulfill({path:file});
  });
  await page.goto('https://river.test/saginaw-river-ship-watch/',{waitUntil:'load'});
  if(proof){
    const geometry=JSON.parse(fs.readFileSync(path.join(root,'saginaw-river-ship-watch/corridor.json')));
    await page.evaluate(detail=>document.dispatchEvent(new CustomEvent('saginaw:geometry',{detail})),geometry);
    await emit(feed([ship]));
  }
  const card=page.locator('#passage-vessels'), time=page.locator('.watch-clock'), control=page.locator('#watch-travel');
  await page.locator('.passage-card').first().waitFor();
  const present=await time.isVisible();
  const clock=present?await time.innerText():'No time given for the park.';
  record('window',/10:05 AM EST.*10:15 AM EST/.test(clock),clock);
  if(present)await control.fill('30');
  const advice=present?await page.innerText('#watch-plan'):'No travel decision available.';
  record('travel',/miss this window/.test(advice),advice);
  await park('smith');
  record('reverse',/behind the reported course/i.test(await card.innerText())&&!await time.isVisible(),await card.innerText());
  await park('wenonah');
  await emit({...feed([ship]),failed:true});
  record('failure',!await time.isVisible()&&!await page.locator('.passage-card').count(),await card.innerText());
  if(!proof){
    await emit(feed([ship]));
    assert.equal(await control.inputValue(),'');
    await control.fill('3');
    assert.match(await page.innerText('#watch-plan'),/10:02 AM EST/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.ok(await time.evaluate(el=>el.getBoundingClientRect().bottom<=860),'watch time visible on first screen');
    await control.fill('10');
    assert.match(await page.innerText('#watch-plan'),/part of the window/);
    await control.fill('-1');
    assert.match(await page.innerText('#watch-plan'),/whole minutes/);
    await control.fill('0');
    assert.match(await page.innerText('#watch-plan'),/You’re here/);
    await emit(feed([{...ship,seen:seen(.5),speedKnots:0}]));
    assert.equal(await time.count(),0);
    assert.match(await page.innerText('#window-report'),/no movement/);
    await emit(feed([]));
    await emit(feed([{...ship,course:50}]));
    assert.equal(await time.count(),0);
    await park('smith');
    assert.match(await time.innerText(),/10:20 AM EST.*10:35 AM EST/);
    for(const id of ['window-directions','passage-spot-map']){
      const link=page.locator('#'+id);
      assert.equal(await link.innerText(),'View in Google Maps');
      const url=new URL(await link.getAttribute('href'));
      assert.equal(url.origin+url.pathname,'https://www.google.com/maps/search/');
      assert.equal(url.searchParams.get('query'),'Smith Park Boat Launch, Essexville, Michigan');
    }
    await emit({...feed([ship]),blocked:true});
    assert.equal(await time.count(),0);
    await emit(feed([{...ship,lat:43.86,lon:-83.62,destination:'BAY CITY MI'}]));
    assert.match(await page.innerText('#window-report'),/Still in the bay/);
    assert.equal(await time.count(),0);
    await park('wenonah');
    await emit(feed([ship]));
    await control.fill('3');
    await page.clock.fastForward(3*60000);
    assert.match(await page.innerText('#watch-plan'),/part of the window/);
    await page.clock.fastForward(60000);
    assert.equal(await time.count(),0,'same cached ship fix cannot extend the watch');
    assert.equal(await page.locator('.card-window').count(),0);
    assert.equal(await page.innerText('#watch-plan'),'');
    assert.equal(await control.isVisible(),false);
    assert.ok(cases.every(c=>c.passed),JSON.stringify(cases.filter(c=>!c.passed)));
  }
  assert.deepEqual(errors,[]);
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
  try { for(const width of proof?[390]:[360,390,768,1280,1440])await check(browser,width); }
  finally { await browser.close(); }
  console.log(proof?JSON.stringify({cases}):'Saginaw movement and visitor decisions passed at five widths.');
})().catch(err=>{console.error(err);process.exitCode=1;});
