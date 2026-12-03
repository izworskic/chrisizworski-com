'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const out='artifacts/winter-guide-consolidation';fs.mkdirSync(out,{recursive:true});
const old='http://127.0.0.1:4174/michigan-winter-weekends/',url='http://127.0.0.1:4173/michigan-winter-weekends/';
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});const results=[];
try{
for(const width of [360,390,768,1440]){
const c=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
await c.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
const p=await c.newPage();await p.goto(old,{waitUntil:'domcontentloaded'});await p.screenshot({path:out+'/before-'+width+'.png'});
const oldForms=await p.locator('#wkd-desk-form').count();assert.equal(oldForms,1);
await p.goto(url,{waitUntil:'domcontentloaded'});
assert.equal(await p.locator('.wf-story').count(),12);assert.equal(await p.locator('.wf-story:visible').count(),1);assert.equal(await p.locator('.wkd-consolidated-entry').count(),30);
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
assert.ok(await p.locator('.ed-cta').evaluate(el=>el.getBoundingClientRect().bottom<850));
await p.locator('.ed-cover .wf-photo[data-media-status="fallback"]').waitFor();await p.screenshot({path:out+'/after-'+width+'.png'});
assert.equal(await p.locator('#ed-interest').count(),1);assert.equal(await p.locator('#wkd-desk-form,.wkd-doors,.wkd-blueprint,.wkd-ledger').count(),0);
// One URL denotes one destination: an unfragmented entry always restores the default.
await p.locator('#stop-1').waitFor({state:'visible'});assert.equal(new URL(p.url()).hash,'');
await p.locator('.ed-base-list a[href="#stop-2"]').click();await p.locator('#stop-2').waitFor({state:'visible'});assert.equal(new URL(p.url()).hash,'#stop-2');
await p.goBack();assert.equal(p.url(),url);await p.locator('#stop-1').waitFor({state:'visible'});assert.ok(!(await p.locator('#stop-2').isVisible()));
assert.equal(await p.locator('.ed-base-list a[aria-current="true"]').getAttribute('href'),'#stop-1');
await p.goForward();await p.locator('#stop-2').waitFor({state:'visible'});assert.equal(new URL(p.url()).hash,'#stop-2');
await p.goBack();await p.locator('#stop-1').waitFor({state:'visible'});assert.equal(p.url(),url);
await p.reload({waitUntil:'domcontentloaded'});await p.locator('#stop-1').waitFor({state:'visible'});
await p.locator('.ed-cta').click();
await p.locator('#ed-interest').selectOption('ice');assert.equal(await p.locator('.ed-base-list li:visible').count(),3);assert.ok(await p.locator('#ed-interest-plan').isVisible());
await p.locator('.ed-base-list a[href="#stop-2"]').click();assert.ok(await p.locator('#stop-2').isVisible());assert.equal(new URL(p.url()).hash,'#stop-2');
await p.screenshot({path:out+'/destination-'+width+'.png'});
await p.locator('#ed-interest').selectOption('ships');assert.equal(await p.locator('.ed-base-list li:visible').count(),4);assert.ok(await p.locator('#stop-6').isVisible());assert.equal(new URL(p.url()).hash,'#stop-6');assert.equal(new URL(p.url()).searchParams.get('interest'),'ships');
await p.reload({waitUntil:'domcontentloaded'});assert.ok(await p.locator('#stop-6').isVisible());assert.equal(await p.locator('#ed-interest').inputValue(),'ships');
await p.goBack();assert.ok(await p.locator('#stop-2').isVisible());assert.equal(await p.locator('#ed-interest').inputValue(),'ice');
await p.goForward();assert.ok(await p.locator('#stop-6').isVisible());assert.equal(await p.locator('#ed-interest').inputValue(),'ships');
await p.locator('#ed-interest').selectOption('ice');assert.ok(await p.locator('#stop-1').isVisible());
await p.locator('.ed-base-list a[href="#stop-2"]').focus();await p.keyboard.press('Enter');assert.ok(await p.locator('#stop-2').isVisible());
assert.equal(await p.locator('#stop-2 h3').evaluate(el=>el===document.activeElement),true);
await p.locator('#ed-map-disclosure summary').click();await p.waitForFunction(()=>document.querySelectorAll('.leaflet-marker-icon').length===3,{},{timeout:10000});assert.equal(await p.locator('.leaflet-marker-icon').count(),3);
await p.locator('.ed-chapter-nav a[href="#winter-activities"]').click();await p.locator('#winter-activity-6').evaluate(el=>{el.closest('details').open=true;});
await p.locator('#winter-activity-6 a[href="#stop-9"]').click();assert.ok(await p.locator('#stop-9').isVisible());assert.equal(await p.locator('#ed-interest').inputValue(),'all');
await p.goto(url+'#early-snow-11',{waitUntil:'domcontentloaded'});assert.ok(await p.locator('#early-snow-11').isVisible());
results.push({width,before:{forms:oldForms},after:{forms:0,primaryFilters:1,visibleProfiles:1,totalProfiles:12,activities:30},keyboard:true,mapPins:true,failedMediaFallback:true});await c.close();
}
const c=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});const p=await c.newPage();await c.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());await p.goto(url,{waitUntil:'domcontentloaded'});assert.equal(await p.locator('.wf-story:visible').count(),12);await p.locator('.ed-chapter-nav a[href="#winter-activities"]').click();await p.locator('#winter-activities details').last().locator('summary').click();assert.ok(await p.locator('#winter-activity-18').isVisible());await c.close();
fs.writeFileSync(out+'/results.json',JSON.stringify({results,noJS:true,externalSources:'blocked for resilience evidence; no live media certification'},null,2));
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
