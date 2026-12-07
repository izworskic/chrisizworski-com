'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const out='artifacts/winter-freighter-guide-visitor-first';
fs.mkdirSync(out,{recursive:true});
const after='http://127.0.0.1:4173/great-lakes-winter-freighter-guide/';
const before='http://127.0.0.1:4174/great-lakes-winter-freighter-guide/';
async function until(fn,label){for(let i=0;i<40;i++){if(await fn())return;await new Promise(r=>setTimeout(r,100));}throw Error(label);}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const results=[];
 try{
  for(const width of [390,1366]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   // Deliberately offline external resources, not a live-source certification.
   await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
   const p=await context.newPage();
   await p.goto(before,{waitUntil:'domcontentloaded'});
   const oldDistance=await p.locator('#explore').evaluate(e=>e.getBoundingClientRect().top+scrollY);
   await p.screenshot({path:out+'/before-'+width+'.png'});
   await p.goto(after,{waitUntil:'domcontentloaded'});
   const newDistance=await p.locator('#explore').evaluate(e=>e.getBoundingClientRect().top+scrollY);
   assert.ok(newDistance<oldDistance,'harbor selection is earlier');
   assert.equal(await p.locator('.wf-story:visible').count(),12);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow');
   await p.screenshot({path:out+'/after-'+width+'.png'});
   await p.locator('.wfg-start a[href="#stop-5"]').click();
   assert.equal(new URL(p.url()).hash,'#stop-5');
   assert.ok(await p.locator('#stop-5').isVisible());
   await p.locator('#wf-region').selectOption('superior-soo');
   assert.equal(await p.locator('.wf-story:visible').count(),4);
   await until(()=>p.locator('.leaflet-marker-icon').count().then(n=>n===4),'four filtered markers');
   await p.locator('#wf-fit-matches').click();
   await p.locator('#wf-map').scrollIntoViewIfNeeded();
   await until(()=>p.locator('#wf-map').evaluate(el=>{
     const bounds=el.getBoundingClientRect();
     return [...el.querySelectorAll('.leaflet-marker-icon')].every(m=>{
       const r=m.getBoundingClientRect(),x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
       return x>=bounds.left&&x<=bounds.right&&y>=bounds.top&&y<=bounds.bottom;
     });
   }),'all visible pins fit').catch(async error=>{
     console.error(JSON.stringify(await p.locator('#wf-map').evaluate(el=>({map:el.getBoundingClientRect().toJSON(),pins:[...el.querySelectorAll('.leaflet-marker-icon')].map(m=>({title:m.title,rect:m.getBoundingClientRect().toJSON(),transform:m.style.transform})),client:[el.clientWidth,el.clientHeight]}))));
     await p.screenshot({path:out+'/map-fit-failure-'+width+'.png'});throw error;
   });
   await p.screenshot({path:out+'/filtered-map-'+width+'.png'});
   await p.locator('.wfg-start a[href="#stop-5"]').click();
   assert.equal(await p.locator('.wf-story:visible').count(),12,'same-fragment hidden card resets');
   await p.locator('#wf-region').selectOption('erie-welland');
   assert.equal(await p.locator('.wf-story:visible').count(),2);
   await p.locator('#wf-region').selectOption('superior-soo');
   assert.equal(await p.locator('.wf-story:visible').count(),4);
   await p.locator('.wf-chip[data-tag="museum"]').click();
   await p.locator('#wf-region').selectOption('erie-welland');
   await p.locator('#wf-effort').selectOption('moderate');
   assert.equal(await p.locator('.wf-story:visible').count(),0);
   assert.ok(await p.locator('#wf-empty').isVisible());
   assert.ok(await p.locator('#wf-fit-matches').isDisabled());
   await p.locator('#wf-show-all').click();
   assert.equal(await p.locator('.wf-story:visible').count(),12);
   const door=p.locator('[data-door-select="layup"]');
   await door.focus();await p.keyboard.press('Enter');
   assert.ok(await p.locator('#explore h2').evaluate(el=>document.activeElement===el),'keyboard focus returns to explorer');
   await p.keyboard.press('Tab');
   assert.ok(await p.locator('#explore').evaluate(el=>el.contains(document.activeElement)),'next Tab remains in explorer');
   assert.equal(await p.locator('.wf-story:visible').count(),7);
   results.push({width,oldDistance,newDistance,filteredMap:true,deepLink:true,emptyReset:true,keyboardDoor:true});
   await context.close();
  }
  const c=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await c.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  const p=await c.newPage();await p.goto(after,{waitUntil:'domcontentloaded'});
  assert.equal(await p.locator('.wf-story:visible').count(),12);
  await p.locator('.wfg-start a[href="#stop-2"]').click();assert.equal(new URL(p.url()).hash,'#stop-2');
  assert.ok(await p.locator('#stop-2').isVisible());await c.close();
  fs.writeFileSync(out+'/results.json',JSON.stringify({results,noJS:true,scope:'external resources blocked; not actual live imagery/tile certification'},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
