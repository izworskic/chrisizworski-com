#!/usr/bin/env node
"use strict";
// Actual page and Chromium, locally pinned Leaflet, no ads or analytics.
// External imagery success is separately qualified by source-receipt workflow.
// Here deterministic tiles exercise interaction and deliberate source failure.
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const root=path.resolve(__dirname,"../public"),out=path.resolve(process.env.RUNNER_TEMP||"artifacts","fall-color-imagery-browser");
fs.mkdirSync(out,{recursive:true});
const mime={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml"};
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,"http://localhost"),name=u.pathname==="/fall-color/"?"/fall-color/index.html":u.pathname;
  const file=path.resolve(root,"."+name);
  if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
  const data=await fs.promises.readFile(file).catch(()=>null);
  if(!data){res.writeHead(404);return res.end();}
  res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream"});res.end(data);
});
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=","base64");
async function main(){
  await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
  const origin="http://127.0.0.1:"+server.address().port;
  let browser;const report=[];
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",headless:true});
    for(const width of [360,390,768,1280,1440]){
      const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1,reducedMotion:"reduce"});
      const page=await context.newPage();let fail20=false;
      const errors=[],requests=[];
      page.on("pageerror",e=>errors.push(e.message));
      await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin===origin)return route.continue();
        if(u.hostname==="unpkg.com"&&u.pathname.startsWith("/leaflet@1.9.4/dist/")){
          const filename=u.pathname.split("/").pop();
          if(filename==="leaflet.js"||filename==="leaflet.css")return route.fulfill({path:require.resolve("leaflet/dist/"+filename),contentType:mime[path.extname(filename)]});
          if(filename.endsWith(".png"))return route.fulfill({body:png,contentType:"image/png"});
        }
        if(u.hostname==="gibs.earthdata.nasa.gov"){
          requests.push(u.pathname);
          if(fail20&&u.pathname.includes("VIIRS_NOAA20_"))return route.abort();
          return route.fulfill({body:png,contentType:"image/png"});
        }
        if(u.hostname.endsWith(".basemaps.cartocdn.com"))return route.fulfill({body:png,contentType:"image/png"});
        return route.abort();
      });
      await page.goto(origin+"/fall-color/",{waitUntil:"domcontentloaded"});
      await page.locator("#map .leaflet-control-layers").waitFor({state:"visible"});
      await page.locator("#map").scrollIntoViewIfNeeded();
      const status=page.locator("#fallSatelliteStatus");
      assert.equal(await status.isVisible(),false);
      async function choose(name){
        const control=page.locator("#map .leaflet-control-layers");
        // Leaflet expands on mouseenter, hiding the toggle before a desktop click can land.
        await control.hover();
        await control.getByText(name,{exact:true}).waitFor({state:"visible"});
        await control.getByText(name,{exact:true}).click();
      }
      async function waitText(value){await page.waitForFunction(v=>document.getElementById("fallSatelliteStatus")?.textContent.includes(v),value);}
      await choose("Satellite (NOAA-21)");
      await waitText("NASA GIBS NOAA-21");
      await page.waitForFunction(()=>Array.from(document.querySelectorAll("#map img.leaflet-tile-loaded")).some(img=>img.src.includes("VIIRS_NOAA21_")&&img.naturalWidth>0));
      assert.match(await status.textContent(),/requested date \d{4}-\d{2}-\d{2} UTC/);
      if(width===390||width===1280)await page.screenshot({path:path.join(out,width+"-noaa21.png"),animations:"disabled"});
      fail20=true;
      await choose("Satellite (NOAA-20)");await waitText("Some tiles could not be loaded");
      assert.match(await status.textContent(),/Try Satellite \(NOAA-21\) or Streets/);
      if(width===390||width===1280)await page.screenshot({path:path.join(out,width+"-outage.png"),animations:"disabled"});
      await choose("Streets");assert.equal(await status.isVisible(),false);
      fail20=false;
      await choose("Satellite (NOAA-20)");await waitText("NASA GIBS NOAA-20");
      await page.waitForFunction(()=>Array.from(document.querySelectorAll("#map img.leaflet-tile-loaded")).some(img=>img.src.includes("VIIRS_NOAA20_")&&img.naturalWidth>0));
      assert.doesNotMatch(await status.textContent(),/could not be loaded/);
      await choose("Satellite (NOAA-21)");await waitText("NASA GIBS NOAA-21");
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"horizontal overflow");
      assert.ok(requests.some(s=>s.includes("VIIRS_NOAA21_"))&&requests.some(s=>s.includes("VIIRS_NOAA20_")));
      assert.deepEqual(errors,[],"page errors");
      report.push({width,states:["streets","NOAA-21","NOAA-20 tile outage","streets recovery","NOAA-20 recovered","NOAA-21"],imageryRequests:requests.length});
      await context.close();
    }
    const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:900}});
    const page=await nojs.newPage();await nojs.route("**/*",route=>route.request().url().startsWith(origin)?route.continue():route.abort());
    await page.goto(origin+"/fall-color/",{waitUntil:"domcontentloaded"});
    assert.ok(await page.getByRole("heading",{name:"Follow the color north to south"}).count());
    await nojs.close();
    fs.writeFileSync(path.join(out,"report.json"),JSON.stringify({fixture:"deterministic imagery and deliberate outage, separate real source probe",report,noJavaScriptHeading:true},null,2));
    console.log(JSON.stringify({browserViewports:report.length,states:report[0].states,noJavaScriptHeading:true}));
  }finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
