#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const url=(process.env.SNOWMOBILE_LIVE_URL||'https://chrisizworski.com/snowmobile/').replace(/\/$/,'')+'/';
const viewports=[
  {name:'mobile-390',width:390,height:844},
  {name:'desktop-1440',width:1440,height:900}
];
const artifactDir=path.join(process.cwd(),'artifacts','snowmobile-live-map');
fs.mkdirSync(artifactDir,{recursive:true});
async function loadedSources(page){
  return page.locator('#state-map img.leaflet-tile').evaluateAll(images=>images.filter(i=>i.complete&&i.naturalWidth>0).map(i=>i.currentSrc||i.src));
}
async function waitForNewZoomTiles(page,previous,label){
  await page.waitForFunction(prev=>{
    const images=[...document.querySelectorAll('#state-map img.leaflet-tile')];
    const loaded=images.filter(i=>i.complete&&i.naturalWidth>0);
    return loaded.length>=4&&loaded.some(i=>!prev.includes(i.currentSrc||i.src));
  },previous,{timeout:30000});
  const current=await loadedSources(page);
  assert.ok(current.some(src=>!previous.includes(src)),label+' must load tiles at a different zoom');
  return current;
}
async function main(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const results=[];
  try{
    for(const viewport of viewports){
      const page=await browser.newPage({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:1});
      const errors=[];
      page.on('pageerror',error=>errors.push(String(error.message||error)));
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
      await page.locator('#state-map').waitFor({state:'visible',timeout:30000});
      await page.waitForFunction(()=>{
        const images=[...document.querySelectorAll('#state-map img.leaflet-tile')];
        return images.filter(i=>i.complete&&i.naturalWidth>0).length>=4;
      },null,{timeout:30000});
      const initial=await loadedSources(page);
      assert.ok(initial.length>=4,'at least four live map tiles must load at '+viewport.width+'px');
      const markers=await page.locator('#state-map .leaflet-interactive').count();
      assert.ok(markers>0,'the statewide map must show its region markers at '+viewport.width+'px');
      const attribution=await page.locator('#state-map .leaflet-control-attribution').innerText();
      assert.match(attribution,/OpenStreetMap/,'map attribution must remain visible');
      await page.locator('#state-map .leaflet-control-zoom-in').click();
      const zoomedIn=await waitForNewZoomTiles(page,initial,'zoom-in');
      await page.locator('#state-map .leaflet-control-zoom-out').click();
      const zoomedOut=await waitForNewZoomTiles(page,zoomedIn,'zoom-out');
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'no horizontal overflow at '+viewport.width+'px');
      assert.equal(errors.length,0,'no JavaScript exceptions: '+errors.join('; '));
      await page.screenshot({path:path.join(artifactDir,viewport.name+'.png'),fullPage:true});
      results.push({viewport:viewport.name,width:viewport.width,initialLoadedTiles:initial.length,zoomInLoadedTiles:zoomedIn.length,zoomOutLoadedTiles:zoomedOut.length,markers,attribution,horizontalOverflowPx:overflow,pageErrors:errors.length});
      await page.close();
    }
    fs.writeFileSync(path.join(artifactDir,'acceptance.json'),JSON.stringify({url,results},null,2));
    console.log(JSON.stringify({url,results},null,2));
  }finally{
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exit(1);});
