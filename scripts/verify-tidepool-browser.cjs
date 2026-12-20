'use strict';
// Real gateway and browser, synthetic NOAA inputs, no external requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const handler = require('../api/fieldstate-live');
const { tideInput } = require('../tests/platform/window-cases.cjs');
const { nowMs, forecast, date } = tideInput();
const origin='http://tide.test';
const routePath='/tidepool-minus-tide-finder/';
const hour=3600000;
async function gateway(query,now,mode) {
  const res={setHeader(){},status(n){this.code=n;return this;},json(body){this.body=body;}};
  const original=global.fetch, clock=Date.now;
  try {
    Date.now=()=>now;
    global.fetch=async url=>{
      const q=new URL(url).searchParams;
      if(mode==='offline') throw Error('offline');
      const metadata={id:q.get('station')};
      const lows=forecast.predictions.map(p=>({...p}));
      if(mode==='gap'||mode==='later') lows.splice(12,1);
      const predictions=lows.concat(forecast.predictions.map(p=>({t:p.t.replace(date,'2026-06-22'),v:mode==='later'?p.v:'3'})));
      const data=mode==='missing'?[]:[{t:date+' 10:00',v:'0',q:'p',f:'0,0,0,0'}];
      return {ok:true,json:async()=>q.get('interval')==='h'?{predictions}:q.get('interval')==='hilo'?{predictions:[]}:{metadata,data}};
    };
    await handler({query},res);
    if (mode==='wrong') res.body.station='0000000';
    if (mode==='expired') res.body.expiresMs=now-1;
    return {status:res.code,json:res.body};
  } finally { global.fetch=original; Date.now=clock; }
}
async function check(browser,width) {
  const ctx=await browser.newContext({viewport:{width,height:860},timezoneId:'Asia/Tokyo',serviceWorkers:'block'});
  const page=await ctx.newPage();
  const errors=[];
  let calls=0,mode='normal',now=nowMs;
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4500);
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if (u.origin!==origin) return route.abort();
    if (u.pathname==='/api/fieldstate-live') {
      calls++;
      return route.fulfill(await gateway(Object.fromEntries(u.searchParams),now,mode));
    }
    if(u.pathname===routePath) return route.fulfill({path:'public'+routePath+'index.html'});
    if(['/assets/tidepool-exp.css','/assets/tidepool-app.js'].includes(u.pathname)) return route.fulfill({path:'public'+u.pathname});
    return route.abort();
  });
  await page.clock.install({time:now-1000});
  await page.clock.pauseAt(now);
  await page.goto(origin+routePath+'?spot=la-jolla-cove');
  const done=()=>page.waitForFunction(()=>!document.getElementById('tpRetry').hidden && !document.getElementById('tpRetry').hasAttribute('aria-busy'));
  const verdict=()=>page.locator('#tpVerdict').innerText();
  const retry=async kind=>{
    mode=kind;
    await page.locator('#tpRetry').press('Enter');
    await done();
  };
  await done();
  assert.match(await verdict(),/today\s+11:00 AM to 1:00 PM/);
  assert.match(await page.locator('#tpFacts').innerText(),/0.00 ft at 10:00 AM/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if (process.env.TIDE_SHOTS) await page.screenshot({path:process.env.TIDE_SHOTS+'/tides-'+width+'.png'});
  assert.equal(calls,1);
  await page.clock.fastForward(600001);
  now+=600001;
  assert.equal(await page.locator('#tpResult').isVisible(),false);
  assert.equal(calls,1);
  await retry('missing');
  assert.match(await page.locator('#tpFacts').innerText(),/Unavailable/);
  await retry('gap');
  assert.match(await verdict(),/incomplete/);
  await retry('later');
  assert.match(await verdict(),/tomorrow/);
  assert.match(await page.locator('#tpNote').innerText(),/incomplete/);
  for(const failure of ['wrong','expired','offline']) {
    await retry(failure);
    assert.equal(await page.locator('#tpResult').isVisible(),false);
    assert.equal(await page.locator('#tpSource').isVisible(),true);
  }
  await retry('normal');
  assert.match(await verdict(),/today/);
  const beforeEnd=nowMs+3*hour-30000;
  await page.clock.fastForward(beforeEnd-now);
  now=beforeEnd;
  await retry('normal');
  assert.match(await verdict(),/until/);
  await page.clock.fastForward(30000);
  now+=30000;
  assert.equal(await page.locator('#tpResult').isVisible(),false);
  await retry('normal');
  assert.match(await verdict(),/passed/);
  await page.locator('#tpSpot').focus();
  await page.keyboard.press('ArrowDown');
  await done();
  assert.match(await page.locator('#tpPlaceName').innerText(),/Acadia/);
  await page.goto(origin+routePath);
  await done();
  assert.equal(await page.locator('#tpSpot').inputValue(),'acadia-bar-island');
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log(width,'px passed, one initial fetch, no background polling');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined});
  try {
    for(const width of [360,390,768,1280]) await check(browser,width);
    const noJS=await browser.newPage({javaScriptEnabled:false});
    await noJS.route('**/*',r=>r.abort());
    await noJS.setContent(fs.readFileSync('public'+routePath+'index.html','utf8'));
    assert.ok(await noJS.locator('noscript a').isVisible());
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
