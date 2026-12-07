const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const { chromium }=require('playwright');
const dir=path.resolve('public');
const run=process.env.SAGINAW_SHIP_MAP_ORIGIN||'https://chrisizworski.com';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png'};
const tile=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Z1sAAAAASUVORK5CYII=','base64');
const photo='/saginaw-river-ship-watch/';
async function create(b, width, opts={}) {
 const pg=await b.newPage({viewport:{width,height:850},javaScriptEnabled:!opts.nojs,ignoreHTTPSErrors:true});
 pg.setDefaultTimeout(8000);
 const evidence={tiles:0,cams:0,live:0,photos:0};
 await pg.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname.endsWith('cartocdn.com')){
     evidence.tiles++;
     if(opts.realTiles)return route.continue();
     return opts.failTiles?route.abort():route.fulfill({body:tile,contentType:'image/png',status:200});
   }
   if(u.hostname.endsWith('youtube-nocookie.com')){evidence.cams++;return route.abort();}
   if(u.origin!==run)return route.abort();
   if(u.pathname==='/api/carto-basemap-config') {
     if(opts.realTiles)return route.continue();
     return opts.failTiles?route.fulfill({status:503,body:''}):route.fulfill({contentType:'application/json',body:'{"key":"fixture-only"}'});
   }
   if(u.pathname.startsWith('/api/')){evidence.live++;return route.abort();}
   if(u.pathname.endsWith('.webp'))evidence.photos++;
   if(opts.noLeaflet&&u.pathname.includes('leaflet-1.9.4.js'))return route.abort();
   if(opts.noArchive&&u.pathname.endsWith('/replays.json'))return route.fulfill({status:503,body:''});
   const source=path.resolve(dir,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
   if(!source.startsWith(dir+path.sep))return route.abort();
   try{return route.fulfill({body:await fs.readFile(source),contentType:mime[path.extname(source)]||'application/octet-stream',status:200});}
   catch{return route.fulfill({status:404,body:''});}
 });
 await pg.goto(run+photo,{waitUntil:'domcontentloaded'});
 return {pg,evidence};
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,proxy:process.env.SAGINAW_REAL_CARTO&&process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY}:undefined,args:['--no-sandbox','--ignore-certificate-errors']});
 try {
  for(const width of [360,390,768,1280,1440]){
   const {pg,evidence}=await create(b,width,{realTiles:!!process.env.SAGINAW_REAL_CARTO});
   await pg.getByRole('button',{name:/Algoma Intrepid/}).waitFor();
   await pg.waitForFunction(()=>document.querySelectorAll('.river-pin').length===3);
   await pg.getByText('CARTO · local USGS riverbanks',{exact:true}).waitFor({timeout:16000});
   if(process.env.SAGINAW_REAL_CARTO)await pg.waitForFunction(()=>[...document.querySelectorAll('#river-map .leaflet-tile-loaded')].some(i=>i.naturalWidth>32));
   assert.equal(evidence.live,0);assert.equal(evidence.cams,0);assert.equal(evidence.photos,0);
   assert.equal(await pg.locator('.river-ship').count(),0);
   assert.equal(await pg.locator('body').evaluate(el=>el.scrollWidth),width);
   const mapTop=await pg.locator('#river-map').evaluate(el=>el.getBoundingClientRect().top);assert.ok(mapTop<410);
   if(process.env.SAGINAW_SCREEN_DIR&&(width===390||width===1280))await pg.screenshot({path:process.env.SAGINAW_SCREEN_DIR+'/today-'+width+'.png',fullPage:true});
   await pg.getByRole('button',{name:/Algoma Intrepid/}).click();
   assert.match(await pg.locator('#map-chip').innerText(),/Historical NOAA AIS/);
   assert.match(await pg.locator('#ship-stats').innerText(),/650 ft reported/);
   assert.match(await pg.locator('#decision-title').innerText(),/Passed Wenonah Park upstream/);
   assert.match(await pg.locator('#crossing-evidence').innerText(),/2025/);
   assert.ok(await pg.locator('#crossing-evidence').isVisible());
   await pg.waitForFunction(()=>document.querySelector('#ship-image').naturalWidth>0);
   assert.equal(await pg.locator('.river-ship svg').count(),1);
   assert.equal(await pg.locator('.river-ship').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
   assert.equal(await pg.locator('.river-ship .ship-hull').evaluate(e=>getComputedStyle(e).fill),'rgb(185, 87, 42)');
   assert.equal(await pg.locator('.river-ship .ship-window').first().evaluate(e=>getComputedStyle(e).fill),'rgb(36, 72, 84)');
   assert.equal(await pg.locator('.river-ship .ship-hatch').first().evaluate(e=>getComputedStyle(e).fill),'rgb(211, 229, 222)');
   await pg.locator('.river-ship').click();await pg.locator('.river-popup img').waitFor();
   assert.match(await pg.locator('.river-popup').innerText(),/Historical AIS/);
   await pg.locator('.leaflet-popup-close-button').click();
   const one=await pg.locator('.river-ship').getAttribute('style');await pg.getByRole('button',{name:'Next AIS fix'}).click();assert.notEqual(await pg.locator('.river-ship').getAttribute('style'),one);
   await pg.getByRole('button',{name:/American Courage/}).click();assert.match(await pg.locator('#ship-result').innerText(),/does not cross Wenonah Park/);
   assert.match(await pg.locator('#decision-title').innerText(),/No downtown crossing/);
   assert.equal(await pg.locator('#spot-name').innerText(),'Smith Park');
   const smithSearch=new URL(await pg.getByRole('link',{name:'Find on Google Maps ↗',exact:true}).getAttribute('href'));
   assert.equal(smithSearch.pathname,'/maps/search/');
   assert.equal(smithSearch.searchParams.get('query'),'Smith Park Boat Launch, Essexville, Michigan');
   await pg.getByRole('button',{name:/Smith Park/}).click();assert.equal(await pg.locator('#spot-name').innerText(),'Smith Park');
   await pg.getByRole('button',{name:/Algoma Compass/}).click();assert.match(await pg.locator('#ship-stats').innerText(),/679 ft reported/);
   if(process.env.SAGINAW_REAL_CARTO)await pg.getByText('CARTO · local USGS riverbanks',{exact:true}).waitFor({timeout:16000});
   if(process.env.SAGINAW_SCREEN_DIR&&(width===390||width===1280))await pg.screenshot({path:process.env.SAGINAW_SCREEN_DIR+'/selected-'+width+'.png',fullPage:true});
   await pg.getByRole('button',{name:'Return to today'}).click();
   assert.equal(await pg.locator('.river-ship').count(),0);assert.match(await pg.locator('#map-chip').innerText(),/no live vessel overlay/);
   assert.equal(await pg.locator('#crossing-evidence').isVisible(),false);
   assert.equal(await pg.locator('#decision-title').innerText(),'Downtown or downriver?');
   await pg.getByRole('button',{name:'Load camera here'}).click();
   await pg.locator('iframe[title*="lower-river"]').waitFor();
   assert.match(await pg.locator('iframe[title*="lower-river"]').getAttribute('src'),/zWohYnhiBpg/);
   await pg.getByRole('button',{name:'Close camera'}).click();assert.equal(await pg.locator('iframe').count(),0);
   console.log(width,'PASS', 'map top',mapTop,'tiles',evidence.tiles,'map source',await pg.locator('#map-source').innerText());
   await pg.close();
  }
  const tiles=await create(b,390,{failTiles:true});await tiles.pg.getByText('Local USGS riverbanks · CARTO unavailable',{exact:true}).waitFor();await tiles.pg.waitForFunction(()=>document.querySelectorAll('.river-pin').length===3);await tiles.pg.close();
  const fallback=await create(b,390,{noLeaflet:true,noArchive:true});await fallback.pg.getByText(/Recorded ships are unavailable/).waitFor();assert.ok(await fallback.pg.getByRole('link',{name:'Current passage reports ↗'}).isVisible());await fallback.pg.close();
  const bare=await create(b,390,{nojs:true});assert.ok(await bare.pg.getByText('No verified live crossing window').isVisible());assert.ok(await bare.pg.getByRole('link',{name:'Open camera on YouTube ↗'}).isVisible());assert.equal(bare.evidence.live,0);
  await bare.pg.locator('details.references summary').click();
  for(const [name,query] of [
    ['Wenonah Park','Wenonah Park, Bay City, Michigan'],
    ['Veterans Memorial Park','Veterans Memorial Park, Bay City, Michigan'],
    ['Smith Park','Smith Park Boat Launch, Essexville, Michigan'],
  ]){
    const link=bare.pg.getByRole('link',{name:`Find ${name} on Google Maps ↗`,exact:true});
    assert.ok(await link.isVisible(),name+' has a usable no-JS place search');
    const url=new URL(await link.getAttribute('href'));
    assert.equal(url.origin,'https://www.google.com');assert.equal(url.pathname,'/maps/search/');assert.equal(url.searchParams.get('api'),'1');assert.equal(url.searchParams.get('query'),query);
  }
  await bare.pg.close();
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
