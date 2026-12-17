#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const base=(process.env.SNOWMOBILE_PREVIEW_URL||process.argv[2]||'http://127.0.0.1:4173').replace(/\/$/,'');
const widths=[360,390,768,1440];
const artifactDir=path.join(process.cwd(),'artifacts','snowmobile-route-breaks');
fs.mkdirSync(artifactDir,{recursive:true});
const viewportResults=[];
const options=[
  {id:'up8-agate-falls',label:'UP 8 — Agate Falls / Bruce Crossing–Kenton'},
  {id:'up107-ontonagon',label:'UP 107 — Ontonagon County'},
  {id:'up150-ontonagon',label:'UP 150 — Ontonagon County'},
  {id:'up3-ontonagon',label:'UP 3 — Ontonagon County'}
];
function payload(verdict){
  const baseData={
    region:'keweenaw-copper-country',
    town:'Bruce Crossing',
    generatedAt:'2026-12-13T12:00:00.000Z',
    freshness:{thresholdDays:14,sources:[
      {label:'DNR temporary-closure layer · Ontonagon County',lastEditedAt:'2026-12-10T22:10:20.000Z',ageDays:2.6,stale:false},
      {label:'DNR designated trail layer · UP 8 · Ontonagon County',lastEditedAt:'2026-12-10T22:10:20.000Z',ageDays:2.6,stale:false}
    ]},
    sources:{
      wherePage:'https://www.michigan.gov/dnr/things-to-do/snowmobiling/where',
      closureLayer:'https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer/0',
      trailLayer:'https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer/15'
    }
  };
  if(verdict==='ROUTE_INTERRUPTED')return Object.assign({},baseData,{
    verdict:verdict,label:'ROUTE INTERRUPTED BY OFFICIAL DNR CLOSURE',
    message:'A current Michigan DNR closure record matches a designated UP 8 segment in Ontonagon County. DNR identifies the affected stretch between Bruce Crossing and Kenton.',
    caveat:'This is a closure check only; it does not assess grooming, snow cover, or ride safety.',
    sources:Object.assign({},baseData.sources,{notice:'https://www.michigan.gov/dnr/about/newsroom/releases/2026/10/20/snowmobile-trail-over-agate-falls-in-ontonagon-county-to-be-closed-this-winter',map:'https://content.govdelivery.com/attachments/MIDNR/2026/10/19/file_attachments/3822823/Trail%20Reroute%20Map.jpg'}),
    evidence:{status:'Temporarily Closed Due To Bridge Maintenance Or Repair',recordLastEditedAt:'2026-12-10T22:10:20.000Z',recordAgeDays:2.6,noticeDates:{lastDate:'2026-10-23'},noticePublishedAt:'2026-10-20'},
    detour:{trails:['UP 107','UP 150','UP 3']}
  });
  if(verdict==='NO_LISTED_CLOSURE')return Object.assign({},baseData,{
    verdict:verdict,label:'NO LISTED CLOSURE ON THIS CORRIDOR',
    message:'The current Michigan DNR temporary-closure query returned no matching closure for UP 107 in Ontonagon County.',
    verdictStatement:'No listed closure does not mean open, groomed, or safe.',
    caveat:'This result does not verify trail opening, grooming, snow cover, or riding safety.',
    evidence:{routeSegmentCount:5,closureCandidateCount:0,matchedClosureCount:0},
    detour:null
  });
  if(verdict==='STALE_UNVERIFIED')return Object.assign({},baseData,{
    verdict:'UNVERIFIED',label:'UNVERIFIED — NO CURRENT VERDICT',
    message:'DNR evidence is stale: the temporary-closure layer is more than 14 days old. The 14-day freshness limit downgrades this to unverified.',
    caveat:'Stale evidence is not treated as an absence of closures.',
    freshness:{thresholdDays:14,sources:[{label:'DNR temporary-closure layer · Ontonagon County',lastEditedAt:'2026-11-29T11:59:59.999Z',ageDays:14,stale:true,state:'stale'}]}
  });
  return Object.assign({},baseData,{
    verdict:'UNVERIFIED',label:'UNVERIFIED — NO CURRENT VERDICT',
    message:'This town/region does not yet have a verified corridor-level DNR match. No closure conclusion is being made.',
    caveat:'Missing corridor coverage is not evidence that a trail has no closure.',
    freshness:{thresholdDays:14,sources:[]}
  });
}
async function assertNoSafetyGreenLight(page,width){
  const label=await page.locator('#route-break-result h3').innerText();
  const positiveWords=['OPEN','SAFE','GO'];
  assert.equal(positiveWords.some(word=>label.toUpperCase().split(' ').includes(word)),false,'no safety green-light label at '+width+'px: '+label);
}
async function main(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:920},deviceScaleFactor:1});
      await page.route(/googletagmanager|googlesyndication|google-analytics|doubleclick/,r=>r.abort());
      const pageErrors=[];
      page.on('pageerror',error=>pageErrors.push(String(error.message||error)));
      let holdBruceOptions=false;
      let releaseBruceOptions;
      let resolveBruceOptionsHeld;
      const bruceOptionsHeld=new Promise(resolve=>{resolveBruceOptionsHeld=resolve;});
      let holdUp8Verdict=false;
      let releaseUp8Verdict;
      let resolveUp8VerdictHeld;
      const up8VerdictHeld=new Promise(resolve=>{resolveUp8VerdictHeld=resolve;});
      await page.route('**/api/snowmobile-route-breaks*',async route=>{
        const url=new URL(route.request().url());
        if(url.searchParams.get('mode')==='options'){
          const town=url.searchParams.get('town');
          if(holdBruceOptions&&town==='Bruce Crossing'){
            holdBruceOptions=false;
            resolveBruceOptionsHeld();
            await new Promise(resolve=>{releaseBruceOptions=resolve;});
          }
          const supported=url.searchParams.get('region')==='keweenaw-copper-country'&&['Bruce Crossing','Kenton'].includes(town);
          return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({options:supported?options:[],message:'This town/region does not yet have a verified corridor-level DNR match. No closure conclusion is being made.'})});
        }
        const id=url.searchParams.get('corridor');
        if(holdUp8Verdict&&id==='up8-agate-falls'){
          holdUp8Verdict=false;
          resolveUp8VerdictHeld();
          await new Promise(resolve=>{releaseUp8Verdict=resolve;});
        }
        if(width===360)await new Promise(resolve=>setTimeout(resolve,650));
        const verdict=id==='up8-agate-falls'?'ROUTE_INTERRUPTED':(id==='up107-ontonagon'?'NO_LISTED_CLOSURE':(id==='up150-ontonagon'?'STALE_UNVERIFIED':'UNVERIFIED'));
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload(verdict))});
      });
      await page.goto(base+'/snowmobile/',{waitUntil:'domcontentloaded'});
      await page.locator('.route-break-inline-link').click();
      await page.waitForSelector('#route-break-form');
      const decisionOrder=await page.evaluate(()=>{
        const route=document.querySelector('.route-break-tool');
        const map=document.querySelector('#map-title')?.closest('section');
        return Boolean(route&&map&&(route.compareDocumentPosition(map)&Node.DOCUMENT_POSITION_FOLLOWING));
      });
      assert.equal(decisionOrder,true,'corridor picker must appear before the statewide map at '+width+'px');
      const ctaHeight=await page.locator('.route-break-inline-link').evaluate(el=>el.getBoundingClientRect().height);
      assert.ok(ctaHeight>=44,'intro closure-check action is smaller than 44px at '+width+'px');
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('#route-break-town option')).some(o=>o.value==='Bruce Crossing'));
      await page.selectOption('#route-break-region','keweenaw-copper-country');
      await page.selectOption('#route-break-town','Bruce Crossing');
      await page.waitForFunction(()=>document.querySelectorAll('#route-break-corridor option').length>=5);
      await page.selectOption('#route-break-corridor','up8-agate-falls');
      await page.click('#route-break-submit');
      if(width===360){
        const loading=await page.locator('#route-break-status').innerText();
        assert.match(loading,/Checking the current DNR trail and temporary-closure records/,'slow response must keep an explicit loading state');
      }
      await page.locator('#route-break-result h3').filter({hasText:'ROUTE INTERRUPTED BY OFFICIAL DNR CLOSURE'}).waitFor();
      const interruptedText=await page.locator('#route-break-result').innerText();
      assert.match(interruptedText,/DNR-published reroute: UP 107, UP 150, UP 3/);
      assert.match(interruptedText,/does not draw or suggest an unofficial detour/);
      await assertNoSafetyGreenLight(page,width);
      await page.screenshot({path:path.join(artifactDir,width+'-interrupted.png'),fullPage:true});
      let overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'horizontal overflow at '+width+'px after interrupted verdict: '+overflow+'px');

      await page.selectOption('#route-break-corridor','up107-ontonagon');
      await page.locator('#route-break-corridor').focus();
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'route-break-submit','keyboard tab order must reach the primary action');
      assert.equal(await page.locator('#route-break-submit').evaluate(el=>getComputedStyle(el).outlineStyle),'solid','keyboard focus must be visible on the primary action');
      await page.keyboard.press('Enter');
      await page.locator('#route-break-result h3').filter({hasText:'NO LISTED CLOSURE ON THIS CORRIDOR'}).waitFor();
      const noClosureText=await page.locator('#route-break-result').innerText();
      assert.equal(await page.locator('#route-break-result .route-break-verdict-statement').innerText(),'No listed closure does not mean open, groomed, or safe.');
      assert.match(noClosureText,/No listed closure does not mean open, groomed, or safe/);
      assert.doesNotMatch(noClosureText,/DNR closure notice|Official DNR reroute map/);
      await assertNoSafetyGreenLight(page,width);
      await page.screenshot({path:path.join(artifactDir,width+'-no-listed-closure.png'),fullPage:true});
      overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'horizontal overflow at '+width+'px after no-closure verdict: '+overflow+'px');

      await page.selectOption('#route-break-corridor','up150-ontonagon');
      await page.click('#route-break-submit');
      await page.locator('#route-break-result h3').filter({hasText:'UNVERIFIED'}).waitFor();
      const staleText=await page.locator('#route-break-result').innerText();
      assert.match(staleText,/more than 14 days old/);
      assert.match(staleText,/stale/i);
      assert.match(staleText,/14-day freshness limit/);
      await assertNoSafetyGreenLight(page,width);
      await page.screenshot({path:path.join(artifactDir,width+'-stale.png'),fullPage:true});
      overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'horizontal overflow at '+width+'px after stale downgrade: '+overflow+'px');

      await page.selectOption('#route-break-region','central-western-up');
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('#route-break-town option')).some(o=>o.value==='Bergland'));
      await page.selectOption('#route-break-town','Bergland');
      await page.locator('#route-break-result h3').filter({hasText:'UNVERIFIED'}).waitFor();
      await assertNoSafetyGreenLight(page,width);
      await page.screenshot({path:path.join(artifactDir,width+'-unverified.png'),fullPage:true});
      overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'horizontal overflow at '+width+'px after unverified verdict: '+overflow+'px');
      let staleOptionsIgnored=false;
      let staleVerdictIgnored=false;
      if(width===390){
        holdBruceOptions=true;
        await page.selectOption('#route-break-region','keweenaw-copper-country');
        await bruceOptionsHeld;
        await page.selectOption('#route-break-region','central-western-up');
        await page.waitForFunction(()=>document.querySelector('#route-break-corridor')?.options[0]?.textContent==='No verified corridor for this town yet');
        assert.equal(await page.locator('#route-break-submit').isDisabled(),true,'unsupported town must keep submit disabled after its current options response');
        releaseBruceOptions();
        await page.waitForTimeout(80);
        assert.equal(await page.locator('#route-break-corridor').evaluate(el=>el.options[0]?.textContent),'No verified corridor for this town yet','late Bruce Crossing options must not overwrite the newer unsupported town');
        assert.equal(await page.locator('#route-break-submit').isDisabled(),true,'late options must not enable submit for an unsupported town');
        staleOptionsIgnored=true;

        await page.selectOption('#route-break-region','keweenaw-copper-country');
        await page.waitForFunction(()=>document.querySelector('#route-break-corridor')?.value==='up8-agate-falls'&&!document.querySelector('#route-break-submit')?.disabled);
        holdUp8Verdict=true;
        await page.click('#route-break-submit');
        await up8VerdictHeld;
        await page.selectOption('#route-break-corridor','up107-ontonagon');
        await page.click('#route-break-submit');
        await page.locator('#route-break-result h3').filter({hasText:'NO LISTED CLOSURE ON THIS CORRIDOR'}).waitFor();
        releaseUp8Verdict();
        await page.waitForTimeout(80);
        const latestVerdict=await page.locator('#route-break-result h3').innerText();
        assert.match(latestVerdict,/NO LISTED CLOSURE ON THIS CORRIDOR/,'late UP 8 verdict must not overwrite the newer UP 107 result');
        assert.doesNotMatch(latestVerdict,/ROUTE INTERRUPTED/);
        assert.equal(await page.locator('#route-break-submit').isDisabled(),false,'stale verdict finally must not leave the current corridor disabled');
        staleVerdictIgnored=true;
      }
      assert.equal(pageErrors.length,0,'browser errors at '+width+'px: '+pageErrors.join('; '));
      viewportResults.push({width,decisionFirst:true,routeInterrupted:true,noListedClosureWarning:true,staleDowngrade:true,unverifiedCoverage:true,noUnofficialDetour:true,noSafetyGreenLight:true,keyboardActivation:true,slowNetworkLoading:width===360,staleOptionsIgnored,staleVerdictIgnored,horizontalOverflowPx:overflow,pageErrors:pageErrors.length});
      console.log('PASS '+width+'px: decision-first picker, three verdicts, DNR-only reroute, stale boundary, '+(width===390?'out-of-order response guards, ':'')+'no horizontal overflow');
      await page.close();
    }
    fs.writeFileSync(path.join(artifactDir,'acceptance.json'),JSON.stringify({base,widths:viewportResults},null,2));
  }finally{
    await browser.close();
  }
}
main().then(async()=>{
  // Exercise the new overview on the PR build even before it reaches production.
  if(base==='http://127.0.0.1:4173')await require('./verify-snowmobile-atlas-browser.cjs')();
}).catch(error=>{console.error(error);process.exitCode=1;});
