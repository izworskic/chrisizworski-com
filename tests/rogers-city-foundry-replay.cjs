'use strict';
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

const arg=process.argv.indexOf('--source-root');
if(arg<0||!process.argv[arg+1])throw new Error('Missing --source-root.');
const sourceRoot=path.resolve(process.argv[arg+1]);
const publicRoot=path.join(sourceRoot,'public');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon'};
const server=http.createServer((req,res)=>{
  try{
    const pathname=new URL(req.url,'http://127.0.0.1').pathname;
    const file=path.resolve(publicRoot,'.'+decodeURIComponent(pathname));
    if(file!==publicRoot&&!file.startsWith(publicRoot+path.sep)){res.writeHead(403).end();return;}
    let target=file;
    if(fs.existsSync(target)&&fs.statSync(target).isDirectory())target=path.join(target,'index.html');
    if(!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404).end();return;}
    res.setHeader('content-type',mime[path.extname(target)]||'application/octet-stream');
    res.setHeader('cache-control','no-store');
    res.end(fs.readFileSync(target));
  }catch{res.writeHead(400).end();}
});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lVwAAAAASUVORK5CYII=','base64');
const fixedNow=Date.parse(process.env.FOUNDRY_FIXTURE_NOW||new Date().toISOString());
const checkedAt=new Date(fixedNow-30000).toISOString();
const seen=new Date(fixedNow-60000).toISOString();
const localPayload={ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt,
  attribution:[{source:'aishub',credit:'Foundry replay fixture'}],
  vessels:[{mmsi:'123456789',name:'Foundry cargo',seen,source:'aishub',lat:45.4173,lon:-83.7733,shipType:70,speedKnots:0,course:0}]};

async function makePage(browser,origin,aisMode,mapMode,javaScriptEnabled=true){
  const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',javaScriptEnabled});
  await page.route('**/api/freighter-ais*',route=>{
    if(aisMode==='local')return route.fulfill({status:200,json:localPayload});
    if(aisMode==='revoked')return route.fulfill({status:403,json:{ok:false,reason:'display authorization unavailable'}});
    if(aisMode==='down')return route.fulfill({status:503,json:{ok:false}});
    return route.fulfill({status:200,json:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt,attribution:[{source:'aishub',credit:'Foundry replay fixture'}],vessels:[]}});
  });
  await page.route('**/api/carto-basemap-config*',route=>mapMode==='ok'
    ?route.fulfill({status:200,json:{provider:'CARTO',key:'foundry-replay-only'}})
    :route.fulfill({status:503,json:{ok:false}}));
  await page.route('https://**/*',route=>route.request().url().includes('basemaps.cartocdn.com')
    ?route.fulfill({status:200,contentType:'image/png',body:png})
    :route.abort());
  await page.goto(origin+'/rogers-city-freighter-watch/',{waitUntil:'domcontentloaded'});
  return page;
}
async function caseResult(id,fn){
  try{
    const result=await fn();
    if(result&&typeof result.passed==='boolean')return {id,passed:result.passed,observed:result.observed};
    return {id,passed:true,observed:String(result)};
  }catch(error){
    return {id,passed:false,observed:'Observed failure: '+String(error&&error.message||error).slice(0,280)};
  }
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
  try{
    const cases=[];
    cases.push(await caseResult('eligible-report-map-locator',async()=>{
      const page=await makePage(browser,origin,'local','ok');
      try{
        await page.locator('#signal-title').filter({hasText:'1 recent commercial ship report'}).waitFor({timeout:15000});
        await page.locator('#map-stage[data-basemap="ready"]').waitFor({timeout:15000});
        const locator=page.locator('#map-report');
        if(await locator.count()===0)return {passed:false,observed:'The captured baseline has no report-to-map locator; the visitor can inspect the report list but cannot focus the map from that report.'};
        await locator.waitFor({state:'visible',timeout:10000});
        await locator.click();
        await page.locator('#map-ship-detail').filter({hasText:'Foundry cargo'}).waitFor({timeout:10000});
        assert.equal(await page.locator('[data-ship="123456789"]').getAttribute('aria-pressed'),'true');
        assert.equal((await locator.innerText()).trim(),'Locate selected');
        assert.equal(await page.locator('#harbor-map').getAttribute('data-map-scope'),'harbor');
        return {passed:true,observed:'The dedicated locator selects the same eligible MMSI in the report list and map detail, then frames the Harbor map.'};
      }finally{await page.close();}
    }));
    cases.push(await caseResult('viewpoint-reversal',async()=>{
      const page=await makePage(browser,origin,'empty','down');
      try{
        await page.locator('#map-status').filter({hasText:'Basemap unavailable'}).waitFor({timeout:10000});
        await page.locator('[data-place="quarry"]').click();
        await page.locator('#place-detail').filter({hasText:'Quarry View'}).waitFor();
        assert.match(await page.locator('#view-access-link').getAttribute('href'),/Quarry%20View/);
        await page.locator('[data-place="harbor"]').click();
        await page.locator('#place-detail').filter({hasText:'Harbor View Park'}).waitFor();
        assert.match(await page.locator('#view-access-link').getAttribute('href'),/Harbor%20View/);
        assert.equal(await page.locator('[data-place="harbor"]').getAttribute('aria-pressed'),'true');
        assert.equal(await page.locator('[data-place="quarry"]').getAttribute('aria-pressed'),'false');
        return 'A-to-B-to-A viewpoint selection keeps the place detail, pressed state and directions aligned.';
      }finally{await page.close();}
    }));
    cases.push(await caseResult('no-data-map-failure',async()=>{
      const page=await makePage(browser,origin,'down','down');
      try{
        await page.locator('#map-status').filter({hasText:'Basemap unavailable'}).waitFor({timeout:10000});
        await page.waitForFunction(()=>document.querySelector('#ais-status')?.textContent.includes('no unexpired report set'));
        assert.ok(await page.locator('#map-fallback').isVisible());
        assert.ok(await page.locator('#ais-passages').isVisible());
        assert.ok(await page.locator('#view-access-official').isVisible());
        assert.ok(await page.locator('#signal-title').isVisible());
        assert.ok(await page.locator('#ais-answer').isVisible());
        assert.match(await page.locator('#signal-title').innerText(),/Ship reports unavailable/);
        assert.match(await page.locator('#ais-answer').innerText(),/Current activity here is unknown/);
        assert.match(await page.locator('#ship-trip-advice').innerText(),/Check passages before a ship-only trip/);
        const answer=((await page.locator('#signal-title').innerText())+' '+(await page.locator('#ais-answer').innerText())).toLowerCase();
        assert.doesNotMatch(answer,/harbor is empty|port is empty|no ships will arrive/);
        return 'AIS and basemap outages preserve the orientation diagram, access and passage source without claiming an empty harbor.';
      }finally{await page.close();}
    }));
    cases.push(await caseResult('revoked-authorization',async()=>{
      const page=await makePage(browser,origin,'revoked','down');
      try{
        /* #ais-status is a visually hidden accessibility live region by design. */
        await page.waitForFunction(()=>document.querySelector('#ais-status')?.textContent.includes('Display authorization unavailable'));
        assert.ok(await page.locator('#ais-passages').isVisible());
        assert.ok(await page.locator('#signal-title').isVisible());
        assert.ok(await page.locator('#ais-answer').isVisible());
        assert.equal(await page.locator('#ais-vessel-details').isVisible(),false);
        assert.equal((await page.locator('#ais-credit').innerText()).trim(),'');
        if(await page.locator('#map-report').count())assert.equal(await page.locator('#map-report').isVisible(),false);
        return 'A revoked display authorization removes vessel detail and report actions while retaining the original passage source and access path.';
      }finally{await page.close();}
    }));
    cases.push(await caseResult('no-js-access',async()=>{
      const page=await makePage(browser,origin,'empty','down',false);
      try{
        assert.ok(await page.locator('#map-fallback').isVisible());
        assert.ok(await page.locator('#view-access-official').isVisible());
        assert.ok(await page.locator('#view-access-link').isVisible());
        assert.ok(await page.locator('#ais-passages').isVisible());
        return 'Without JavaScript, the visitor still has the viewpoint fallback, official access link, directions and original passage source.';
      }finally{await page.close();}
    }));
    process.stdout.write(JSON.stringify({cases}));
  }finally{
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{process.stderr.write(String(error&&error.stack||error));process.exitCode=1;});
