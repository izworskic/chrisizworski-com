'use strict';
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict');
const ORIGIN='http://127.0.0.1:8770',path='/heirloom-variety-matchmaker/';
(async()=>{
 const server=spawn('python3',['-m','http.server','8770','--bind','127.0.0.1','--directory','public'],{stdio:'ignore'});let browser;
 try{
  let ready=false;for(let i=0;i<30;i++){try{if((await fetch(ORIGIN+path,{signal:AbortSignal.timeout(700)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,200));}assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  fs.mkdirSync('artifacts/heirloom-matchmaker-browser',{recursive:true});
  for(const width of [360,390,768,1440]){
   const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(String(e)));
   await p.route('**/*',r=>r.request().url().startsWith(ORIGIN)?r.continue():r.abort());
   await p.goto(ORIGIN+path,{waitUntil:'domcontentloaded'});
   const choose=(k,v)=>p.locator('input[name="'+k+'"][value="'+v+'"]').check(),badge=()=>p.locator('#mmBadge').innerText();
   const original=await p.locator('#mmTitle').innerText();
   assert.equal(await p.locator('#mmList .mm-card').count(),3);
   await choose('space','balcony');await choose('sun','partial');assert.match(await badge(),/2 screened matches/);
   assert.equal(await p.locator('#mmList .mm-card').count(),2);
   assert.match(await p.locator('#mmAlternatives').innerText(),/Conditional ideas only/);
   await choose('sun','shade');assert.equal(await badge(),'No confirmed match');assert.equal(await p.locator('#mmList .mm-card').count(),0);
   assert.equal(await p.locator('#mmConditional .mm-conditional').count(),2);
   assert.equal(await p.locator('#mmChart rect').count(),0);
   await choose('sun','full');await choose('space','raised');assert.equal(await p.locator('#mmTitle').innerText(),original);
   await choose('goal','seed');const link=p.url(),answer=await p.locator('#mmTitle').innerText();
   await p.goto(link,{waitUntil:'domcontentloaded'});assert.equal(await p.locator('#mmTitle').innerText(),answer);
   await p.goto(ORIGIN+path+'?sun='+encodeURIComponent('"] input[name="goal')+'&space=balcony',{waitUntil:'domcontentloaded'});
   assert.match(await p.locator('#mmInputNote').innerText(),/Invalid shared sun choice/);
   assert.equal(await p.locator('input[name="sun"]:checked').inputValue(),'full');
   assert.match(await p.locator('#mmChartNote').innerText(),/not seed maturity/);
   assert.ok(await p.locator('#mmCard').evaluate(e=>e.getBoundingClientRect().right<=innerWidth+2));
   assert.ok(await p.locator('#mmChart').evaluate(e=>e.getBoundingClientRect().right<=innerWidth+2));
   await p.screenshot({path:'artifacts/heirloom-matchmaker-browser/matchmaker-'+width+'.png'});assert.deepEqual(errors,[]);await ctx.close();
  }
  console.log('Matchmaker browser passed at 360/390/768/1440: limited/no match, conditional separation, recovery, share and invalid input');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
