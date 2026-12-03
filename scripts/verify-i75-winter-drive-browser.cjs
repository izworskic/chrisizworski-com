'use strict';
// Experience regression on the real authored page using bounded synthetic provider responses.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const base = path.resolve('public');
const route = '/michigan-winter-weekends/';
const when = '2026-12-03T17:00:00Z';
const alerts = {type:'FeatureCollection',features:[{
  id:'fixture-west',properties:{event:'Winter Storm Warning',status:'Actual',messageType:'Alert',
  sent:'2026-12-03T16:00:00Z',expires:'2026-12-03T18:00:00Z',severity:'Severe',
  headline:'Synthetic test bulletin',geocode:{UGC:['MIC129']}}
}]};
const bridge = {fetched_at:when,official:{available:true,level:'escort',title:'Escort required',
  message:'Synthetic restrictions: high-profile vehicles need an escort.',updated_text:'Dec 3, 11:32 AM'}};
const types = {'.html':'text/html','.css':'text/css','.js':'text/javascript'};
const server = http.createServer(async (req,res) => {
  try {
    const u = new URL(req.url,'http://localhost');
    const p = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
    const f = path.resolve(base,'.'+p);
    if (!f.startsWith(base+'/')) { res.writeHead(404).end(); return; }
    const data = await fs.readFile(f);
    res.writeHead(200,{'content-type':types[path.extname(f)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
async function run() {
  await new Promise(r => server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:' + server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.PILOT_CHROMIUM ? {executablePath:process.env.PILOT_CHROMIUM,args:['--no-sandbox']} : {})});
  const loc = n => '[data-drive-segment="' + n + '"]';
  try {
    for (const width of [390,1280]) {
      const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
      let weatherLoads=0, bridgeLoads=0, failure=false;
      await p.addInitScript(({when}) => Date.now = () => new Date(when).getTime(),{when});
      await p.route('**/*',async r => {
        const u=new URL(r.request().url());
        if (u.hostname==='api.weather.gov') {
          weatherLoads++;
          return failure ? r.fulfill({status:503,body:'unavailable'}) : r.fulfill({
            headers:{'access-control-allow-origin':'*','content-type':'application/geo+json'},body:JSON.stringify(alerts)});
        }
        if (u.pathname==='/api/mackinac') {
          bridgeLoads++;
          return r.fulfill({json:failure?{...bridge,fetched_at:'2026-12-03T16:00:00Z'}:bridge});
        }
        return u.origin===url ? r.continue() : r.abort();
      });
      await p.goto(url+route);
      assert.equal(weatherLoads,0);
      assert.equal(bridgeLoads,0);
      await p.getByRole('link',{name:'Check the I‑75 drive'}).press('Enter');
      assert.match(p.url(),/#i75-winter-drive$/);
      const panel=p.locator('#i75-winter-drive');
      assert.equal(await panel.getByRole('link',{name:'Mi Drive cameras & incidents'}).count(),4);
      const refresh=panel.getByRole('button',{name:'Check live alerts'});
      await refresh.press('Enter');
      await panel.getByText('Escort required',{exact:true}).waitFor();
      await panel.getByText('Winter Storm Warning',{exact:true}).waitFor();
      assert.match(await p.locator(loc('west')).innerText(),/Synthetic test bulletin .*Issued .*bulletin valid through/s);
      for (const section of ['bay','north','straits']) {
        assert.match(await p.locator(loc(section)).innerText(),/No matching/);
        assert.doesNotMatch(await p.locator(loc(section)).innerText(),/Winter Storm Warning/);
      }
      assert.equal(weatherLoads,1);
      assert.equal(bridgeLoads,1);
      const bounds=await panel.boundingBox();
      assert.ok(bounds.x >= -1 && bounds.x+bounds.width <= width+1);
      const columns=await panel.locator('.drive-segments').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);
      assert.equal(columns,width<680?1:2);
      if(process.env.PILOT_SCREENSHOTS) await panel.screenshot({path:process.env.PILOT_SCREENSHOTS+'/i75-'+width+'.png'});
      failure=true;
      await refresh.press('Enter');
      await panel.getByText('Live weather and bridge evidence is unavailable.',{exact:false}).waitFor();
      assert.match(await panel.locator('[data-drive-bridge]').innerText(),/could not be verified/);
      assert.match(await p.locator(loc('west')).innerText(),/coverage unavailable/);
      assert.equal(weatherLoads,2);
      assert.equal(bridgeLoads,2);
      console.log(width+'px: one direct hero link, four separate road links, scoped bulletin and bridge restriction, stale/outage fail closed');
      await p.close();
    }
    for (const reason of ['bulletin','bridge']) {
      const p=await browser.newPage({viewport:{width:390,height:900}});
      await p.addInitScript(({when}) => { window.pilotTestNow = new Date(when).getTime(); Date.now = () => window.pilotTestNow; },{when});
      const scoped = JSON.parse(JSON.stringify(alerts));
      if (reason === 'bulletin') scoped.features[0].properties.expires='2026-12-03T17:00:30Z';
      const memo = {...bridge,fetched_at:reason === 'bridge' ? '2026-12-03T16:56:00Z' : when};
      await p.route('**/*',async r => {
        const u=new URL(r.request().url());
        if (u.hostname==='api.weather.gov') return r.fulfill({headers:{'access-control-allow-origin':'*'},json:scoped});
        if (u.pathname==='/api/mackinac') return r.fulfill({json:memo});
        return u.origin===url ? r.continue() : r.abort();
      });
      await p.goto(url+route);
      await p.getByRole('button',{name:'Check live alerts'}).click();
      const panel=p.locator('#i75-winter-drive');
      await panel.getByText('Escort required',{exact:true}).waitFor();
      await panel.getByText('Winter Storm Warning',{exact:true}).waitFor();
      await p.evaluate(reason => {
        window.pilotTestNow += reason === 'bulletin' ? 30_000 : 60_000;
        document.dispatchEvent(new Event('visibilitychange'));
      },reason);
      await panel.getByText('This check expired.',{exact:false}).waitFor();
      assert.equal(await panel.getByText('Escort required',{exact:true}).count(),0);
      assert.equal(await panel.getByText('Winter Storm Warning',{exact:true}).count(),0);
      console.log(reason+' deadline: stale status is removed before the local five-minute cap');
      await p.close();
    }
    const c=await browser.newContext({javaScriptEnabled:false});
    const p=await c.newPage();
    await p.route('**/*',r=>r.request().url().startsWith(url + '/') ? r.continue() : r.abort());
    await p.goto(url+route);
    assert.equal(await p.locator('#i75-winter-drive .drive-segments a').count(),4);
    assert.equal(await p.locator('[data-drive-refresh]').isVisible(),false);
    console.log('No JavaScript: four MDOT links and separate authority handoff remain.');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
