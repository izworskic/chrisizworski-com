'use strict';
// Comparative lab evidence, not field Core Web Vitals or production AIS performance.
const {chromium}=require('playwright');
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'), assert=require('node:assert/strict');
const out=path.resolve('artifacts/rogers-city');fs.mkdirSync(out,{recursive:true});
const roots={baseline:path.resolve('.calcite-baseline/public'),candidate:path.resolve('public')};
const route='/rogers-city-freighter-watch/';
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
function serve(root){const s=http.createServer((req,res)=>{try{let f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root+path.sep))return res.writeHead(403).end();if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.setHeader('cache-control','no-store');res.end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});return new Promise(resolve=>s.listen(0,'127.0.0.1',()=>resolve({server:s,url:'http://127.0.0.1:'+s.address().port}))); }
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
(async()=>{
 const servers={baseline:await serve(roots.baseline),candidate:await serve(roots.candidate)};
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 const results=[];
 try{
  for(let run=1;run<=3;run++){
   // Alternate order to reduce runner warm-up bias. Same fixture and environment for both revisions.
   for(const key of run%2?['baseline','candidate']:['candidate','baseline']){
    const origin=servers[key].url, context=await browser.newContext({viewport:{width:390,height:900},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'}), p=await context.newPage();
    try{
     await p.route('**/api/freighter-ais?*',async r=>{await new Promise(resolve=>setTimeout(resolve,150));const seen=new Date(Date.now()-60000).toISOString();return r.fulfill({json:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:seen,attribution:[{source:'aishub',credit:'Performance fixture'}],vessels:[{mmsi:'123456789',name:'Fixture cargo',seen,source:'aishub',lat:45.4173,lon:-83.7733,shipType:70,speedKnots:0,course:0}]}});});
     await p.route('**/api/carto-basemap-config',r=>r.fulfill({status:503,json:{}}));
     await p.route('https://**/*',r=>r.abort());
     await p.addInitScript(()=>{window.__qaLcp=null;window.__qaAnswer=null;new PerformanceObserver(l=>{for(const e of l.getEntries()){window.__qaLcp=e.startTime;window.__qaLcpElement={tag:e.element?.tagName??null,id:e.element?.id??null,className:e.element?.getAttribute('class')??null,size:e.size};}}).observe({type:'largest-contentful-paint',buffered:true});const mark=()=>{if(window.__qaAnswer===null&&document.querySelector('#signal-title')?.textContent.includes('1 recent commercial ship report'))window.__qaAnswer=performance.now();};new MutationObserver(mark).observe(document,{subtree:true,childList:true,characterData:true});});
     const cdp=await context.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:75000});await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
     await p.goto(origin+route,{waitUntil:'domcontentloaded'});await p.locator('#signal-title').filter({hasText:'1 recent commercial ship report'}).waitFor({timeout:20000});await p.locator('#map-status').filter({hasText:'Basemap unavailable'}).waitFor();await p.waitForFunction(()=>window.__qaAnswer!==null&&performance.getEntriesByName('first-contentful-paint').length>0);
     const row=await p.evaluate(()=>({answerMs:window.__qaAnswer,fcpMs:performance.getEntriesByName('first-contentful-paint')[0].startTime,lcpMs:window.__qaLcp,lcpElement:window.__qaLcpElement??null,mapTop:Math.round(document.querySelector('#harbor-map').getBoundingClientRect().top),overflow:document.documentElement.scrollWidth>innerWidth,transferredBytes:performance.getEntriesByType('resource').reduce((s,e)=>s+e.transferSize,0),resourceTimings:performance.getEntriesByType('resource').filter(e=>e.initiatorType==='link'||e.initiatorType==='script').map(e=>({name:e.name.split('/').slice(-2).join('/'),initiator:e.initiatorType,startMs:Math.round(e.startTime),responseEndMs:Math.round(e.responseEnd),durationMs:Math.round(e.duration),transferBytes:e.transferSize,bodyBytes:e.decodedBodySize}))}));assert.equal(row.overflow,false);assert.ok(Number.isFinite(row.answerMs)&&row.answerMs<15000,'usable lab answer within 15 seconds under the defined slow scenario');assert.ok(await p.locator('#ais-refresh').isVisible());
     await p.locator('[data-place=quarry]').tap();assert.equal(await p.locator('[data-place=quarry]').getAttribute('aria-pressed'),'true');await p.locator('[data-place=harbor]').tap();assert.equal(await p.locator('[data-place=harbor]').getAttribute('aria-pressed'),'true');
     assert.match(await p.locator('#place-detail').innerText(),/Harbor View/);
     if(run===1)await p.screenshot({path:out+'/'+key+'-slow-touch.png',fullPage:true});results.push({key,run,...row});
    }finally{await context.close();}
   }
  }
  // Capture the same failure-state first screen for the candidate and two neighboring tools.
  // These are source-rendered screenshots, not evidence of real provider or camera delivery.
  for(const width of [360,390,768,1280,1440])for(const slug of ['rogers-city-freighter-watch','sturgeon-bay-ship-watch','marquette-ore-dock']){
   const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});try{await p.route('**/api/**',r=>r.fulfill({status:503,json:{}}));await p.route('https://**/*',r=>r.abort());await p.goto(servers.candidate.url+'/'+slug+'/',{waitUntil:'domcontentloaded'});await p.waitForTimeout(600);await p.screenshot({path:out+'/compare-'+slug+'-'+width+'.png'});}finally{await p.close();}
  }
  const medians={};for(const key of Object.keys(roots)){const subset=results.filter(r=>r.key===key);medians[key]={};for(const metric of ['answerMs','fcpMs','lcpMs','mapTop','transferredBytes']){const values=subset.map(r=>r[metric]).filter(Number.isFinite);medians[key][metric]=values.length?median(values):null;}}
  // Matched source-rendered first screens against the pre-redesign main. No production claims.
  const firstScreens=[];
  for(const width of [360,390,768,1280,1440])for(const key of ['baseline','candidate']){
    const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
    try{
      await p.route('**/api/**',r=>r.fulfill({status:503,json:{}}));
      await p.route('https://**/*',r=>r.abort());
      await p.goto(servers[key].url+route,{waitUntil:'domcontentloaded'});
      await p.locator('#map-status').filter({hasText:'Basemap unavailable'}).waitFor();
      await p.locator('#ais-status').filter({hasText:'no unexpired report set'}).waitFor({state:'attached'});
      const row=await p.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();return {choiceTop:Math.round(rect('.choice').top),accessBottom:Math.round(rect('#view-access-official').bottom),mapStageTop:Math.round(rect('#map-stage').top),signalHeight:Math.round(rect('.signal').height),overflow:document.documentElement.scrollWidth>innerWidth};});
      assert.equal(row.overflow,false);
      const file='level5-'+key+'-'+width+'.png';await p.screenshot({path:out+'/'+file});
      firstScreens.push({key,width,file,...row});
    }finally{await p.close();}
  }
  const evidence={baseline:'a6a9b53101b9e9d07f01355e8fc8b9fc672ad09d',firstScreens,conditions:'Three paired cold contexts; 390px touch, 4x CPU, 150ms latency, 1.6Mbps down, 0.6Mbps up. Local HTTP source files, external requests blocked, deliberate fresh AIS fixture, map unavailable. Not field metrics, production network or ad-serving evidence.',results,medians};
  fs.writeFileSync(out+'/performance-comparison.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));console.log('Slow-device comparative evidence and touch reversal completed; assess actual measured changes before awarding score.');
 }finally{await browser.close();for(const s of Object.values(servers))s.server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
