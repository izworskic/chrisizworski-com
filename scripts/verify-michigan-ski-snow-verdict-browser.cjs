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
     assert.equal(await component.locator('.ski-snow-attribution a').getAttribute('href'),'https://chrisizworski.com/#person',target.key+' canonical Person attribution');
     const componentMetrics=await component.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return {left:rect.left,right:rect.right,width:rect.width,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth};
     });
     assert.ok(componentMetrics.left>=-1,target.key+' '+width+' component left edge');
     assert.ok(componentMetrics.right<=width+2,target.key+' '+width+' component right edge');
     assert.ok(componentMetrics.scrollWidth<=componentMetrics.clientWidth+2,target.key+' '+width+' component has no horizontal overflow');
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
      const sourceText=await cards.first().locator('.ski-snow-source-times').innerText();
      assert.match(sourceText,/NOHRSC/,target.key+' live NOHRSC timestamp/source');
      if(/NOHRSC (analysis time unavailable|source request timed out|service request failed|source request failed|raster value unavailable|source unavailable)/.test(sourceText)){
       const cardText=await cards.first().innerText();
       assert.match(cardText,/Natural snow depth\s+not available/,target.key+' untimed NOHRSC value is not displayed as zero');
       assert.doesNotMatch(cardText,/latest NOHRSC analysis shows no natural depth/i,target.key+' untimed raster is not described as a measured zero');
      }
      assert.match(sourceText,/NWS/,target.key+' live NWS timestamp/source');
      assert.ok(await cards.first().locator('.ski-snow-links a').count()>=2,target.key+' live source links');
     }
     assert.equal(pageErrors.length,0,target.key+' '+width+' '+mode.key+' browser errors: '+pageErrors.join('; '));
     const screenshot=path.join(output,target.key+'-'+width+'-'+mode.key+'.png');
     await page.screenshot({path:screenshot,fullPage:true,animations:'disabled'});
     results.push({page:target.key,width,mode:mode.key,cardCount:count,firstVerdict:await page.locator('.ski-snow-grade').first().innerText(),componentWidth:Math.round(componentMetrics.width),screenshot:path.basename(screenshot)});
     if(target.key==='hub'){
      const select=page.locator('[data-snow-jump]');
      assert.equal(await select.locator('option').count(),19,'All 18 resorts are available in the jump control');
      assert.match(await page.locator('.ski-snow-counts').innerText(),/GO/);
      await select.selectOption('nubs-nob');
      assert.equal(await page.evaluate(()=>document.activeElement?.dataset?.snowSlug),'nubs-nob','resort jump moves focus to the requested evidence');
      const box=await page.locator('[data-snow-slug="nubs-nob"]').boundingBox();
      assert.ok(box&&box.y>=-1&&box.y<viewportHeight,'selected resort is brought into view');
     }
     await page.close();
    }
   }
  }
  assert.equal(results.length,targets.length*widths.length*(fixtures.length+1));
  const summary={passed:results.length,expected:96,targets:targets.map(x=>x.key),widths,fixtureCases:fixtures.map(x=>x.key),live:true,results};
  fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  process.stdout.write('PASS: '+results.length+' rendered Michigan ski snow verdict states across hub, Boyne Mountain and Nubs Nob at 360/390/768/1440 px.\n');
 }finally{await browser.close();}
})().catch(error=>{process.stderr.write(String(error.stack||error)+'\n');process.exitCode=1;});
