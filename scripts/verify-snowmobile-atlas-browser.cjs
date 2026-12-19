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
// Exercise a Lower Peninsula ride independently of the Keweenaw fixture.
async function trailhead(browser,width,errors){
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:width<900});
  page.setDefaultTimeout(7000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date(at));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});
  });
  let inventory=0,unavailable=false;
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin)return r.abort();
    if(u.pathname==='/api/snowmobile-parking'){
      inventory++;
      return r.fulfill({json:{sourceRecords:1,sourceCheckedAt:at,accessStatus:'NOT_VERIFIED',sites:[
        {id:28,lat:44.66257,lon:-84.76726,name:'Snowmobile Trail LP 7',directionsNote:'Snowmobile Parking / ORV Parking NW of Int of M72 and South Blue Bear Trail'}]}});
    }
    if(!u.pathname.startsWith('/api/'))return r.continue();
    if(unavailable||u.pathname!=='/api/snowmobile'||u.searchParams.get('region')!=='grayling-gaylord')
      return r.fulfill({status:503,json:{error:'Unavailable'}});
    const features=['LP 7','LP 79','LP 7A'].map((trailNetwork,i)=>({type:'Feature',
      geometry:{type:'LineString',coordinates:[[-84.772,44.662+i*.01],[-84.763,44.666+i*.01]]},
      properties:{id:'test-'+i,trailNetwork,band:'UNKNOWN',groomingSponsor:i?'2570 Snow Different Sponsor':'2570 Snow Greater Grayling Snowmobile Association'}}));
    return r.fulfill({json:{generatedAt:at,season:{active:true},region:{
      key:'grayling-gaylord',route:{},legacyCorridor:true,closures:{verified:false},
      mapCenter:[44.66,-84.76],scoredGeometry:{type:'FeatureCollection',features},
      routeJunctions:{type:'FeatureCollection',features:[]},weather:{},reports:{},segments:[]}}});
  });
  await page.goto(url);
  await page.locator('#trail-towns summary').click();
  assert.equal(await page.locator('#trail-towns a').count(),27);
  await page.locator('#trail-towns').getByText('Frederic',{exact:true}).click();
  const picker=page.locator('#k-town');
  await page.waitForFunction(()=>document.querySelector('#k-town')?.disabled===false);
  assert.equal(await picker.inputValue(),'frederic');
  assert.equal(await page.locator('#k-selection a').getAttribute('href'),'#trail-conditions-near-frederic');
  await page.evaluate(()=>history.replaceState(null,'','?origin=private&town=frederic#map'));
  await picker.selectOption('trail-7');
  const selection=page.locator('#k-selection');
  assert.match(await selection.innerText(),/LP 7 · 1 mapped segment · Closure feed unverified/);
  await selection.locator('summary').click();
  assert.match(await selection.innerText(),/Greater Grayling Snowmobile Association/);
  await page.locator('#map-share').click();
  assert.equal(await page.evaluate(()=>window.copied),url+'regions/grayling-gaylord.html?trail=7#map');
  await page.locator('#map-expand').click();
  await page.locator('#trail-screen[open] #map').waitFor();
  const geometry=await page.evaluate(()=>{
    const map=document.querySelector('#map').getBoundingClientRect();
    const links=document.querySelector('#selection-resources').getBoundingClientRect();
    return {height:map.height,bottom:map.bottom,links:links.top,screen:innerHeight};
  });
  assert.ok(geometry.height>400&&geometry.height>=geometry.screen*.65&&geometry.links>=geometry.bottom,JSON.stringify(geometry));
  await page.keyboard.press('Escape');
  await page.locator('#trail-screen').waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement.id==='map-expand');
  assert.equal(await picker.inputValue(),'trail-7');
  assert.ok(await selection.locator('details[open]').isVisible());
  await selection.getByText('Check parking').click();
  await page.locator('.parking-card.trail-paired').waitFor();
  assert.match(await page.locator('#parking-match').innerText(),/LP 7 · 1 county-map parking listing first/);
  assert.equal(inventory,1);
  await picker.selectOption('trail-7A');
  assert.equal(await selection.locator('details').count(),0,'a reassigned sponsor must not inherit a club link');
  assert.match(await page.locator('#parking-match').innerText(),/No exact county-map listing for LP 7A/);
  assert.equal(await page.locator('.parking-card.trail-paired').count(),0);
  assert.equal(await page.locator('#routeStops li').count(),0);
  await page.locator('#map-reset').click();
  assert.equal(await picker.inputValue(),'');
  assert.equal(await selection.isVisible(),false);
  assert.equal(await page.locator('#map .sled-number').count()>0,true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  unavailable=true;
  await page.reload();
  await page.locator('#map-status button').waitFor();
  assert.ok(await picker.isDisabled());
  assert.ok(await page.locator('#map .map-unavailable a').first().isVisible());
  assert.match(await page.locator('#closureVerify').innerText(),/unavailable/);
  assert.ok(await page.locator('#map-share').isHidden());
  await page.close();
  console.log('PASS',width,'trail town, LP suffixes, club identity, share privacy, dialog, parking and unavailable data');
}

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
    for(const width of [390,1440])await trailhead(browser,width,errors);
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
