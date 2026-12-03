'use strict';
// Exact source checkouts for pilots; public browser capture for the established references.
const assert=require('node:assert/strict'), fs=require('node:fs/promises'), path=require('node:path');
const {chromium}=require('playwright');
const origin='https://chrisizworski.com';
const out=path.resolve(process.env.MARQUETTE_EVIDENCE||'artifacts/marquette-comparison');
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg'};
const candidates=[
 {name:'marquette-before',root:process.env.MARQUETTE_BEFORE,route:'/marquette-ore-dock/',map:'#map-frame',select:'.map-ship'},
 {name:'marquette-after',root:process.cwd(),route:'/marquette-ore-dock/',map:'#map-frame',select:'.map-ship'},
 {name:'bay-city-reference',root:process.env.BAY_CITY_REFERENCE,route:'/saginaw-river-ship-watch/',map:'#river-map',select:'button[data-archive]'},
 {name:'soo-reference',route:'/soo-locks/',map:'#sooVesselMap'},
 {name:'duluth-reference',route:'/duluth-canal-park/',map:'#duluthVesselMap'}
];
async function actualTiles(page,map){
 await page.locator(map).waitFor({state:'visible',timeout:20000});
 await page.waitForFunction(sel=>[...document.querySelectorAll(sel+' img.leaflet-tile-loaded')].some(i=>i.complete&&i.naturalWidth>32),map,{timeout:25000});
}
async function setupLocal(page,root){
 const publicRoot=path.resolve(root,'public');
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname.endsWith('.basemaps.cartocdn.com')||u.hostname==='thumb.wikimedia.org')return route.continue();
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/api/carto-basemap-config')return route.continue();
  if(u.pathname.startsWith('/api/'))return route.abort();
  const file=path.resolve(publicRoot,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(publicRoot+path.sep))return route.abort();
  try{return route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}
  catch{return route.fulfill({status:404,body:''});}
 });
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 assert.ok(process.env.MARQUETTE_BEFORE&&process.env.BAY_CITY_REFERENCE,'comparison checkouts required');
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
 const report=[];
 try{
  for(const item of candidates)for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
   const page=await browser.newPage({viewport,reducedMotion:'reduce'});
   const id=item.name+'-'+viewport.width;
   let result={id,environment:item.root?'exact local checkout; real configured CARTO':'public site',viewport,tiles:'NOT VERIFIED',selection:'NOT MEASURED',photo:'NOT MEASURED'};
   try{
    if(item.root)await setupLocal(page,item.root);
    await page.goto(origin+item.route,{waitUntil:'domcontentloaded',timeout:30000});
    await page.locator(item.map).waitFor({state:'visible',timeout:20000});
    if(item.select){
     const selector=page.locator(item.select).first();
     await selector.waitFor({state:'visible',timeout:15000});
     // Bay City starts in its shore-only mode; choose its historical ship.
     if(item.name==='bay-city-reference')await selector.click();
    }
    try{
     await actualTiles(page,item.map);
     if(item.name.startsWith('marquette'))await page.locator('#map-frame.carto-active').waitFor({timeout:15000});
     result.tiles='REAL DECODED CARTO/LEAFLET PIXELS';
    }catch{result.tiles='NOT VERIFIED (no decoded active tile batch)';}
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:path.join(out,id+'-entry.png')});
    if(item.name.startsWith('marquette')){
     await page.locator('.map-ship').first().click();
     assert.match(await page.locator('#vessel-inspector').innerText(),/GREAT REPUBLIC/);
     result.selection='GREAT REPUBLIC selected';
     if(item.name==='marquette-after'){
      try{await page.waitForFunction(()=>{const i=document.querySelector('#vessel-inspector img');return i?.complete&&i.naturalWidth>0;},null,{timeout:10000});result.photo='DECODED EXACT VESSEL REFERENCE';}
      catch{result.photo='NOT VERIFIED (reference source link retained)';}
      await page.locator('#vessel-inspector').screenshot({path:path.join(out,id+'-selected-ship.png')});
     }
    }else if(item.name==='bay-city-reference'){
     assert.match(await page.locator('#map-chip').innerText(),/Historical NOAA AIS/);
     result.selection='Historical vessel selected';
    }
    await page.locator(item.map).screenshot({path:path.join(out,id+'-map.png')});
   }catch{result.error='Browser journey did not complete; no acceptance claimed.';}
   finally{report.push(result);await page.close();}
  }
 }finally{await browser.close();await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));}
 console.log(JSON.stringify(report,null,2));
 // These are mandatory pilot evidence, while a public reference outage is recorded separately.
 assert.ok(report.filter(x=>x.id.startsWith('marquette-after')).every(x=>x.tiles==='REAL DECODED CARTO/LEAFLET PIXELS'&&!x.error&&x.photo==='DECODED EXACT VESSEL REFERENCE'),'candidate real tiles and selected photo must render');
 assert.ok(report.filter(x=>x.id.startsWith('marquette-before')||x.id.startsWith('bay-city-reference')).every(x=>x.tiles==='REAL DECODED CARTO/LEAFLET PIXELS'&&!x.error),'pilot reference real tile screenshots required');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
