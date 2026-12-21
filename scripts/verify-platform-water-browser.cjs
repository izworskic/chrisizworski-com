'use strict';
// Offline only. Use a local Playwright installation from the repository root.
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { table } = require('../tests/platform/powell.cjs');
const { parsePowell } = require('../lib/fieldstate/powell-access');
const { evaluateReservoirRamps, RESERVOIRS } = require('../lib/fieldstate/reservoir-ramps');
const { evaluateRiverFloat, RIVERS } = require('../lib/fieldstate/river-float');
const now = Date.parse('2026-12-19T16:00:00Z');
const observedAt = new Date(now-60000).toISOString();
const origin = 'http://platform.test';
async function check(browser,width) {
  const ctx = await browser.newContext({viewport:{width,height:2050},serviceWorkers:'block'});
  try {
    const page = await ctx.newPage();
    const errors = [];
    const calls = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', e=>errors.push(e.message));
    let mode = 'normal';
    await ctx.route('**/*', route=>{
      const u = new URL(route.request().url());
      if (u.origin !== origin) return route.abort();
      if (u.pathname === '/api/fieldstate-live') {
        calls.push(u.search);
        const id = u.searchParams.get('id');
        if (id === 'huron-mi') {
          if (mode === 'zero') return route.fulfill({json:{status:'UNAVAILABLE',riverId:id,cfs:0,observedAt}});
          if (mode === 'offline') return route.abort();
          const r = RIVERS.find(x=>x.id===id);
          const json = evaluateRiverFloat(r,{cfs:220, cfs6hAgo:mode==='short'?null:160,observedAt,nowMs:now,alerts:[],dateStr:'2026-12-19'});
          return route.fulfill({json});
        }
        const lake = RESERVOIRS.find(r=>r.id===id);
        const json = evaluateReservoirRamps(lake, { elevationFt:id==='lake-powell'?3600:670, observedAt,
          boatDraft:u.searchParams.get('draft'), nowMs:now });
        if (u.searchParams.get('access')==='v1') {
          json.operator = parsePowell(mode==='source-down'?null:table(),now);
          if (mode==='level-down') return route.fulfill({status:502,json:{
            reservoirId:id, error:'No level', operator:json.operator, ramps:lake.ramps.map(({name,facility})=>({name,facility}))}});
        }
        return route.fulfill({json});
      }
      if (!/^\/(?:assets\/(?:boat-ramp|river-float)-(?:exp\.css|app\.js)|(?:boat-ramp-water-level-usability|river-tubing-float-conditions)\/)$/.test(u.pathname)) return route.abort();
      const file='public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
      return route.fulfill({body:fs.readFileSync(file),contentType:file.endsWith('js')?'application/javascript':file.endsWith('css')?'text/css':'text/html'});
    });
    const get = s=>page.locator(s);
    const text = s=>get(s).innerText();
    async function capture(name) {
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if (process.env.WATER_CAPTURE) await page.screenshot({path:process.env.WATER_CAPTURE+'/'+name+'-'+width+'.png',timeout:5000});
    }
    await page.clock.install({time:new Date(now)});
    await page.goto(origin+'/boat-ramp-water-level-usability/');
    await get('#brResult').waitFor();
    assert.match(calls[0],/access=v1/);
    assert.match(await text('#brVerdict'),/Choose your vessel/);
    await get('#brVessel').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    assert.match(await text('#brVerdict'),/Stateline Auxiliary/);
    await get('#brVessel').selectOption('paddle');
    assert.match(await text('#brVerdict'),/No confirmed match/);
    const aux = get('#brRamps tr').filter({hasText:'Stateline Auxiliary'});
    assert.match(await aux.innerText(),/Closed/);
    assert.equal(await get('#brRamps .br-st-open').count(),0);
    await capture('powell');
    await get('#brVessel').selectOption('houseboat');
    assert.match(await aux.innerText(),/own risk/);
    assert.equal(calls.length,1);
    await get('#brVessel').selectOption('motor');
    await page.clock.fastForward(4*3600000);
    assert.doesNotMatch(await text('#brVerdict'),/meets the depth/);
    await page.clock.setSystemTime(new Date('2026-12-21T07:00:00Z'));
    await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
    assert.match(await text('#brVerdict'),/Access unverified/);
    await page.clock.setSystemTime(new Date(now));
    mode='level-down';
    await get('#brRetry').click();
    await get('#brResult').waitFor();
    assert.match(await text('#brRamps'),/Closed/);
    assert.match(await text('#brMeta'),/unavailable/);
    mode='source-down';
    await get('#brRetry').click();
    await get('#brResult').waitFor();
    assert.match(await text('#brVerdict'),/Access unverified/);
    assert.match(await text('#brFacts'),/3600/);
    mode='normal';
    await get('#brRetry').click();
    await get('#brResult').waitFor();
    assert.match(await text('#brVerdict'),/Stateline Auxiliary/);
    await get('#brSpot').selectOption('lake-travis');
    await get('#brResult').waitFor();
    assert.doesNotMatch(calls.at(-1),/access=/);
    assert.ok(await get('#brPowell').isHidden());
    assert.match(await text('[data-br-draft="kayak"]'),/Kayak/);
    await page.goto(origin+'/boat-ramp-water-level-usability/');
    await get('#brResult').waitFor();
    assert.equal(await get('#brSpot').inputValue(),'lake-travis');
    mode='zero';
    await page.goto(origin+'/river-tubing-float-conditions/?river=huron-mi');
    await get('#rfRetry').waitFor();
    assert.match(calls.at(-1),/craft=tube&v=2.2/);
    assert.match(await text('#rfStatus'),/zero flow/);
    mode='short';
    await get('#rfRetry').click();
    await get('#rfResult').waitFor();
    assert.match(await text('#rfFacts'),/no comparable reading/);
    await capture('huron');
    mode='offline';
    await page.reload();
    await get('#rfRetry').waitFor();
    assert.match(await text('#rfStatus'),/unavailable/);
    mode='normal';
    await get('#rfRetry').click();
    await get('#rfResult').waitFor();
    assert.match(await text('#rfFacts'),/\+38%/);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'keyboard, classes, closure, age, outages, retry, saved lake, Huron zero, short and full history');
  } finally { await ctx.close(); }
}
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{channel:'chrome'});
  try { for(const width of [390,1280]) await check(browser,width); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
