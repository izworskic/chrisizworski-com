'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const axeSource=require.resolve('axe-core');
const base=process.env.XC_TEST_URL||'http://127.0.0.1:4173/michigan-cross-country-skiing/';
const out=path.join(process.cwd(),'artifacts','xc-weekend-browser');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const report={commit:process.env.XC_EXPECTED_HEAD||process.env.GITHUB_SHA||'local',url:base,viewports:[],accessibility:[],noJavaScript:{},runtimeErrors:[]};
  const page=await browser.newPage({deviceScaleFactor:1});
  page.on('pageerror',error=>report.runtimeErrors.push(String(error)));
  await page.route('**/_vercel/**',route=>route.abort());
  for(const width of [360,390,768,1440]){
    await page.setViewportSize({width,height:900});
    const response=await page.goto(base,{waitUntil:'domcontentloaded',timeout:30000});
    assert.ok(response&&response.ok(),'Search page must load at '+width);
    const metrics=await page.evaluate(()=>{
      const h1=document.querySelector('h1');
      const cta=document.querySelector('#open-xcski');
      const summary=document.querySelector('#xc-weekend-summary');
      const list=document.querySelector('#xc-shortlist');
      const ctaRect=cta.getBoundingClientRect();
      return {
        width:innerWidth,
        scrollWidth:document.documentElement.scrollWidth,
        h1:h1.textContent.trim(),
        ctaBottom:ctaRect.bottom,
        ctaVisible:ctaRect.top<innerHeight&&ctaRect.bottom>0,
        summaryVisible:summary.getBoundingClientRect().top<innerHeight,
        shortlistCount:document.querySelectorAll('.shortlist-link').length,
        shortlistAfterSummary:!!(summary.compareDocumentPosition(list)&Node.DOCUMENT_POSITION_FOLLOWING),
        evidenceCards:document.querySelectorAll('.evidence-card').length
      };
    });
    assert.equal(metrics.h1,'Michigan Cross-Country Skiing: Trails & Live Conditions');
    assert.ok(metrics.scrollWidth<=width,'No horizontal overflow at '+width+'px');
    assert.ok(metrics.ctaVisible&&metrics.ctaBottom<900,'Primary xcski CTA must be in first screen at '+width+'px');
    assert.ok(metrics.summaryVisible,'Decision summary should begin within first screen at '+width+'px');
    assert.ok(metrics.shortlistAfterSummary,'Shortlist follows the decision summary');
    assert.equal(metrics.shortlistCount,8);
    assert.equal(metrics.evidenceCards,2);
    await page.screenshot({path:path.join(out,'main-'+width+'.png'),fullPage:true});
    await page.addScriptTag({path:axeSource});
    const axe=await page.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
    const serious=axe.violations.filter(v=>v.impact==='critical'||v.impact==='serious');
    report.accessibility.push({width,violations:axe.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length}))});
    assert.equal(serious.length,0,'Serious/critical axe violations at '+width+': '+serious.map(v=>v.id).join(','));
    report.viewports.push(metrics);
  }
  const hrefs=await page.locator('.shortlist-link').evaluateAll(nodes=>nodes.map(node=>node.href));
  assert.equal(hrefs.length,8);
  assert.ok(hrefs.every(href=>href.startsWith('https://xcski.chrisizworski.com/')),'Every shortlist link must route into xcski');
  assert.ok(await page.locator('.creator-line a[href="https://chrisizworski.com/#person"]').count(),'Visible Person attribution must be linked');
  assert.equal(await page.locator('script[src*="michigan-xc-weekend.js"]').count(),0,'Duplicated planner JavaScript must be removed');
  const firstLink=page.locator('.shortlist-link').first();
  const box=await firstLink.boundingBox();
  assert.ok(box&&box.height>=44,'Shortlist links remain comfortable touch targets');
  report.interactions={eightRoutesToXcski:true,personAttribution:true,noDuplicatePlanner:true};
  await page.close();
  const noJs=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
  await noJs.goto(base,{waitUntil:'domcontentloaded'});
  assert.equal(await noJs.locator('.shortlist-link').count(),8);
  assert.ok((await noJs.locator('#xc-weekend-summary').innerText()).includes('CAUTION'));
  assert.ok(await noJs.locator('#open-xcski').isVisible());
  await noJs.screenshot({path:path.join(out,'main-no-js.png'),fullPage:true});
  report.noJavaScript={shortlistCount:8,summaryPresent:true,primaryRoutePresent:true};
  if(report.runtimeErrors.length)throw new Error('Page errors: '+report.runtimeErrors.join(' | '));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
