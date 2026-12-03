"use strict";
// Bounded live production tile evidence, not a claim that the candidate branch is deployed.
const assert=require("node:assert/strict"),fs=require("node:fs/promises"),{chromium}=require("playwright");
const OUT="artifacts/michigan-winter-trails-experience-20261122";
const BASE="https://chrisizworski.com/michigan-winter-trails/";
(async()=>{
 await fs.mkdir(OUT,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:["--no-sandbox"]});
 const results=[];
 try{
  for(const width of [390,1280]){
   const p=await browser.newPage({viewport:{width,height:844},reducedMotion:"reduce",serviceWorkers:"block",hasTouch:width===390});
   let tileResponses=0;
   p.on("response",r=>{if(r.ok()&&/\.basemaps\.cartocdn\.com$/.test(new URL(r.url()).hostname))tileResponses++});
   await p.route("**/*",r=>/googlesyndication|doubleclick|google-analytics/.test(new URL(r.request().url()).hostname)?r.abort():r.continue());
   const resp=await p.goto(BASE,{waitUntil:"domcontentloaded",timeout:35000});assert.ok(resp?.ok(),"public guide unavailable");
   await p.locator("#wf-map").scrollIntoViewIfNeeded();
   await p.waitForFunction(()=>document.querySelector("#wf-map-message")?.dataset.state==="ready"&&[...document.querySelectorAll("#wf-map img.leaflet-tile-loaded")].filter(im=>im.naturalWidth>0&&/\.basemaps\.cartocdn\.com$/.test(new URL(im.src).hostname)).length>=2,null,{timeout:30000});
   const evidence=await p.locator("#wf-map").evaluate(el=>({tiles:[...el.querySelectorAll("img.leaflet-tile-loaded")].filter(im=>im.naturalWidth>0&&/\.basemaps\.cartocdn\.com$/.test(new URL(im.src).hostname)).length,attribution:el.querySelector(".leaflet-control-attribution")?.innerText||"",width:el.clientWidth}));
   assert.ok(tileResponses>=2&&evidence.tiles>=2,"CARTO tile responses and decoded pixels required");
   assert.match(evidence.attribution,/CARTO/);assert.match(evidence.attribution,/OpenStreetMap/);
   await p.locator(".leaflet-control-zoom-in").click();
   await p.waitForFunction(()=>[...document.querySelectorAll("#wf-map img.leaflet-tile-loaded")].some(im=>im.naturalWidth>0&&/\.basemaps\.cartocdn\.com$/.test(new URL(im.src).hostname)),null,{timeout:20000});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"horizontal overflow");
   await p.locator("#wf-map").screenshot({path:OUT+"/production-carto-"+width+".png"});
   results.push({width,actualPublicProduction:true,decodedCartoTiles:evidence.tiles,cartoResponses:tileResponses,attribution:evidence.attribution,mapWidth:evidence.width});
   await p.close();
  }
 }finally{await fs.writeFile(OUT+"/production-carto-report.json",JSON.stringify(results,null,2));await browser.close()}
 console.log(JSON.stringify(results));
})().catch(e=>{console.error("Live CARTO acceptance failed:",e.message);process.exitCode=1});
