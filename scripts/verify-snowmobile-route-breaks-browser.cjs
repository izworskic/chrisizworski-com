#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=(process.env.SNOWMOBILE_PREVIEW_URL||process.argv[2]||'http://127.0.0.1:4173').replace(/\/$/,'');
const widths=[360,390,768,1440];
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
      {label:'DNR temporary-closure layer · Ontonagon County',lastEditedAt:'2026-12-10T22:10:20.000Z',ageDays:2,stale:false},
      {label:'DNR designated trail layer · UP 8 · Ontonagon County',lastEditedAt:'2026-12-10T22:10:20.000Z',ageDays:2,stale:false}
    ]},
    sources:{
      notice:'https://www.michigan.gov/dnr/about/newsroom/releases/2026/10/20/snowmobile-trail-over-agate-falls-in-ontonagon-county-to-be-closed-this-winter',
      map:'https://content.govdelivery.com/attachments/MIDNR/2026/10/19/file_attachments/3822823/Trail%20Reroute%20Map.jpg',
      closureLayer:'https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer/0',
      trailLayer:'https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer/15'
    }
  };
  if(verdict==='ROUTE_INTERRUPTED')return Object.assign({},baseData,{
    verdict:verdict,label:'ROUTE INTERRUPTED BY OFFICIAL DNR CLOSURE',
    message:'A current Michigan DNR closure record matches a designated UP 8 segment in Ontonagon County. DNR identifies the affected stretch between Bruce Crossing and Kenton.',
    caveat:'This is a closure check only; it does not assess grooming, snow cover, or ride safety.',
    evidence:{status:'Temporarily Closed Due To Bridge Maintenance Or Repair',recordLastEditedAt:'2026-12-10T22:10:20.000Z',recordAgeDays:2,noticeDates:{lastDate:'2026-10-23'},noticePublishedAt:'2026-10-20'},
    detour:{trails:['UP 107','UP 150','UP 3']}
  });
  if(verdict==='NO_LISTED_CLOSURE')return Object.assign({},baseData,{
    verdict:verdict,label:'NO LISTED CLOSURE ON THIS CORRIDOR',
    message:'The current Michigan DNR temporary-closure query returned no matching closure for UP 107 in Ontonagon County.',
    caveat:'No listed closure does not mean open, groomed, or safe. This result does not verify trail opening, grooming, snow cover, or riding safety.',
    evidence:{routeSegmentCount:5,closureCandidateCount:0,matchedClosureCount:0},
    detour:null
  });
  return Object.assign({},baseData,{
    verdict:'UNVERIFIED',label:'UNVERIFIED — NO CURRENT VERDICT',
    message:'This town/region does not yet have a verified corridor-level DNR match. No closure conclusion is being made.',
    caveat:'Missing corridor coverage is not evidence that a trail has no closure.',
    freshness:{thresholdDays:14,sources:[]}
  });
}
async function main(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:920},deviceScaleFactor:1});
      const pageErrors=[];
      page.on('pageerror',error=>pageErrors.push(String(error.message||error)));
      await page.route('**/api/snowmobile-route-breaks*',async route=>{
        const url=new URL(route.request().url());
        if(url.searchParams.get('mode')==='options'){
          const supported=url.searchParams.get('region')==='keweenaw-copper-country'&&['Bruce Crossing','Kenton'].includes(url.searchParams.get('town'));
          return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({options:supported?options:[],message:'This town/region does not yet have a verified corridor-level DNR match. No closure conclusion is being made.'})});
        }
        const id=url.searchParams.get('corridor');
        const verdict=id==='up8-agate-falls'?'ROUTE_INTERRUPTED':(id==='up107-ontonagon'?'NO_LISTED_CLOSURE':'UNVERIFIED');
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(payload(verdict))});
      });
      await page.goto(base+'/snowmobile/',{waitUntil:'domcontentloaded'});
      await page.waitForSelector('#route-break-form');
      const ctaHeight=await page.locator('.route-break-inline-link').evaluate(el=>el.getBoundingClientRect().height);
      assert.ok(ctaHeight>=44,'intro closure-check action is smaller than 44px at '+width+'px');
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('#route-break-town option')).some(o=>o.value==='Bruce Crossing'));
      await page.selectOption('#route-break-region','keweenaw-copper-country');
      await page.selectOption('#route-break-town','Bruce Crossing');
      await page.waitForFunction(()=>document.querySelectorAll('#route-break-corridor option').length>=5);
      await page.selectOption('#route-break-corridor','up8-agate-falls');
      await page.click('#route-break-submit');
      await page.locator('#route-break-result h3').filter({hasText:'ROUTE INTERRUPTED BY OFFICIAL DNR CLOSURE'}).waitFor();
      let overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'horizontal overflow at '+width+'px after interrupted verdict: '+overflow+'px');

      await page.selectOption('#route-break-corridor','up107-ontonagon');
      await page.click('#route-break-submit');
      await page.locator('#route-break-result h3').filter({hasText:'NO LISTED CLOSURE ON THIS CORRIDOR'}).waitFor();
      const noClosureText=await page.locator('#route-break-result').innerText();
      assert.match(noClosureText,/No listed closure does not mean open, groomed, or safe/);
      overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'horizontal overflow at '+width+'px after no-closure verdict: '+overflow+'px');

      await page.selectOption('#route-break-region','central-western-up');
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('#route-break-town option')).some(o=>o.value==='Bergland'));
      await page.selectOption('#route-break-town','Bergland');
      await page.locator('#route-break-result h3').filter({hasText:'UNVERIFIED'}).waitFor();
      overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'horizontal overflow at '+width+'px after unverified verdict: '+overflow+'px');
      assert.equal(pageErrors.length,0,'browser errors at '+width+'px: '+pageErrors.join('; '));
      console.log('PASS '+width+'px: interrupted, no-listed-closure, unverified, no horizontal overflow');
      await page.close();
    }
  }finally{
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
