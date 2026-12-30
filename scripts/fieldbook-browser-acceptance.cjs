'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pages,route}=require('./fieldbook-pages.cjs');
module.exports=async ({page,skiGuide,baseUrl,outDir,widths})=>{
  const ski=pages.find(p=>p.slug==='michigan-cross-country-skiing');
  const link=skiGuide.locator(`a[href="${route(ski)}"]`);
  if(!await link.isVisible())await skiGuide.locator('summary').click();
  await link.click();
  await page.waitForURL(new URL(route(ski),baseUrl).href);
  await page.locator('[data-actions]').waitFor({state:'visible',timeout:6000});
  const cols=page.locator('[data-scenario]');
  const answers=cols.locator('output');
  assert.match(await answers.nth(0).innerText(),/1 hr 45 min/);
  assert.match(await answers.nth(1).innerText(),/2 hr 50 min/);
  for(const width of widths){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`planner at ${width}`);
    if(width===390||width===1440)await page.screenshot({path:path.join(outDir,`xc-planner-${width}.png`),fullPage:true});
  }
  await page.locator('[data-restart]').click();
  assert.ok((await answers.allInnerTexts()).every(s=>s.startsWith('Enter ')));
  const inputs=cols.first().locator('input');
  for(const [n,v] of ['6','3','15'].entries())await inputs.nth(n).fill(v);
  assert.match(await answers.first().innerText(),/2 hr 15 min/);
  assert.match(await answers.last().innerText(),/^Enter /);
  assert.equal(await page.locator('[data-example]').isVisible(),false);
  await page.locator('[data-restore]').click();
  await page.locator('[data-no]').click();
  assert.equal(await inputs.first().inputValue(),'6');
  await page.locator('[data-restore]').click();
  await page.locator('[data-yes]').click();
  assert.match(await answers.nth(0).innerText(),/1 hr 45 min/);
  await inputs.first().fill('5');
  assert.equal(await page.locator('[data-mixed]').isVisible(),true);
  await page.locator('[data-check]').first().check();
  assert.match(await page.locator('[data-progress]').innerText(),/1 of 3/);
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('[data-print]').isVisible(),false);
  assert.equal(await answers.first().isVisible(),true);
  await page.emulateMedia({media:'screen'});
  await page.setViewportSize({width:360,height:800});
  for(const p of pages){
    const res=await page.goto(new URL(route(p),baseUrl).href,{waitUntil:'domcontentloaded'});
    assert.equal(res.status(),200,p.slug);
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://chrisizworski.com'+route(p));
    assert.equal(await page.locator('[data-actions]').isVisible(),true,p.slug);
    assert.equal(await answers.count(),2,p.slug);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.slug);
    const before=await answers.last().innerText();
    await inputs.first().fill('');
    assert.match(await answers.first().innerText(),/^Enter /);
    assert.equal(await answers.last().innerText(),before,p.slug);
  }
  return {tested:pages.length,comparison:route(ski),mobileWidth:360,printLayout:true};
};
