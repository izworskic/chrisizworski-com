"use strict";
// One-off public verification. No ad traffic, no state writes.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium}=require("playwright");
const origin="https://chrisizworski.com",owner="https://lspp-ice-out.vercel.app",root="/national-tools/ice-out/";
const slugs=["","lake-vermilion-minnesota/","mille-lacs-minnesota/","leech-lake-minnesota/","houghton-lake-michigan/","lake-winnipesaukee-new-hampshire/","moosehead-lake-maine/","lake-simcoe-ontario/","lake-of-the-woods/"];
async function get(url){const r=await fetch(url,{signal:AbortSignal.timeout(25000),cache:"no-store"});assert.equal(r.status,200,url);return {url:r.url,text:await r.text(),cache:r.headers.get("x-vercel-cache"),age:r.headers.get("age"),etag:r.headers.get("etag")};}
async function main(){
 const out=path.join(process.env.RUNNER_TEMP||"artifacts","ice-out-public-proof");fs.mkdirSync(out,{recursive:true});
 const settled=await Promise.allSettled(slugs.map(async slug=>{
  const url=origin+root+slug,p=await get(url);
  const scripts=[...p.text.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(m=>m[1]).filter(s=>s.includes("/north-america/"));
  const source=scripts.indexOf(owner+"/north-america/satellite-source.js?v=1");
  const app=scripts.indexOf(owner+"/north-america/app.js?v=satellite-continuity-v1");
  const schema=[...p.text.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1])).find(x=>x["@type"]==="WebApplication");
  const failures=[];
  if(p.url!==url||!p.text.includes('href="'+url+'"')||schema?.url!==url)failures.push("canonical");
  if(source<0||app<=source)failures.push("client script order");
  if(!p.text.includes("styles.css?v=satellite-continuity-v1"))failures.push("mobile css");
  for(const key of ["auto","noaa21","noaa20","modis","viirs","aqua"])if(!p.text.includes('<option value="'+key+'">'))failures.push("sensor "+key);
  return {url,bytes:p.text.length,dateModified:schema?.dateModified,cache:p.cache,age:p.age,etag:p.etag,scripts,failures,passed:failures.length===0};
 }));
 const pages=settled.map((r,i)=>r.status==="fulfilled"?r.value:{url:origin+root+slugs[i],passed:false,error:String(r.reason)});
 console.log(JSON.stringify({publicPages:pages.length,pages,passed:pages.every(p=>p.passed)}));
 fs.writeFileSync(path.join(out,"public-pages.json"),JSON.stringify(pages,null,2));
 assert.ok(pages.every(p=>p.passed),"one or more public page contracts failed");
 const browser=await chromium.launch({channel:"chrome",headless:true,args:["--no-sandbox"]});
 const results=[];
 try{
  for(const [width,slug] of [[390,""],[1280,"houghton-lake-michigan/"]]){
   const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390,deviceScaleFactor:1});
   const page=await ctx.newPage(),errors=[],receipts=[];let block20=false;
   page.on("pageerror",e=>errors.push(e.message));
   page.on("response",r=>{if(r.url().includes("gibs.earthdata.nasa.gov")&&r.status()===200&&r.headers()["content-type"]?.startsWith("image/"))receipts.push(r.url())});
   await ctx.route("**/*",r=>{
    const u=new URL(r.request().url());
    if(u.origin===origin||u.origin===owner)return r.continue();
    if(u.hostname==="gibs.earthdata.nasa.gov"){if(block20&&u.pathname.includes("VIIRS_NOAA20_"))return r.abort();return r.continue();}
    if(u.hostname==="unpkg.com"&&/leaflet(?:\.min)?\.(js|css)$/.test(u.pathname)){const css=u.pathname.endsWith(".css");return r.fulfill({path:require.resolve("leaflet/dist/"+(css?"leaflet.css":"leaflet.js")),contentType:css?"text/css":"application/javascript"});}
    return r.abort();
   });
   await page.clock.setFixedTime(new Date("2026-12-06T18:00:00Z"));
   await page.goto(origin+root+slug,{waitUntil:"domcontentloaded"});
   const date=page.locator("#imageryDate"),sensor=page.locator("#sensor"),status=page.locator("#legend");
   const waitText=async s=>page.waitForFunction(s=>document.getElementById("legend")?.textContent.includes(s),s,{timeout:20000});
   const realTile=async id=>page.waitForFunction(id=>Array.from(document.querySelectorAll("#map img.leaflet-tile-loaded")).some(x=>x.src.includes(id)&&x.naturalWidth>0),id,{timeout:30000});
   const day=async v=>{await date.fill(v);await date.dispatchEvent("change");};
   await waitText("NOAA-21");assert.ok(await date.isVisible(),"date control hidden");await realTile("VIIRS_NOAA21_CorrectedReflectance_TrueColor");
   if(slug)await page.waitForFunction(()=>document.getElementById("lakeName")?.textContent.includes("Houghton"));
   await page.locator("#ndsiBtn").click();await realTile("VIIRS_NOAA21_NDSI_Snow_Cover");
   await sensor.selectOption("noaa20");await waitText("NOAA-20");await realTile("VIIRS_NOAA20_NDSI_Snow_Cover");
   await sensor.selectOption("modis");await waitText("unavailable");
   await day("2025-02-15");await waitText("Terra");await realTile("MODIS_Terra_CorrectedReflectance_TrueColor");
   await day("2026-12-03");block20=true;await sensor.selectOption("noaa20");await waitText("unavailable");
   await sensor.selectOption("auto");await waitText("NOAA-21");await realTile("VIIRS_NOAA21_CorrectedReflectance_TrueColor");
   assert.ok(receipts.some(u=>u.includes("VIIRS_NOAA20_NDSI_Snow_Cover")));
   assert.deepEqual(errors,[],"page exceptions");
   await page.screenshot({path:path.join(out,width+"-recovered.png"),animations:"disabled"});
   const result={width,route:root+slug,actualNASAImages:receipts.length,passed:true,detail:await status.textContent()};
   results.push(result);console.log(JSON.stringify(result));await ctx.close();
  }
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,"report.json"),JSON.stringify({pages,results},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1});
