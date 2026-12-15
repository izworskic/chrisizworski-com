'use strict';
// Deterministic browser regression: fixtures are not actual bridge conditions.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.BRIDGE_PW_MODULE||'playwright');
const root=path.resolve(__dirname,'../public'),out=path.resolve('artifacts/mackinac-status-qa');
fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};
const server=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://127.0.0.1'),file=path.resolve(root,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  const bytes=await fs.promises.readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end('Not found');}
});
// Every response carries the endpoint's verification contract: a check time, and the Authority's own report
// time as a separate value. Fixture modes describe what the endpoint said; none is a real condition.
const MIN=60000;
let clock={openCheck:null,failAt:null};
function fixture(mode){
 const now=Date.now();
 const report=(level,title,time)=>({available:true,level,title,message:'TEST FIXTURE ONLY',updated_text:'Fixture report '+time,traffic_notes:[],wind_related:false});
 const verified=(rep,checkedAt,source)=>({...rep,retrieval:'authority-scheduled',verification:{state:'verified',source:source||'scheduled',checked_at:new Date(checkedAt).toISOString(),fresh_until:new Date(checkedAt+6*MIN).toISOString()}});
 const unconfirmed=(rep,readAt,reason,lastAttempt)=>({...(rep||{available:false,level:'unknown',title:'Official bridge status unavailable',message:'x',updated_text:null,traffic_notes:[]}),
  retrieval:rep?'authority-last-good':'unavailable',...(rep?{read_at:new Date(readAt).toISOString()}:{}),
  verification:{state:'unconfirmed',reason,last_attempt_at:lastAttempt?new Date(lastAttempt).toISOString():null,last_attempt_ok:lastAttempt?false:null}});
 const open=report('open','Fixture: open','3:05 PM'),closed=report('closed','Fixture: closed','3:00 PM');
 let official,fetched=now;
 if(mode==='open')official=verified(open,now-MIN);
 else if(mode==='closed')official=verified(closed,now-30000);
 else if(mode==='stale'){official=verified(open,now-6*MIN);fetched=now-301000;}
 else if(mode==='saved-open'){clock.failAt=now-10000;official=unconfirmed({...open,traffic_notes:['Fixture saved lane note']},now-12*MIN,'latest-check-failed',clock.failAt);}
 else if(mode==='older-verified')official=verified(open,clock.failAt-5000);
 else if(mode==='saved-expired')official=unconfirmed(null,0,'latest-check-failed',now-10000);
 else if(mode==='cdn-stale'){official=verified(closed,now-6.5*MIN);fetched=now-90000;}
 else if(mode==='open-fresh'){clock.openCheck=now-2000;official=verified(open,clock.openCheck);}
 else if(mode==='open-same')official=verified(open,clock.openCheck);
 else if(mode==='replay-closed')official=verified(closed,clock.openCheck-3*MIN);
 else if(mode==='expiring')official=verified(open,now-6*MIN+2500);
 else if(mode==='store-down')official=unconfirmed(null,0,'store-unavailable',null);
 const wind=mode==='older-verified'?{station_id:'MACM4',station_name:'Fixture station',observed_at:new Date(now-5*MIN).toISOString(),age_minutes:5,stale:false,wind_mph:12.3,gust_mph:17.4,wind_direction_degrees:270,is_bridge_gauge:false}:null;
 return {fetched_at:new Date(fetched).toISOString(),official,current_wind:wind,forecast:{hours:[]},approach_traffic:{available:false,complete:false,events:[]}};
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  for(const width of [360,390,768,1280,1440]){
   const context=await browser.newContext({viewport:{width,height:900},timezoneId:'America/Detroit',reducedMotion:'reduce',serviceWorkers:'block'});
   let mode='open',requests=0;
   await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!==base)return route.abort();
    if(u.pathname==='/api/mackinac'){
     requests++;
     if(mode==='offline')return route.abort('failed');
     return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(fixture(mode))});
    }
    if(u.pathname==='/api/mackinac-media')return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><text x="10" y="40">Camera test fixture</text></svg>'});
    return route.continue();
   });
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{
    window.testNotifications=[];
    window.Notification=class {
     static permission='granted';
     constructor(title, options) { window.testNotifications.push({title,body:options.body}); }
    };
    localStorage.setItem('mackinac-bridge-live:page-alerts:v1','on');
   });
   await page.goto(base+'/mackinac-bridge-live/',{waitUntil:'domcontentloaded'});
   const expectLevel=async(level,confidence)=>{
    await page.waitForFunction(({level,confidence})=>document.querySelector('#statusCard')?.dataset.level===level&&document.querySelector('#personalAnswer')?.dataset.level===level&&document.querySelector('#confidenceScore')?.textContent===confidence,{level,confidence});
    assert.equal(await page.locator('#confidenceRing').getAttribute('data-level'),level);
    assert.equal(await page.locator('#refreshButton').isEnabled(),true);
   };
   const refresh=async(next,level,confidence)=>{
    mode=next;const before=requests;
    await page.locator('#refreshButton').click();
    await page.waitForFunction(()=>!document.querySelector('#refreshButton').disabled);
    assert.ok(requests>before);
    await expectLevel(level,confidence);
   };
   const text=id=>page.locator('#'+id).innerText();
   const restrictionState=()=>page.evaluate(()=>({
    value:(()=>{try{return JSON.parse(localStorage.getItem('mackinac-bridge-live:last-status:v1')).level;}catch(e){return localStorage.getItem('mackinac-bridge-live:last-status:v1');}})(),
    history:document.querySelector('#statusHistory').textContent,
    entries:document.querySelectorAll('#statusHistory li').length,
    notifications:window.testNotifications.length,
   }));
   // The first answer, status card, ribbon and confidence label must all say the same thing.
   const expectUnconfirmed=async reason=>{
    await expectLevel('unknown','VERIFY');
    for(const id of ['answerHeadline','ribbonStatus','confidenceLabel'])assert.match(await text(id),/current status unconfirmed/i,id+' at '+width);
    assert.match(await text('planningMode'),/status unconfirmed/i);
    assert.doesNotMatch(await text('officialUpdated'),/verified/i);
    if(reason)assert.match(await text('officialMessage'),reason);
    assert.match(await text('laneSummary'),/unconfirmed/i);
    assert.equal(await page.locator('#statusChangeToast').isHidden(),true);
   };
   const expectVerified=async()=>{
    assert.match(await text('officialUpdated'),/^Verified with the Authority at /);
    assert.match(await text('officialReportTime'),/^Authority report time: Fixture report /);
    assert.match(await text('ribbonTime'),/verified/i);
   };
   await expectLevel('open','CLEAR');
   await expectVerified();
   await page.locator('[data-vehicle="rv"]').click();
   assert.equal(await page.locator('[data-vehicle="rv"]').getAttribute('aria-pressed'),'true');
   await refresh('offline','unknown','VERIFY');
   assert.match(await text('officialMessage'),/previous crossing verdict is no longer current/i);
   assert.match(await text('answerHeadline'),/check the official report/i);
   assert.match(await text('ribbonStatus'),/unavailable/i);
   assert.equal(await page.locator('#statusHistory li').count(),1);
   await page.locator('#statusCard').screenshot({path:path.join(out,'bridge-'+width+'-offline.png'),animations:'disabled'});
   await refresh('open','open','CLEAR');
   assert.equal(await page.locator('[data-vehicle="rv"]').getAttribute('aria-pressed'),'true');
   await refresh('stale','unknown','VERIFY');
   assert.match(await text('officialMessage'),/too old/i);
   assert.equal(await page.locator('#statusHistory li').count(),1);
   // 1. Verified restriction.
   await refresh('closed','closed','CLOSED');
   await expectVerified();
   const freshClosure=await restrictionState();
   assert.equal(freshClosure.value,'closed');
   assert.equal(freshClosure.entries,2);
   assert.equal(freshClosure.notifications,1);
   await page.locator('#statusCard').screenshot({path:path.join(out,'bridge-'+width+'-verified.png'),animations:'disabled'});
   // 2. Latest check failed; an earlier "open" report is held for reference only.
   await refresh('saved-open','unknown','VERIFY');
   await expectUnconfirmed(/latest check with the Bridge Authority did not get a report/i);
   assert.match(await text('officialStatusHeading'),/last available report: fixture: open/i);
   assert.match(await text('officialUpdated'),/last report read .+ not current/i);
   assert.match(await text('officialReportTime'),/reference only/i);
   assert.doesNotMatch(await text('answerList'),/fixture saved lane note/i);
   assert.deepEqual(await restrictionState(),freshClosure,'saved report must not enter history or alter alerts');
   await page.locator('#statusCard').screenshot({path:path.join(out,'bridge-'+width+'-saved.png'),animations:'disabled'});
   // Out of order: a verified copy whose check is older than the failure just shown cannot restore
   // "verified", write history or alert. Its other panels (here, nearby wind) are still applied.
   await refresh('older-verified','unknown','VERIFY');
   await expectUnconfirmed(/latest check with the Bridge Authority did not get a report/i);
   assert.match(await text('officialStatusHeading'),/last available report: fixture: open/i);
   assert.match(await text('nearbyWind'),/12\.3 mph/);
   assert.deepEqual(await restrictionState(),freshClosure,'an older verified copy must not renew history or alert');
   // 3. The reference report has expired.
   await refresh('saved-expired','unknown','VERIFY');
   await expectUnconfirmed(/latest check/i);
   assert.doesNotMatch(await text('officialStatusHeading'),/last available report/i);
   assert.equal(await text('officialReportTime'),'');
   assert.deepEqual(await restrictionState(),freshClosure);
   // Stale edge copy: claims "verified" but its check is past the window on this page's clock.
   // It rests on a check older than the failure already shown, so it changes nothing, not even the reason.
   await refresh('cdn-stale','unknown','VERIFY');
   await expectUnconfirmed(/latest check with the Bridge Authority did not get a report/i);
   assert.deepEqual(await restrictionState(),freshClosure,'a stale verified copy must not renew history or alert');
   // Store unavailable.
   await refresh('store-down','unknown','VERIFY');
   await expectUnconfirmed(/could not confirm a recent check/i);
   assert.deepEqual(await restrictionState(),freshClosure);
   // 4. Fresh verified reopening: exactly one alert.
   await refresh('open-fresh','open','CLEAR');
   await expectVerified();
   assert.match(await text('statusChangeToast'),/official bridge status changed: fixture: open/i);
   const reopened=await restrictionState();
   assert.equal(reopened.value,'open');
   assert.equal(reopened.entries,3);
   assert.equal(reopened.notifications,2,'fresh reopening alerts exactly once');
   // The same check served again (edge cache) changes nothing.
   await refresh('open-same','open','CLEAR');
   assert.deepEqual(await restrictionState(),reopened);
   // An older check arriving late cannot replace the newer one on screen, in history or in alerts.
   await refresh('replay-closed','open','CLEAR');
   assert.deepEqual(await restrictionState(),reopened);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=3,'horizontal overflow at '+width);
   assert.deepEqual(errors,[],'uncaught script errors');
   await page.locator('#statusCard').screenshot({path:path.join(out,'bridge-'+width+'-recovered.png'),animations:'disabled'});
   // Missed scheduled run: a verified answer ends on its own when its window passes, with no new response.
   mode='expiring';
   await page.reload({waitUntil:'domcontentloaded'});
   await expectLevel('open','CLEAR');
   const afterLoad=requests;
   await page.waitForFunction(()=>document.querySelector('#confidenceScore')?.textContent==='VERIFY',null,{timeout:8000});
   assert.equal(requests,afterLoad,'expiry happened without a new request');
   await expectUnconfirmed(/more than 6 minutes old/i);
   assert.match(await text('officialStatusHeading'),/last available report: fixture: open/i);
   assert.deepEqual((await restrictionState()).notifications,0,'reload resets the test counter; expiry never alerts');
   assert.deepEqual(errors,[],'uncaught script errors');
   await page.locator('#statusCard').screenshot({path:path.join(out,'bridge-'+width+'-expired.png'),animations:'disabled'});
   // Chrome for Android throws when Notification is constructed directly. A real verified change must still render as a
   // change, never as "The latest check failed".
   if(width===390){
    const actx=await browser.newContext({viewport:{width,height:900},timezoneId:'America/Detroit',reducedMotion:'reduce',serviceWorkers:'block'});
    let amode='closed';
    await actx.route('**/*',route=>{const u=new URL(route.request().url());
     if(u.origin!==base)return route.abort();
     if(u.pathname==='/api/mackinac')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(fixture(amode))});
     if(u.pathname==='/api/mackinac-media')return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
     return route.continue();});
    const ap=await actx.newPage();const aerr=[];ap.on('pageerror',e=>aerr.push(e.message));
    await ap.addInitScript(()=>{window.Notification=class{static permission='granted';static requestPermission(){return Promise.resolve('granted');}constructor(){throw new TypeError("Failed to construct 'Notification': Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead.");}};localStorage.setItem('mackinac-bridge-live:page-alerts:v1','on');});
    await ap.goto(base+'/mackinac-bridge-live/',{waitUntil:'domcontentloaded'});
    await ap.waitForFunction(()=>document.querySelector('#confidenceScore')?.textContent==='CLOSED');
    amode='open-fresh';
    await ap.locator('#refreshButton').click();
    await ap.waitForFunction(()=>document.querySelector('#confidenceScore')?.textContent==='CLEAR');
    assert.match(await ap.locator('#statusChangeToast').innerText(),/official bridge status changed: fixture: open/i);
    assert.doesNotMatch(await ap.locator('#officialMessage').innerText(),/latest check failed/i);
    assert.deepEqual(aerr,[]);
    await actx.close();
    console.log('MACKINAC_ANDROID_NOTIFICATION_PASS',width,'a throwing Notification constructor no longer turns a real change into a failed check');
   }
   console.log('MACKINAC_STATUS_BROWSER_PASS',width,'verified/offline/stale/verified-closed/failed+saved-open/older-verified-ignored/expired/cdn-stale/store-down/fresh-open/same/replay/auto-expiry; first answer, card and confidence agree; history and alerts accurate; fixture only');
   await page.goto(base+'/mackinac-bridge-tolls/',{waitUntil:'domcontentloaded'});
   const price=async(cash,round,card,cardRound,eligible)=>{
    for(const [id,value] of Object.entries({guideTollTotal:cash,guideRoundTripTotal:round,guideCardOne:card,guideCardReturn:cardRound})){
     assert.equal(await page.locator('#'+id).innerText(),value,id+' at '+width);
    }
    assert.match(await page.locator('#guideMacPassExample').innerText(),eligible?/qualify: \$4\.00/:/does not qualify/);
   };
   await price('$4.00','$8.00','$4.09','$8.18',true);
   await page.locator('#guideTowedAxles').fill('2');
   await price('$8.00','$16.00','$8.18','$16.36',false);
   await page.locator('#guideTollClass').selectOption('other');
   await price('$20.00','$40.00','$20.46','$40.92',false);
   await page.locator('#guideMotorhomeAuto').check();
   await price('$14.00','$28.00','$14.32','$28.64',false);
   await page.locator('#guideTowedAxles').fill('0');
   await price('$10.00','$20.00','$10.23','$20.46',false);
   assert.equal(await page.locator('#guideMotorhomeAuto').isChecked(),false);
   assert.equal(await page.locator('#guideMotorhomeAuto').isEnabled(),false);
   await page.locator('#guideTollClass').selectOption('passenger');
   await price('$4.00','$8.00','$4.09','$8.18',true);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)<=3,'toll horizontal overflow at '+width);
   assert.deepEqual(errors,[],'uncaught script errors');
   await page.locator('#calculator').screenshot({path:path.join(out,'toll-'+width+'.png'),animations:'disabled'});
   console.log('MACKINAC_TOLL_BROWSER_PASS',width,'cash/card/conditional MacPass; towing exception and reset');
   await context.close();
  }
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
