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
async function loadedZoomLevels(page){
  return page.locator('#state-map img.leaflet-tile').evaluateAll(images=>[...new Set(images.filter(i=>i.complete&&i.naturalWidth>0).map(i=>{
        const path=new URL(i.currentSrc||i.src).pathname.split('/').filter(Boolean);
    const zoom=Number(path[0]);
    return Number.isFinite(zoom)?zoom:null;
  }).filter(Number.isFinite))].sort((a,b)=>a-b));
}
async function waitForZoomLevel(page,level,label){
  await page.waitForFunction(({level})=>{
    const images=[...document.querySelectorAll('#state-map img.leaflet-tile')];
    const targetCount=images.filter(i=>{
      if(!i.complete||i.naturalWidth===0)return false;
      const parts=new URL(i.currentSrc||i.src).pathname.split('/').filter(Boolean);
      return Number(parts[0])===level;
    }).length;
    return targetCount>=4;
  },{level},{timeout:30000});
  const levels=await loadedZoomLevels(page);
  assert.ok(levels.includes(level),label+' must load map tiles at zoom '+level);
  return levels;
}
async function main(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const results=[];
  try{
    for(const viewport of viewports){
      const page=await browser.newPage({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:1});
      await page.route(/googletagmanager|googlesyndication|google-analytics|doubleclick/,r=>r.abort());
      const errors=[];
      page.on('pageerror',error=>errors.push(String(error.message||error)));
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
      await page.locator('#state-map').waitFor({state:'visible',timeout:30000});
      // PRs probe the currently deployed site, which may still be the always-on
      // road layer. Both designs must load real road tiles and zoom in and out.
      const localOverview=await page.locator('#atlas-roads').count()===1;
      if(localOverview){
        await page.waitForFunction(()=>document.querySelector('#state-map .sled-overview')?.naturalWidth>0);
        assert.equal(await page.locator('#state-map .sled-pin').count(),7);
        assert.equal(await page.locator('#state-map .leaflet-tile').count(),0,'overview needs no external tiles');
        await page.locator('#atlas-roads').click();
      }
      await page.waitForFunction(()=>{
        const images=[...document.querySelectorAll('#state-map img.leaflet-tile')];
        return images.filter(i=>i.complete&&i.naturalWidth>0).length>=4;
      },null,{timeout:30000});
      const initial=await loadedSources(page);
      assert.ok(initial.length>=4,'at least four live map tiles must load at '+viewport.width+'px');
      const initialLevels=await loadedZoomLevels(page);
      assert.equal(initialLevels.length,1,'initial map tiles must share one zoom level at '+viewport.width+'px');
      const initialZoom=initialLevels[0];
      const markers=await page.locator('#state-map .leaflet-interactive').count();
      assert.ok(markers>0,'the statewide map must show its region markers at '+viewport.width+'px');
      const attribution=await page.locator('#state-map .leaflet-control-attribution').innerText();
      assert.match(attribution,/OpenStreetMap/,'map attribution must remain visible');
      await page.locator('#state-map .leaflet-control-zoom-in').click();
      const zoomInLevels=await waitForZoomLevel(page,initialZoom+1,'zoom-in');
      await page.locator('#state-map .leaflet-control-zoom-out').click();
      const zoomOutLevels=await waitForZoomLevel(page,initialZoom,'zoom-out');
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(overflow<=1,'no horizontal overflow at '+viewport.width+'px');
      assert.equal(errors.length,0,'no JavaScript exceptions: '+errors.join('; '));
      await page.screenshot({path:path.join(artifactDir,viewport.name+'.png'),fullPage:true});
      results.push({viewport:viewport.name,localOverview,width:viewport.width,initialLoadedTiles:initial.length,initialZoom,zoomInLevels,zoomOutLevels,markers,attribution,horizontalOverflowPx:overflow,pageErrors:errors.length});
      await page.close();
    }
    fs.writeFileSync(path.join(artifactDir,'acceptance.json'),JSON.stringify({url,results},null,2));
    console.log(JSON.stringify({url,results},null,2));
  }finally{
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exit(1);});
