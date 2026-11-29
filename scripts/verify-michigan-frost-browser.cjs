'use strict';
// Exercise the actual static page, without contacting external providers.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs'),assert=require('node:assert/strict');
const ORIGIN='http://127.0.0.1:8769';
async function ready(){
 for(let i=0;i<30;i++){try{if((await fetch(ORIGIN+'/michigan-frost-dates/',{signal:AbortSignal.timeout(700)})).ok)return;}catch{}await new Promise(r=>setTimeout(r,200));}
 throw Error('Frost dates static server did not start');
}
(async()=>{
 const server=spawn('python3',['-m','http.server','8769','--bind','127.0.0.1','--directory','public'],{stdio:'ignore'});
 let browser;
 try{
  await ready();
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  fs.mkdirSync('artifacts/michigan-frost-browser',{recursive:true});
  for(const width of [360,390,768,1440]){
   const ctx=await browser.newContext({viewport:{width,height:850},acceptDownloads:true,timezoneId:'America/Los_Angeles',reducedMotion:'reduce'});
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',r=>r.request().url().startsWith(ORIGIN)?r.continue():r.abort());
   await page.clock.setFixedTime(new Date('2027-01-01T02:00:00Z'));
   const url=ORIGIN+'/michigan-frost-dates/';
   await page.goto(url+'?station=bay-city&date=2026-05-02',{waitUntil:'domcontentloaded'});
   const title=()=>page.locator('#riskTitle').innerText();
   assert.match(await title(),/50% chance/);
   assert.match(await page.locator('#frostFacts').innerText(),/May 9/);
   assert.equal(await page.locator('#riskChart .rk-pt').count(),3);
   const select=async date=>{await page.locator('#plantDate').fill(date);await page.locator('#plantDate').dispatchEvent('change');};
   await select('2026-05-05');assert.match(await title(),/25.50% historical risk range/);
   assert.equal(await page.locator('#riskChart .rk-you-dot').count(),0);
   await select('2026-05-26');assert.match(await title(),/latest spring freeze in the source record/);
   assert.doesNotMatch(await title(),/%/);
   await select('2026-05-27');assert.match(await title(),/beyond the latest spring freeze/);
   assert.match(await page.locator('#riskWhy').innerText(),/does not establish zero risk/);
   await select('2026-08-01');assert.match(await title(),/approximate fall reference/);
   await page.locator('#stationSel').selectOption('adrian');
   assert.match(await title(),/no documented fall reference/);
   assert.match(await page.locator('#frostFacts').innerText(),/Not reported/);
   const download=page.waitForEvent('download');await page.locator('#icsBtn').click();
   const file=await download;const ics=fs.readFileSync(await file.path(),'utf8');
   assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,3);
   assert.doesNotMatch(ics,/Approximate first fall frost/);
   assert.match(ics,/DTSTART;VALUE=DATE:2026/);
   await page.locator('#stationSel').selectOption('bay-city');
   assert.match(await page.locator('#frostFacts').innerText(),/Oct 3/);
   await select('2028-02-29');assert.match(await page.locator('#dateNote').innerText(),/Feb 29, 2028/);
   await page.goto(url+'?station=bay-city&date=2026-02-29',{waitUntil:'domcontentloaded'});
   assert.match(await page.locator('#dateNote').innerText(),/Invalid shared date/);
   assert.equal(await page.locator('#plantDate').inputValue(),'');
   assert.match(await page.locator('#frostSeason').innerText(),/calendar export for 2027/);
   await page.locator('#stationSel').selectOption('vanderbilt');
   assert.match(await page.locator('#frostTitle').innerText(),/Jun 30/);
   await select('2027-06-20');assert.match(await title(),/50% chance/);
   assert.equal(await page.locator('#stationStrip .st-dot.on').count(),1);
   assert.ok(await page.locator('#frostCard').evaluate(n=>n.getBoundingClientRect().right<=window.innerWidth+1),'answer card fits viewport');
   assert.ok(await page.locator('#riskChart').evaluate(n=>n.getBoundingClientRect().right<=window.innerWidth+1),'risk chart fits viewport');
   await page.locator('#frostCard').scrollIntoViewIfNeeded();
   await page.screenshot({path:'artifacts/michigan-frost-browser/frost-'+width+'.png'});
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log('Frost dates browser checks passed at 360/390/768/1440px: exact thresholds, bounded dates, record limits, fall gaps, calendar, Detroit date, leap day and station recovery');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
