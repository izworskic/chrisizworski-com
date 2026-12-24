'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const base=process.env.SKI_SNOW_BASE_URL||'http://127.0.0.1:4180';
const widths=[360,390,768,1440];
const targets=[
 {key:'hub',path:'/michigan-ski-hills/',count:18},
 {key:'boyne',path:'/michigan-ski-hills/boyne-mountain/',count:1},
 {key:'nubs',path:'/michigan-ski-hills/nubs-nob/',count:1}
];
const fixtures=[{key:'go',grade:'GO'},{key:'warm-rain',grade:'NO-GO'},{key:'stale',grade:'CAUTION'},{key:'missing',grade:'UNVERIFIED'},{key:'timeout',grade:'UNVERIFIED'},{key:'positive-adverse',grade:'NO-GO'},{key:'unknown-adverse',grade:'NO-GO'}];
const output=path.resolve('artifacts/web-quality/michigan-ski-snow-verdict');
fs.mkdirSync(output,{recursive:true});
const results=[];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const target of targets){
   for(const width of widths){
    for(const mode of [{key:'live',fixture:null},...fixtures.map(x=>({key:x.key,fixture:x.key,grade:x.grade}))]){
     const page=await browser.newPage({viewport:{width,height:920},deviceScaleFactor:1});
     const pageErrors=[];
     page.on('pageerror',error=>pageErrors.push(String(error.message||error)));
     await page.route('**/api/michigan-ski',route=>route.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"resorts":[]}'}));
     const url=base+target.path+(mode.fixture?'?snowFixture='+mode.fixture:'');
     await page.goto(url,{waitUntil:'domcontentloaded',timeout:120000});
     await page.waitForFunction(()=>document.querySelectorAll('.ski-snow-card').length>0,null,{timeout:120000});
     await page.waitForFunction(expected=>document.querySelectorAll('.ski-snow-card').length===expected,target.count,{timeout:30000});
     const cards=page.locator('.ski-snow-card');
     const count=await cards.count();
     assert.equal(count,target.count,target.key+' '+width+' '+mode.key+' card count');
     const firstGradeBox=await page.locator('.ski-snow-grade').first().boundingBox();
     const viewportHeight=await page.evaluate(()=>innerHeight);
     assert.ok(firstGradeBox&&firstGradeBox.y>=0&&firstGradeBox.y+firstGradeBox.height<=viewportHeight,target.key+' '+width+' '+mode.key+' first verdict visible in first screen');
     const component=page.locator('[data-ski-snow-verdict]');
     assert.match(await component.locator('.ski-snow-intro').innerText(),/does not confirm open terrain or safe travel/);
     if(target.key!=='hub')assert.ok(await page.locator('.ski-snow-resort-context').isVisible(),target.key+' supplemental resort context retained');
     assert.equal(await component.count(),1,target.key+' verdict component exists');
     const byline=component.locator('.ski-snow-attribution a[rel="author"]');
     assert.equal(await byline.innerText(),'Chris Izworski',target.key+' visible author');
     assert.equal(await byline.getAttribute('href'),'https://chrisizworski.com/chris-izworski/',target.key+' author profile destination');
     const authors=await page.locator('script[type="application/ld+json"]').evaluateAll(scripts=>
       scripts.flatMap(s=>JSON.parse(s.textContent)['@graph']||[])
         .filter(n=>n['@type']==='WebPage').map(n=>n.author?.['@id']));
     assert.ok(authors.includes('https://chrisizworski.com/#person'),target.key+' WebPage author identity');
     const componentMetrics=await component.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return {left:rect.left,right:rect.right,width:rect.width,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth};
     });
     assert.ok(componentMetrics.left>=-1,target.key+' '+width+' component left edge');
     assert.ok(componentMetrics.right<=width+2,target.key+' '+width+' component right edge');
     assert.ok(componentMetrics.scrollWidth<=componentMetrics.clientWidth+2,target.key+' '+width+' component has no horizontal overflow');
     const provenance=cards.first().locator('details.ski-snow-provenance');
     assert.equal(await provenance.count(),1,target.key+' '+width+' '+mode.key+' source details disclosure exists');
     assert.equal(await provenance.evaluate(el=>el.open),false,target.key+' '+width+' '+mode.key+' technical provenance is secondary by default');
     assert.equal(await provenance.locator('summary').innerText(),'Source times & official links');
     await provenance.locator('summary').focus();
     await page.keyboard.press('Enter');
     assert.equal(await provenance.evaluate(el=>el.open),true,target.key+' '+width+' '+mode.key+' provenance opens with Enter');
     await page.keyboard.press('Space');
     assert.equal(await provenance.evaluate(el=>el.open),false,target.key+' '+width+' '+mode.key+' provenance closes with Space');
     await provenance.locator('summary').click();
     const disclosedSourceText=await provenance.locator('.ski-snow-source-times').innerText();
     assert.match(disclosedSourceText,/NOHRSC/,target.key+' '+width+' '+mode.key+' source timestamps remain available');
     assert.match(disclosedSourceText,/NWS/,target.key+' '+width+' '+mode.key+' NWS source timestamps remain available');
     assert.ok(await provenance.locator('.ski-snow-links a').count()>=2,target.key+' '+width+' '+mode.key+' official source links remain available');
     await provenance.locator('summary').click();
     assert.equal(await provenance.evaluate(el=>el.open),false,target.key+' '+width+' '+mode.key+' provenance closes cleanly');
     const status=await page.locator('[data-ski-snow-status]').innerText();
     if(mode.fixture){
      assert.match(status,/FIXTURE MODE/,target.key+' '+width+' '+mode.key+' fixture banner');
      const robots=await page.locator('meta[name="robots"]').getAttribute('content');
      assert.match(robots||'',/noindex/,target.key+' '+width+' '+mode.key+' fixture noindex');
      assert.equal(await page.locator('.ski-snow-grade').first().innerText(),mode.grade,target.key+' '+width+' '+mode.key+' verdict');
      if(mode.key==='positive-adverse'){
       const cardText=await cards.first().innerText();
       assert.match(cardText,/Natural snow present · adverse evidence/);
       assert.match(cardText,/Fresh NOHRSC snow-depth analysis shows natural snow/);
       assert.match(cardText,/not confirmed absence of snow/);
       assert.match(cardText,/Recent modelled snowfall and hourly forecast evidence are unavailable/);
       assert.match(cardText,/Natural snow depth\s+18 in/);
       assert.match(cardText,/Hourly forecast unavailable/);
       assert.doesNotMatch(cardText,/\b0 snow hours\b|\b0 rain hours\b|shows no natural snow depth/);
      }
      if(mode.key==='unknown-adverse'){
       const cardText=await cards.first().innerText();
       assert.match(cardText,/Current natural base unverified/);
       assert.match(cardText,/Natural snow depth\s+not available/);
       assert.match(cardText,/Missing data is not zero/);
       assert.doesNotMatch(cardText,/shows no natural snow depth/);
      }
      if(mode.key==='stale'){
       assert.ok(await page.locator('.ski-snow-stale-note').count()>0,target.key+' stale source note');
       assert.match(await cards.first().locator('.ski-snow-metrics').innerText(),/Last NOHRSC depth \(stale\)/,target.key+' stale depth is not labelled current');
      }
      if(mode.key==='missing'){
       const cardText=await cards.first().innerText();
       assert.match(cardText,/Natural snow depth\s+not available/,target.key+' missing NOHRSC is unavailable, not zero');
       assert.match(cardText,/No usable, timestamped NOHRSC depth analysis is available\. Missing data is not zero\./,target.key+' missing-data explanation');
       assert.match(cardText,/NOHRSC analysis time unavailable/,target.key+' missing analysis timestamp disclosed');
       assert.doesNotMatch(cardText,/\b0 in\b|latest NOHRSC analysis shows no natural depth/i,target.key+' missing NOHRSC is not represented as a measured zero');
      }
      if(mode.key==='timeout'){
       const cardText=await cards.first().innerText();
       assert.match(cardText,/Natural snow depth\s+not available/,target.key+' timed-out NOHRSC is unavailable, not zero');
       assert.match(cardText,/No usable, timestamped NOHRSC depth analysis is available\. Missing data is not zero\./,target.key+' timeout missing-data explanation');
       assert.match(cardText,/NOHRSC source request timed out/,target.key+' timeout is not mislabeled as a missing analysis timestamp');
       assert.doesNotMatch(cardText,/\b0 in\b|latest NOHRSC analysis shows no natural depth/i,target.key+' timed-out NOHRSC is not represented as a measured zero');
      }
      if(mode.key==='warm-rain'&&(target.key==='hub'||target.key==='boyne')){
       const boyne=target.key==='hub'?page.locator('.ski-snow-card').filter({hasText:'Boyne Mountain'}):cards.first();
       assert.ok((await boyne.innerText()).includes('Open on manmade snow — no natural base.'),target.key+' manmade snow disclosure');
       assert.ok((await boyne.innerText()).includes('Separate resort-reported base: 18 in'),target.key+' separate operator base claim');
      }
     }else{
      assert.match(status,/Live source check/,target.key+' '+width+' live label');
      assert.equal(await page.locator('.ski-snow-fixture-banner').count(),0);
      await provenance.locator('summary').click();
      const sourceText=await cards.first().locator('.ski-snow-source-times').innerText();
      assert.match(sourceText,/NOHRSC/,target.key+' live NOHRSC timestamp/source');
      if(/NOHRSC (analysis time unavailable|source request timed out|service request failed|source request failed|raster value unavailable|source unavailable)/.test(sourceText)){
       const cardText=await cards.first().innerText();
       assert.match(cardText,/Natural snow depth\s+not available/,target.key+' untimed NOHRSC value is not displayed as zero');
       assert.doesNotMatch(cardText,/latest NOHRSC analysis shows no natural depth/i,target.key+' untimed raster is not described as a measured zero');
      }
      assert.match(sourceText,/NWS/,target.key+' live NWS timestamp/source');
      assert.ok(await cards.first().locator('.ski-snow-links a').count()>=2,target.key+' live source links');
      await provenance.locator('summary').click();
     }
     if(target.key!=='hub'&&width>=1000){
      const layout=await cards.first().evaluate(el=>({card:el.getBoundingClientRect().width,results:el.parentElement.getBoundingClientRect().width,columns:getComputedStyle(el.querySelector('.ski-snow-metrics')).gridTemplateColumns.split(' ').length}));
      assert.ok(layout.card>=layout.results*.96,target.key+' desktop resort evidence uses available width: '+JSON.stringify(layout));
      assert.equal(layout.columns,2,target.key+' desktop resort evidence is arranged in two columns');
     }
     assert.equal(pageErrors.length,0,target.key+' '+width+' '+mode.key+' browser errors: '+pageErrors.join('; '));
     const screenshot=path.join(output,target.key+'-'+width+'-'+mode.key+'.png');
     await page.screenshot({path:screenshot,fullPage:true,animations:'disabled'});
     results.push({page:target.key,width,mode:mode.key,cardCount:count,firstVerdict:await page.locator('.ski-snow-grade').first().innerText(),componentWidth:Math.round(componentMetrics.width),screenshot:path.basename(screenshot)});
     if(target.key==='hub'){
      const select=page.locator('[data-snow-jump]');
      assert.equal(await select.locator('option').count(),19,'All 18 resorts are available in the jump control');
      const placeholderFit=await select.evaluate(el=>{
       const style=getComputedStyle(el),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
       ctx.font=style.font;
       const text=el.options[0].text;
       const available=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-32;
       return {text,textWidth:ctx.measureText(text).width,available,width:el.clientWidth};
      });
      assert.equal(placeholderFit.text,'Select resort','short selector placeholder is present');
      assert.ok(placeholderFit.textWidth<=placeholderFit.available,'selector placeholder fits without clipping at '+width+'px: '+JSON.stringify(placeholderFit));
      assert.match(await page.locator('.ski-snow-counts').innerText(),/GO/);
      await select.focus();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.activeElement?.dataset?.snowSlug==='boyne-mountain',null,{timeout:5000});
      assert.equal(await select.inputValue(),'boyne-mountain','keyboard selection activates the first resort');
      assert.equal(await page.evaluate(()=>document.activeElement?.dataset?.snowSlug),'boyne-mountain','keyboard selection moves focus to resort evidence');
      await select.selectOption('nubs-nob');
      assert.equal(await page.evaluate(()=>document.activeElement?.dataset?.snowSlug),'nubs-nob','resort jump moves focus to the requested evidence');
      await select.selectOption('boyne-mountain');
      assert.equal(await page.evaluate(()=>document.activeElement?.dataset?.snowSlug),'boyne-mountain','resort selection reverses without losing focus');
      const box=await page.locator('[data-snow-slug="boyne-mountain"]').boundingBox();
      assert.ok(box&&box.y>=-1&&box.y<viewportHeight,'reversed resort selection is brought into view');
     }
     await page.close();
    }
   }
  }
  assert.equal(results.length,targets.length*widths.length*(fixtures.length+1));
  const slowPage=await browser.newPage({viewport:{width:360,height:920},deviceScaleFactor:1});
  const slowErrors=[];
  slowPage.on('pageerror',error=>slowErrors.push(String(error.message||error)));
  const slowSession=await slowPage.context().newCDPSession(slowPage);
  await slowSession.send('Emulation.setCPUThrottlingRate',{rate:4});
  await slowPage.route('**/api/michigan-ski-snow*',async route=>{
   await new Promise(resolve=>setTimeout(resolve,1000));
   await route.continue();
  });
  await slowPage.route('**/api/michigan-ski',route=>route.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"resorts":[]}'}));
  await slowPage.goto(base+'/michigan-ski-hills/?snowFixture=missing',{waitUntil:'domcontentloaded',timeout:120000});
  assert.match(await slowPage.locator('[data-ski-snow-status]').innerText(),/Checking NOAA snow-depth analysis/,'slow-device state has an honest loading message');
  assert.equal(await slowPage.locator('.ski-snow-card').count(),0,'no placeholder zero cards appear while the source is delayed');
  await slowPage.waitForFunction(()=>document.querySelectorAll('.ski-snow-card').length===18,null,{timeout:30000});
  const slowCardText=await slowPage.locator('.ski-snow-card').first().innerText();
  assert.match(slowCardText,/Missing data is not zero/,'slow-device completion preserves missing-data truth');
  assert.doesNotMatch(slowCardText,/\b0 in\b|\b0 snow hours\b|\b0 rain hours\b/,'slow-device missing data is never displayed as zero');
  const slowVerdict=await slowPage.locator('.ski-snow-grade').first().boundingBox();
  assert.ok(slowVerdict&&slowVerdict.y>=0&&slowVerdict.y+slowVerdict.height<=920,'slow-device first verdict remains visible at the standard 360×920 viewport');
  assert.equal(slowErrors.length,0,'slow-device browser errors: '+slowErrors.join('; '));
  const slowScreenshot=path.join(output,'hub-360-slow-missing.png');
  await slowPage.screenshot({path:slowScreenshot,fullPage:true,animations:'disabled'});
  await slowSession.detach();
  await slowPage.close();
  const summary={passed:results.length,expected:96,targets:targets.map(x=>x.key),widths,fixtureCases:fixtures.map(x=>x.key),live:true,results,slowNetworkScenario:{viewport:360,cpuThrottleRate:4,apiDelayMs:1000,loadingTruthful:true,missingDataTruthful:true,firstVerdictVisible:true,screenshot:path.basename(slowScreenshot)}};
  fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  process.stdout.write('PASS: '+results.length+' rendered Michigan ski snow verdict states across hub, Boyne Mountain and Nubs Nob at 360/390/768/1440 px, plus slow-device/network, keyboard and reversal checks.\n');
 }finally{await browser.close();}
})().catch(error=>{process.stderr.write(String(error.stack||error)+'\n');process.exitCode=1;});
