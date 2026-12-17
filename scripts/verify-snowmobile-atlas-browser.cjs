#!/usr/bin/env node
// Run against a local build on port 4173. All external requests and live APIs are intercepted.
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin='http://127.0.0.1:4173';
const url=origin+'/snowmobile/';
const selected='keweenaw-copper-country';
const at='2026-12-17T13:00:00Z';
const data={season:{active:true},generatedAt:at,statewide:{closuresVerified:true},
  regions:[{key:selected,shortLabel:'Keweenaw',label:'Keweenaw',hubTown:'Houghton',
    restrictions:{complete:true,checkedSegments:5,matchedSegments:1,trails:['UP 8']},
    route:{band:'CLOSED',routeState:'ROUTE_BROKEN'}}]};
const snow={checked:at,dates:['2026-12-16','2026-12-17'],
  rows:[{name:'Test hill',lat:47.12,lon:-88.57,days:[[7,0],[7,2]]}]};
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
  try{
    const errors=[];
    for(const width of [360,390,768,1440]){
      const p=await browser.newPage({viewport:{width,height:844},hasTouch:width<900});
      p.on('pageerror',e=>errors.push(e.message));
      await p.clock.setFixedTime(new Date(at));
      let mode='hold',resolve;
      const hold=new Promise(r=>resolve=r);
      await p.route('**/*',async r=>{
        const u=new URL(r.request().url());
        if(u.origin!==origin)return r.abort();
        if(mode==='no-leaflet'&&u.pathname.endsWith('/leaflet.js'))return r.abort();
        if(u.pathname==='/api/snowmobile'){
          if(u.searchParams.has('region')){
            const features=[-89,-88.5].map((x,i)=>({type:'Feature',
              geometry:{type:'LineString',coordinates:[[x,46.4],[x+.03,46.45]]},
              properties:{id:'segment-'+i,trailNetwork:'UP 8',groomingSponsor:'1149 Snow Keweenaw Trails Services Inc',band:'CLOSED',reasons:['Reported restriction '+(i+1)]}}));
            return r.fulfill({json:{generatedAt:mode==='stale'?'2026-12-17T11:00:00Z':at,season:data.season,region:{...data.regions[0],
              mapCenter:[46.4,-89],closures:{verified:true,matched:{features:[]}},
              scoredGeometry:{type:'FeatureCollection',features},routeJunctions:{type:'FeatureCollection',features:[]},
              weather:{},segments:[],reports:[]}}});
          }
          if(mode==='hold')await hold;
          if(mode==='valid')return r.fulfill({json:data});
          if(mode==='stale')return r.fulfill({json:{...data,generatedAt:'2026-12-17T11:00:00Z'}});
          return r.fulfill({status:503,json:{error:'simulated outage'}});
        }
        if(u.pathname==='/api/michigan-snow-depth'&&mode==='valid')return r.fulfill({json:snow});
        if(u.pathname.startsWith('/api/'))return r.fulfill({status:503,json:{}});
        return r.continue();
      });
      await p.goto(url,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>document.querySelector('.sled-overview')?.naturalWidth>0);
      const map=p.locator('#state-map'),pins=map.locator('.pin-label');
      assert.ok((await map.boundingBox()).y<420);
      assert.equal(await pins.count(),7);
      assert.equal(await map.locator('img.leaflet-tile').count(),0);
      assert.match(await p.locator('#ride-answer').innerText(),/Checking/);
      const keys=await p.locator('#ride-region option').evaluateAll(list=>list.map(x=>x.value));
      for(const [index,key] of keys.entries()){
        const box=await pins.nth(index).boundingBox(),bounds=await map.boundingBox();
        assert.ok(box.x>=bounds.x&&box.x+box.width<=bounds.x+bounds.width,'town clipped at '+width+' '+key);
        if(width<900)await pins.nth(index).tap({timeout:3000});
        else await pins.nth(index).click({timeout:3000});
        assert.equal(await p.locator('#ride-region').inputValue(),key);
        const base='/snowmobile/regions/'+key+'.html';
        assert.equal(await p.locator('#ride-open').getAttribute('href'),base+'#map');
        assert.equal(await p.locator('#ride-parking').getAttribute('href'),base+'#parkingPlanner');
      }
      await p.goBack();
      assert.equal(await p.locator('#ride-region').inputValue(),keys.at(-2));
      await map.locator('.sled-pin').nth(keys.indexOf(selected)).press('Enter');
      assert.ok(p.url().endsWith('#ride-'+selected));
      mode='failed';resolve();
      await p.locator('#ride-retry').waitFor();
      assert.match(await p.locator('#ride-answer').innerText(),/unavailable/);
      await p.locator('#atlas-roads').click();
      await p.locator('#atlas-status').waitFor();
      assert.match(await p.locator('#atlas-status').innerText(),/overview is back/);
      assert.equal(await map.locator('.sled-pin').count(),7);
      await map.locator('.leaflet-control-zoom-in').click();
      await p.locator('#atlas-fit').click();
      if(width<900){
        await p.locator('#atlas-move').tap();
        assert.equal(await p.locator('#atlas-move').getAttribute('aria-pressed'),'true');
        await p.locator('#atlas-move').tap();
      }
      mode='valid';await p.locator('#ride-retry').click();
      const notice=p.locator('.ride-restrictions a');
      await notice.waitFor({timeout:4500});
      assert.match(await notice.getAttribute('href'),/#restriction-UP%208$/);
      await p.getByText(/without adding depth/).waitFor();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(width===390||width===1440){
        await notice.click();
        const lines=p.locator('#map .restriction-focus');
        await lines.first().waitFor({timeout:6000,state:'attached'});
        assert.equal(await lines.count(),2);
        await p.getByRole('button',{name:'Show notice 2 on map'}).click();
        assert.equal(await lines.count(),1);
        assert.match(await p.locator('#restriction-label').innerText(),/UP 8.*Notice 2/);
        await p.locator('#map-reset').click();
        assert.equal(await lines.count(),0);
        assert.equal(await p.locator('#restriction-detail').isVisible(),false);
        const pick=p.locator('#k-town');
        await pick.selectOption('trail-8');
        assert.ok(p.url().endsWith('?trail=8#map'));
        assert.match(await p.locator('#k-selection').innerText(),/UP 8.*2 mapped segments/);
        await pick.selectOption('club-1149');
        assert.ok(p.url().endsWith('?club=1149#map'));
        assert.match(await p.locator('.k-share textarea').inputValue(),/embed\/keweenaw\/\?club=1149/);
        const requests=[];
        const collect=req=>requests.push(req.url());
        p.on('request',collect);
        const widget=origin+'/embed/keweenaw/?club=1149';
        await p.goto(widget);
        await p.locator('#map .sled-number').first().waitFor({timeout:5000});
        assert.match(await p.locator('#stamp').innerText(),/Michigan DNR/);
        assert.match(await p.locator('#full').getAttribute('href'),/utm_source=embed.*club=1149#map/);
        assert.equal(await p.locator('meta[name="robots"]').getAttribute('content'),'noindex,follow');
        assert.equal(await p.locator('script[src*="gtag"],script[src*="adsbygoogle"]').count(),0);
        assert.ok(requests.every(u=>u.startsWith(origin+'/')&&!/analytics|adsbygoogle|network-ads|ai-referral/.test(u)));
        p.off('request',collect);
        mode='stale';await p.reload();
        await p.getByText(/Map update unavailable/).waitFor({timeout:5000});
        assert.ok(!await p.locator('#map').isVisible()&&await p.locator('#full').isVisible());
        mode='valid';await p.goto(url+'#ride-'+selected);
      }
      mode='stale';await p.reload();
      await p.locator('#ride-retry').waitFor();
      assert.equal(await notice.count(),0);
      assert.match(await p.locator('#ride-answer').innerText(),/unavailable/);
      mode='no-leaflet';await p.reload();
      await p.locator('#state-map .atlas-original').waitFor();
      await p.locator('#ride-region').selectOption(keys[0]);
      assert.ok((await p.locator('#ride-open').getAttribute('href')).includes(keys[0]));
      await p.close();
      console.log('PASS',width,'startup without reports, seven pins, Back, keyboard, fallback, zoom, retry, stale evidence and missing Leaflet');
    }
    const plain=await browser.newPage({javaScriptEnabled:false});
    await plain.route('https://**',r=>r.abort());
    await plain.goto(url);
    assert.equal(await plain.locator('#region-directory a[href*="/snowmobile/regions/"]').count(),7);
    assert.ok(await plain.locator('#state-map .atlas-original').isVisible());
    assert.deepEqual(errors,[]);
    console.log('PASS static overview and regional directory, no script errors');
  }finally{await browser.close();}
}
module.exports=run;
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});
