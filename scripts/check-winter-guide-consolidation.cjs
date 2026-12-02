'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const out='artifacts/winter-guide-consolidation';fs.mkdirSync(out,{recursive:true});
const old='http://127.0.0.1:4174/michigan-winter-weekends/';
const url='http://127.0.0.1:4173/michigan-winter-weekends/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const evidence=[];
 try{
  for(const width of [390,1366]){
   const c=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   await c.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
   const p=await c.newPage();
   await p.goto(old,{waitUntil:'domcontentloaded'});
   assert.equal(await p.locator('.wf-story').count(),12);
   assert.equal(await p.locator('#early-snow,#winter-activities').count(),0);
   await p.screenshot({path:out+'/before-'+width+'.png'});
   await p.goto(url,{waitUntil:'domcontentloaded'});
   assert.equal(await p.locator('.wf-story').count(),12);
   assert.equal(await p.locator('.wkd-consolidated-entry').count(),30);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.screenshot({path:out+'/after-'+width+'.png'});
   await p.locator('.wkd-hero-actions a[href="#early-snow"]').click();
   assert.equal(new URL(p.url()).hash,'#early-snow');
   const early=p.locator('#early-snow details').nth(2);
   await early.locator('summary').focus();await p.keyboard.press('Enter');
   assert.ok(await early.evaluate(e=>e.open));assert.ok(await p.locator('#early-snow-11').isVisible());
   await p.screenshot({path:out+'/early-snow-'+width+'.png'});
   await p.locator('.wkd-hero-actions a[href="#winter-activities"]').click();
   const winter=p.locator('#winter-activities details').nth(3);
   await winter.locator('summary').click();assert.ok(await p.locator('#winter-activity-12').isVisible());
   await p.screenshot({path:out+'/activities-'+width+'.png'});
   await p.locator('#wkd-desk-kind').selectOption('town');
   await p.locator('#wkd-desk-region').selectOption('south');
   await p.locator('#wkd-desk-when').selectOption('all');
   await p.locator('#wkd-desk-form button[type="submit"]').click();
   assert.ok(await p.locator('#wkd-desk-results a[href="#winter-activities"]').count());
   assert.ok(await p.locator('#wkd-desk-results a[href="#stop-12"]').count());
   assert.ok(await p.locator('#wf-map').evaluate(el=>el.querySelectorAll('.leaflet-marker-icon').length>0));
   evidence.push({width,before:{baseTowns:12,consolidatedChoices:0},after:{baseTowns:12,consolidatedChoices:30},keyboard:true,deskPreserved:true,mapInitialized:true});
   await c.close();
  }
  const c=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await c.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  const p=await c.newPage();await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.locator('.wkd-hero-actions a[href="#winter-activities"]').click();
  await p.locator('#winter-activities details').last().locator('summary').click();
  assert.ok(await p.locator('#winter-activity-18').isVisible());
  assert.equal(await p.locator('.wf-story').count(),12);await c.close();
  fs.writeFileSync(out+'/results.json',JSON.stringify({evidence,noJS:true,externalSources:'blocked for offline behavioral test; not live source certification'},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
