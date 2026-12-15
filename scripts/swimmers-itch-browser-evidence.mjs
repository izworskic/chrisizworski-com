import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {LAKES,HOUR} from "../public/michigan-swimmers-itch/shore-engine.mjs";
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright"),AxeBuilder=require(process.env.AXE_PLAYWRIGHT_MODULE||"@axe-core/playwright").default;
const evidence="build/swimmers-itch-evidence",polygons=JSON.parse(await readFile(evidence+"/polygons.json","utf8")),source=JSON.parse(await readFile(evidence+"/sources.json","utf8"));
const discovered=JSON.parse(await readFile(evidence+"/discovery.json","utf8"));
const vendorRoot=resolve("public/vendor/leaflet"),root=resolve("public/michigan-swimmers-itch"),fixed=Date.parse("2026-07-15T15:00:00Z");
const types={".html":"text/html",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript"};
const server=createServer(async(req,res)=>{
 try{const name=new URL(req.url,"http://localhost").pathname.replace(/^\/mic[h]igan-swimmers-itch\/?/,"")||"index.html",path=name.startsWith("/vendor/leaflet/")?resolve(vendorRoot,name.slice("/vendor/leaflet/".length)):resolve(root,name);if(!path.startsWith(root+sep)&&!path.startsWith(vendorRoot+sep))throw Error("invalid");res.writeHead(200,{"Content-Type":types[extname(path)]||"application/octet-stream"});res.end(await readFile(path));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port+"/michigan-swimmers-itch/";
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:["--no-sandbox"]});
const screenshots=evidence+"/browser";await mkdir(screenshots,{recursive:true});
const reports=[],higginsReports=[],accessibilityReports=[];
// Use the same already-authorized public basemap configuration as the live tool.
// Never print the returned key or persist it in evidence.
const liveConfigResponse=await fetch("https://chrisizworski.com/api/carto-basemap-config",{signal:AbortSignal.timeout(10000)});
assert.ok(liveConfigResponse.ok,"public basemap configuration must be available");
const liveConfig=await liveConfigResponse.json();assert.equal(liveConfig.provider,"CARTO");assert.ok(typeof liveConfig.key==="string"&&liveConfig.key.trim().length>0,"basemap key available");
try{
 for(const width of [360,390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:width<=390?844:900},reducedMotion:"reduce"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date(fixed));let failed=false,holdSaved=false,savedRequested=false,releaseSaved;
  await context.route("**/*",async route=>{
   const u=new URL(route.request().url()),p=u.pathname,reply=json=>route.fulfill({json,headers:{"Access-Control-Allow-Origin":"*"}});
   if(u.hostname==="gisagocss.state.mi.us"&&p.includes("/23/query")){
     // Local viewport runs use exact live-acquired geometry fixtures; production-origin CORS is tested separately.
    const records=Object.values(discovered.discovery).filter(x=>x.ok),attrs=item=>({OBJECTID:item.id,NAME:item.alternate,LAKE_NAME:item.primary,COUNTY:item.county,ACRES_GIS:item.acres});
    const selected=records.find(x=>String(x.item.id)===u.searchParams.get("objectIds"));
    if(selected){
     if(u.searchParams.get("returnGeometry")==="false"){
      if(holdSaved){savedRequested=true;await new Promise(r=>{releaseSaved=r;});}
      return reply({features:[{attributes:attrs(selected.item)}]}).catch(()=>{});
     }
     return reply({type:"FeatureCollection",features:[{type:"Feature",properties:attrs(selected.item),geometry:selected.geometry.polygon}]});
    }
    if(u.searchParams.has("objectIds"))return route.fulfill({status:503,body:"unavailable"});
    if(u.searchParams.has("geometry")){
     const [lon,lat]=u.searchParams.get("geometry").split(",").map(Number);
     // Route only the actual acquired lake's near-interior point. Wrong clicks must not return Higgins.
     return reply({features:records.filter(x=>Math.abs(x.geometry.lake.lon-lon)<.03&&Math.abs(x.geometry.lake.lat-lat)<.03).map(x=>({attributes:attrs(x.item)}))});
    }
    const q=u.searchParams.get("where")??"",second=u.searchParams.get("resultOffset")==="25",page=second?discovered.duplicatePage:discovered.duplicate,county=q.match(/UPPER\(COUNTY\)\s*=\s*'([^']+)'/i)?.[1],items=q.includes("LONG LAKE")&&county?records.filter(x=>x.item.name==="Long Lake"&&x.item.county.toUpperCase()===county).map(x=>x.item):q.includes("LONG LAKE")?page.matches:records.filter(x=>q.includes(x.item.name.toUpperCase())).map(x=>x.item);
    return reply({features:items.map(item=>({attributes:attrs(item)})),exceededTransferLimit:q.includes("LONG LAKE")&&!county&&page.more===true});
   }
   if(u.hostname==="gisagocss.state.mi.us"){
    const lakeKey=Object.keys(LAKES).find(k=>u.searchParams.get("geometry")===LAKES[k].lon+","+LAKES[k].lat),g=polygons[lakeKey],meta=source.lakes[lakeKey]?.geometry;
    if(failed||!g||!meta?.ok)return route.fulfill({status:503,body:"unavailable",headers:{"Access-Control-Allow-Origin":"*"}});
    return reply({type:"FeatureCollection",features:[{type:"Feature",properties:{OBJECTID:g.sourceId,NAME:LAKES[lakeKey].names[0],ACRES:meta.acres},geometry:g.geometry}]});
   }
   if(u.hostname==="api.weather.gov"){
    if(p.startsWith("/points/"))return reply({properties:{observationStations:"https://api.weather.gov/gridpoints/APX/1,1/stations"}});
    if(p.startsWith("/gridpoints/")||p==="/stations")return reply({features:[]});
    if(p.endsWith("/stations/KFKS"))return reply({geometry:{type:"Point",coordinates:[-86.20,44.625]},properties:{stationIdentifier:"KFKS",name:"Fixture airport"}});
    if(p.includes("/observations"))return reply({features:Array.from({length:24},(_,i)=>({properties:{timestamp:new Date(fixed-i*HOUR).toISOString(),windSpeed:{value:10,unitCode:"wmoUnit:km_h-1"},windDirection:{value:0}}}))});
    return reply({features:[]});
   }
   if(u.hostname==="127.0.0.1"&&p==="/api/carto-basemap-config")return reply(width===390?liveConfig:{provider:"CARTO",key:"synthetic-browser-fixture"});
   if(u.hostname==="a.basemaps.cartocdn.com"&&width===390)return route.continue();
   if(u.hostname==="a.basemaps.cartocdn.com")return route.fulfill({contentType:"image/png",body:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==","base64")});
   if(u.hostname==="127.0.0.1"&&p==="/api/beaches"){
    if(u.searchParams.get("view")==="advisories")return reply({generated_at:new Date(fixed).toISOString(),sources:{beachguard:{status:"live",active_alert_count:0}},active_alerts:[]});
    const key=u.searchParams.get("lake");
    return reply({version:1,lake:key,site_id:LAKES[key]?.wqp?.id,generated_at:new Date(fixed).toISOString(),sample:{status:"no-recent-sample"}});
   }
   if(u.hostname==="127.0.0.1")return route.continue();
   return route.abort();
  });
  const taskStarted=performance.now();
  await page.goto(url);
  await page.waitForFunction(()=>["#guide-lake","#guide-history","#guide-wind","#guide-temp","#guide-action-summary"].every(id=>document.querySelector(id)&&document.querySelector(id).textContent.trim().length>0));
  await page.waitForFunction(()=>document.querySelectorAll("#map .shore").length>20,"actual selected-lake shoreline segments must render");
  const recognitionMs=Math.round(performance.now()-taskStarted);assert.ok(recognitionMs<=5000,"first-screen lake decision and actual shoreline must be available within 5 seconds; got "+recognitionMs+"ms");
  const hierarchy=await page.evaluate(()=>{const root=document.querySelector("#main-answer"),answer=root?.querySelector(":scope > .decision"),map=root?.querySelector(":scope > .maparea"),details=root?.querySelector(":scope > .comparison-details");return {answerBeforeMap:!!answer&&answer.nextElementSibling===map,mapBeforeDetails:!!map&&map.nextElementSibling===details,summaryHasEvidence:!!answer?.querySelector("#guide-history"),summaryHasConditions:!!answer?.querySelector("#guide-wind")&&!!answer?.querySelector("#guide-temp"),summaryHasAction:!!document.querySelector("#swim-verdict-panel #guide-action-summary"),verdictBeforeControls:!!document.querySelector("#swim-verdict-panel")&&document.querySelector("#swim-verdict-panel").compareDocumentPosition(document.querySelector(".dock-search"))&Node.DOCUMENT_POSITION_FOLLOWING,detailsHaveEvidence:!!details?.querySelector("#guide-history-detail")&&!!details?.querySelector("#guide-wind-detail")&&!!details?.querySelector("#guide-temp-detail")&&!!details?.querySelector("#guide-notice")&&!!details?.querySelector("#guide-action")};});
   assert.ok(hierarchy.answerBeforeMap&&hierarchy.mapBeforeDetails&&hierarchy.summaryHasEvidence&&hierarchy.summaryHasConditions&&hierarchy.summaryHasAction&&hierarchy.verdictBeforeControls&&hierarchy.detailsHaveEvidence,"compact decision, map and detailed evidence must remain in the expected order");
   await page.waitForFunction(()=>!document.querySelector("#refresh").disabled&&!document.querySelector("#guide-wind").textContent.toLowerCase().includes("checking")&&!document.querySelector("#guide-temp").textContent.toLowerCase().includes("checking"));
  const decisionGuidanceMs=Math.round(performance.now()-taskStarted);assert.ok(decisionGuidanceMs<=15000,"three-layer decision guidance must be available within 15 seconds; got "+decisionGuidanceMs+"ms");
  const assertFold=async()=>{await page.evaluate(()=>window.scrollTo(0,0));const fold=await page.evaluate(()=>{const ids=["guide-lake","guide-action-summary","guide-history","guide-wind","guide-temp","guide-limit","lake-search","map"];return {height:innerHeight,items:Object.fromEntries(ids.map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [id,{top:Math.round(r.top),bottom:Math.round(r.bottom),height:Math.round(r.height)}]}))}});for(const [id,b] of Object.entries(fold.items))assert.ok(b.top>=0&&b.bottom<=fold.height&&b.height>0,width+"px "+id+" outside first viewport: "+JSON.stringify(fold));return fold;};
   const firstFold=await assertFold();assert.ok(await page.locator("#swim-verdict").isVisible());assert.ok(await page.evaluate(()=>[...document.querySelectorAll(".dock-fact p:not(.guide-label)")].every(n=>n.scrollHeight<=n.clientHeight+1&&n.scrollWidth<=n.clientWidth+1)),"dock evidence must not clip");const mapRelation=await page.evaluate(()=>{const d=document.querySelector(".decision").getBoundingClientRect(),m=document.querySelector(".maparea").getBoundingClientRect(),r=document.querySelector("#map").getBoundingClientRect();return {decision:{top:Math.round(d.top),bottom:Math.round(d.bottom)},mapArea:{top:Math.round(m.top),left:Math.round(m.left),right:Math.round(m.right)},map:{top:Math.round(r.top),bottom:Math.round(r.bottom)},mode:innerWidth<=680?"stacked":"paired",connected:innerWidth<=680?Math.abs(m.top-d.bottom)<=3:Math.abs(m.top-d.top)<=8,visible:r.top>=0&&r.bottom<=innerHeight};});assert.ok(mapRelation.connected&&mapRelation.visible,width+"px map must stay connected to the decision and visible on the first screen: "+JSON.stringify(mapRelation));const quickPickLayout=await page.locator("#frequent-lakes button").evaluateAll(buttons=>buttons.map(button=>{const range=document.createRange();range.selectNodeContents(button);const rect=button.getBoundingClientRect();return {label:button.textContent.trim(),lines:range.getClientRects().length,whiteSpace:getComputedStyle(button).whiteSpace,width:Math.round(rect.width),height:Math.round(rect.height),scrollWidth:button.scrollWidth,clientWidth:button.clientWidth}}));assert.equal(quickPickLayout.length,4,"all four quick picks remain present");assert.ok(quickPickLayout.every(item=>item.lines===1&&item.whiteSpace==="nowrap"&&item.scrollWidth<=item.clientWidth+1),width+"px quick-pick labels must remain on one line: "+JSON.stringify(quickPickLayout));const axe=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa","best-practice"]).analyze();accessibilityReports.push({width,violations:axe.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.length}))});assert.equal(axe.violations.length,0,width+"px axe violations: "+JSON.stringify(accessibilityReports.at(-1)));await page.screenshot({path:screenshots+"/first-screen-"+width+".png"});
   assert.equal(await page.getByRole("link",{name:"DNR list of state parks with buoyed swimming areas"}).getAttribute("href"),"https://www.michigan.gov/dnr/education/safety-info/beach-safety");
  await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);
  await page.locator("#lake-search").fill("Higgins Lake");await page.locator("#lake-search").focus();await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(()=>document.activeElement.tagName==="BUTTON"&&document.activeElement.textContent.trim()==="Find lake"),"primary search action must be keyboard reachable");await page.locator("#lake-search").press("Enter");
  await page.waitForFunction(()=>document.querySelectorAll(".lake-result").length===1);await page.locator(".lake-result").first().focus();await page.keyboard.press("Enter");
  await page.waitForFunction(()=>document.querySelector("#mapname").textContent.includes("Higgins Lake")&&!document.querySelector("#refresh").disabled);
  const touchHeights=await page.evaluate(()=>[document.querySelector("#lake-search").getBoundingClientRect().height,document.querySelector("#lake-search-form button").getBoundingClientRect().height]);assert.ok(touchHeights.every(h=>h>=44),"primary search touch targets must be at least 44px");
  await page.locator("#lake").selectOption("crystal");await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);
  assert.ok(await page.locator("#lake option").count()>=Object.keys(LAKES).length,"curated lake choices remain available after discovery");assert.equal(await page.locator("#lake").inputValue(),"crystal");assert.equal(await page.locator("#lake-search").inputValue(),"","selected lake clears the previous query");const rememberedFold=await assertFold();await page.screenshot({path:screenshots+"/remembered-first-screen-"+width+".png"});
  assert.match(await page.locator("#guide-history-detail").textContent(),/Laboratory detection/);assert.match(await page.locator("#guide-temp-detail").textContent(),/Water sample:/);assert.match(await page.locator("#last-lake").textContent(),/Crystal Lake/);const rememberedLabel=await page.locator("#last-lake").evaluate(node=>({text:node.textContent.trim(),width:Math.round(node.clientWidth),scrollWidth:node.scrollWidth,height:Math.round(node.clientHeight),scrollHeight:node.scrollHeight,whiteSpace:getComputedStyle(node).whiteSpace,textOverflow:getComputedStyle(node).textOverflow,visible:!!(node.getBoundingClientRect().width&&node.getBoundingClientRect().height),top:Math.round(node.getBoundingClientRect().top),bottom:Math.round(node.getBoundingClientRect().bottom)}));assert.ok(rememberedLabel.visible&&rememberedLabel.scrollWidth<=rememberedLabel.width+1&&rememberedLabel.scrollHeight<=rememberedLabel.height+1&&rememberedLabel.whiteSpace!=="nowrap"&&rememberedLabel.textOverflow!=="ellipsis"&&rememberedLabel.top>=0&&rememberedLabel.bottom<=rememberedFold.height,width+"px remembered-lake label must wrap in full, remain on the first screen and never truncate: "+JSON.stringify(rememberedLabel));assert.ok(await page.locator("#near-me").isVisible());const forgetLabel=await page.locator("#forget-last").evaluate(node=>{const range=document.createRange();range.selectNodeContents(node);const r=node.getBoundingClientRect();return {text:node.textContent.trim(),lines:range.getClientRects().length,width:Math.round(r.width),height:Math.round(r.height),scrollWidth:node.scrollWidth,clientWidth:node.clientWidth,whiteSpace:getComputedStyle(node).whiteSpace,visible:!!(r.width&&r.height)};});assert.ok(forgetLabel.visible&&forgetLabel.lines===1&&forgetLabel.whiteSpace==="nowrap"&&forgetLabel.scrollWidth<=forgetLabel.clientWidth+1&&forgetLabel.height<=48&&(width>390||forgetLabel.width>=64),width+"px Forget action must stay on one line without clipping: "+JSON.stringify(forgetLabel));if(width>=681){assert.ok(await page.evaluate(()=>{const a=document.getElementById("forget-last").getBoundingClientRect(),b=document.querySelector(".dock-picks").getBoundingClientRect();return a.right<=b.left+1;}),"remembered controls do not crowd quick picks");}
  assert.ok(await page.locator("#map .shore").count()>20,"verified Crystal geometry required");
  assert.equal(await page.locator("#try").isEnabled(),true);
  await page.locator("#try").click();
  assert.match(await page.locator("#mode").textContent(),/Hypothetical/);assert.ok(await page.locator("#wind-legend").isVisible());assert.equal(await page.locator("#shoreline-legend").isVisible(),false);assert.match(await page.locator("#map-state").textContent(),/not current weather/);
  assert.ok(await page.locator(".rank").count()>0);
  await page.locator(".rank").first().focus();await page.keyboard.press("Enter");
  assert.equal(await page.locator(".rank").first().getAttribute("aria-pressed"),"true");
  assert.ok(await page.locator("#map .dim").count()>0);
  await page.locator("#section-next").focus();await page.keyboard.press("Enter");assert.match(await page.locator("#section-detail").textContent(),/section 1 of/);assert.equal(await page.locator(".section-active").count(),1);await page.locator("#section-next").click();assert.match(await page.locator("#section-detail").textContent(),/section 2 of/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  if(width<=680){const order=await page.evaluate(()=>{const top=id=>document.getElementById(id).getBoundingClientRect().top;return {answer:top("dock-guide"),answerBottom:document.querySelector(".decision").getBoundingClientRect().bottom,map:top("shoreline-map"),mapBottom:document.getElementById("map").getBoundingClientRect().bottom,notices:top("beach-notices"),mapHeight:document.getElementById("map").getBoundingClientRect().height};});assert.ok(order.answer<order.map&&order.map<order.notices&&order.mapHeight>=160,"mobile decision and real shoreline map precede supporting detail");assert.ok(order.map-order.answerBottom<=3&&order.mapBottom<=rememberedFold.height,"map must directly follow decision and remain in the first viewport");}
  await page.screenshot({path:screenshots+"/crystal-"+width+".png",fullPage:true});
  await page.locator("#lake").selectOption("glen");
  await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);
  assert.ok(await page.locator("#map .shore").count()>20,"verified combined Glen geometry required");
  assert.match(await page.locator("#map-scope").textContent(),/connected Glen Lake/);
  await page.goto(url);await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);assert.match(await page.locator("#last-lake").textContent(),/Glen Lake/,"default load must not replace last explicit lake");await page.locator("#last-lake").click();await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);assert.equal(await page.locator("#lake").inputValue(),"glen");assert.equal(await page.locator("#lake-search").inputValue(),"","remembered lake clears previous query");
  await page.locator("#try").click();
  await page.screenshot({path:screenshots+"/glen-"+width+".png",fullPage:true});
  await page.locator("#lake-search").fill("Long Lake");await page.getByRole("button",{name:"Find lake",exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll(".lake-result").length>1);assert.equal(await page.locator("#lake").inputValue(),"glen");const firstCount=await page.locator(".lake-result").count();await page.locator("#lake-more").click();await page.waitForFunction(n=>document.querySelectorAll(".lake-result").length>n,firstCount);
  await page.locator("#lake-search").fill("Higgins Lake");await page.getByRole("button",{name:"Find lake",exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll(".lake-result").length===1);await page.locator(".lake-result").first().click();await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);assert.match(await page.locator("#mapname").textContent(),/Higgins Lake/i);assert.ok(await page.locator("#map .shore").count()>0);assert.equal(await page.locator("#lake-map-link").isVisible(),true);assert.equal(await page.locator("#try").isEnabled(),true);await page.locator("#try").click();assert.ok(await page.locator(".rank").count()>0);await page.screenshot({path:screenshots+"/discovered-"+width+".png",fullPage:true});
  await page.locator("#save-lake").click();assert.match(await page.locator("#saved-lake").textContent(),/Higgins Lake/);await page.locator("#share-lake").click();const shared=await page.locator("#lake-share-url").inputValue();assert.match(shared,/#lake=mi23/);await page.goto(shared);await page.waitForFunction(()=>document.querySelector("#mapname").textContent.includes("Higgins Lake")&&!document.querySelector("#refresh").disabled);await page.locator("#lake").selectOption("glen");await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);await page.locator("#saved-lake").click();await page.waitForFunction(()=>document.querySelector("#mapname").textContent.includes("Higgins Lake")&&!document.querySelector("#refresh").disabled);
  await page.locator("#share-lake").click();await page.locator("#lake").selectOption("glen");await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);assert.equal(await page.locator("#lake-share-url").isVisible(),false);assert.equal(await page.locator("#lake-share-url").inputValue(),"");
  holdSaved=true;await page.locator("#saved-lake").click();for(let i=0;i<100&&!savedRequested;i++)await new Promise(r=>setTimeout(r,20));assert.ok(savedRequested,"delayed saved request reached fixture");await page.locator("#lake").selectOption("crystal");releaseSaved();holdSaved=false;await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);await new Promise(r=>setTimeout(r,150));assert.equal(await page.locator("#lake").inputValue(),"crystal");
  await page.locator("#clear-lake").click();assert.equal(await page.locator("#saved-lake").isVisible(),false);
  for(const [lakeName,county] of [["Houghton Lake","Roscommon"],["Long Lake","Benzie"]]){
   await page.locator("#lake-search").fill(lakeName+", "+county);await page.getByRole("button",{name:"Find lake",exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll(".lake-result").length===1);
   await page.locator(".lake-result").first().click();await page.waitForFunction(name=>document.querySelector("#mapname").textContent.includes(name)&&!document.querySelector("#refresh").disabled,lakeName);
   assert.ok(await page.locator("#map .shore").count()>20,lakeName+" actual GIS geometry rendered");await page.locator("#try").click();assert.ok(await page.locator(".rank").count()>0,lakeName+" scenario engine");
   if(lakeName==="Long Lake"){await page.locator("#share-lake").click();const shared=await page.locator("#lake-share-url").inputValue();assert.equal(new URLSearchParams(new URL(shared).hash.slice(1)).get("lake"),"mi23:26924");await page.goto(shared);await page.waitForFunction(()=>document.querySelector("#mapname").textContent.includes("Long Lake")&&!document.querySelector("#refresh").disabled);}
  }
  await page.locator("#browse-lakes summary").click();await page.waitForFunction(()=>document.querySelector("#lake-browser-map.leaflet-container"));if(width===390){await page.waitForFunction(()=>[...document.querySelectorAll("#lake-browser-map .leaflet-tile-loaded")].some(img=>img.complete&&img.naturalWidth>=256),{},{timeout:25000});await page.locator("#browse-lakes").screenshot({path:screenshots+"/real-browse-map-390.png"});}
  const target=discovered.discovery["Higgins Lake"].geometry.lake;
  const point=await page.locator("#lake-browser-map").evaluate((node,target)=>{
   const crs=window.L.CRS.EPSG3857,center=crs.latLngToPoint(window.L.latLng(44.8,-85.2),6).round(),p=crs.latLngToPoint(window.L.latLng(target.lat,target.lon),6).round();
   return {x:node.clientWidth/2+p.x-center.x,y:node.clientHeight/2+p.y-center.y};
  },target);
  await page.locator("#lake-browser-map").click({position:point});assert.equal(await page.locator("#browse-find").isEnabled(),true);await page.locator("#browse-find").click();await page.waitForFunction(()=>document.querySelectorAll(".lake-result").length===1);assert.match(await page.locator("#lake-search").inputValue(),/^-?\d+\.\d+, -?\d+\.\d+$/);await page.locator(".lake-result").first().click();await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);assert.match(await page.locator("#mapname").textContent(),/Higgins Lake/);
  await page.locator("#lake").selectOption("glen");await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);
  failed=true;
  await page.locator("#refresh").click();
  await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);
  assert.equal(await page.locator("#try").isEnabled(),false);
  assert.equal(await page.locator(".rank").count(),0);assert.equal(await page.locator("#wind-legend").isVisible(),false);assert.equal(await page.locator("#shoreline-legend").isVisible(),false);
  assert.match(await page.locator("#answer").textContent(),/unavailable/i);
  assert.match(await page.locator("#guide-history-detail").textContent(),/Laboratory detection/);assert.match(await page.locator("#guide-notice").textContent(),/unavailable/);await page.screenshot({path:screenshots+"/degraded-"+width+".png",fullPage:true});failed=false;await page.locator("#refresh").click();await page.waitForFunction(()=>!document.querySelector("#refresh").disabled);assert.ok(await page.locator("#map .shore").count()>20,"geometry recovers after failure");await page.screenshot({path:screenshots+"/recovered-"+width+".png",fullPage:true});
  await page.clock.setFixedTime(new Date("2026-12-15T15:00:00Z"));await page.goto(url);await page.waitForFunction(()=>document.querySelectorAll("#map .shore").length>20);await page.waitForFunction(()=>document.querySelector("#shoreline-legend")&&!document.querySelector("#shoreline-legend").hidden);assert.equal(await page.locator("#wind-legend").isVisible(),false);assert.match(await page.locator("#map-state").textContent(),/Mapped lake boundary only/);assert.equal((await page.locator("#swim-verdict").textContent()).toLowerCase(),"swimming status: unverified");await page.screenshot({path:screenshots+"/offseason-map-only-"+width+".png",fullPage:true});
  const layoutBalance=await page.evaluate(()=>{const root=document.querySelector("#main-answer"),d=root.querySelector(".decision").getBoundingClientRect(),m=root.querySelector(".maparea").getBoundingClientRect(),e=root.querySelector(".comparison-details").getBoundingClientRect(),stacked=innerWidth<=680;const balanced=stacked?(m.top>=d.bottom-3&&e.top>=m.bottom-3):(m.top<=d.top+4&&e.top>=d.bottom-3&&Math.abs(e.left-d.left)<=3&&e.right<=m.left+3&&Math.abs(e.bottom-m.bottom)<=120);return {width:innerWidth,mode:stacked?"stacked":"desktop-evidence-rail",decision:{top:Math.round(d.top),bottom:Math.round(d.bottom),left:Math.round(d.left),right:Math.round(d.right)},mapArea:{top:Math.round(m.top),bottom:Math.round(m.bottom),left:Math.round(m.left),right:Math.round(m.right)},details:{top:Math.round(e.top),bottom:Math.round(e.bottom),left:Math.round(e.left),right:Math.round(e.right)},balanced};});
  assert.ok(layoutBalance.balanced,width+"px guide decision/map/evidence layout has an empty or misordered panel: "+JSON.stringify(layoutBalance));
  assert.equal(errors.length,0,errors.join(";"));
  assert.ok(Object.values(discovered.discovery).length===3&&Object.values(discovered.discovery).every(x=>x.ok&&x.pointVerified),"live Higgins, Houghton and Long Lake source/point roundtrips required");assert.ok(discovered.unsupportedGeometry?.ok&&discovered.unsupportedGeometry.rejected,"known self-touching source geometry must fail closed");
  reports.push({width,firstFold,rememberedFold,quickPickLayout,mapRelation,rememberedLabel,forgetLabel,layoutBalance,axe:accessibilityReports.at(-1),firstScreenAvailableMs:recognitionMs,decisionGuidanceAvailableMs:decisionGuidanceMs,answerMapDetailsOrder:true,timingMethod:"synthetic Playwright DOM/content availability; not human comprehension",sourceGeometry:"actual acquisition artifact",weatherAndAdvisory:"synthetic behavioral fixtures",scenario:true,connectedState:true,statewideSearch:true,duplicateChoice:true,higginsGeometryRoundtrip:true,houghtonGeometryRoundtrip:true,longLakeGeometryRoundtrip:true,livePointRoundtrips:true,unsupportedGeometryFailClosed:true,mapPointSelection:true,sectionSelection:true,savedLake:true,shareRoundtrip:true,staleShareCleared:true,savedSelectionRace:true,coordinateFixtureConstrained:true,basemap:width===390?"actual CARTO raster tile loaded on the map; other responses remain replayed":"synthetic tile fixture",gisBrowserSource:"live-acquired geometry fixture",sourceFailure:true,offSeasonMapOnly:true,overflow:false,keyboard:true,touchTargets:true,pageErrors:errors});

  const higginsPage=await context.newPage(),higginsErrors=[],higginsCssResponses=[];higginsPage.on("pageerror",e=>higginsErrors.push(e.message));higginsPage.on("response",response=>{if(new URL(response.url()).pathname.endsWith("/shore.css"))higginsCssResponses.push(response.status());});
  await higginsPage.goto(url+"higgins-lake/index.html",{waitUntil:"domcontentloaded"});
  await higginsPage.locator("h1").waitFor({state:"visible"});assert.ok(higginsCssResponses.includes(200),width+"px Higgins page must load the shared shoreline stylesheet: "+JSON.stringify(higginsCssResponses));
  const higginsLayout=await higginsPage.evaluate(()=>{const main=document.querySelector("main"),h1=document.querySelector("h1"),status=document.querySelector(".higgins-verdict"),body=document.querySelector(".higgins-body"),before=document.querySelector(".higgins-before"),places=document.querySelector(".higgins-places"),cards=[...document.querySelectorAll(".higgins-research-card")],hr=h1.getBoundingClientRect(),sr=status.getBoundingClientRect(),br=before.getBoundingClientRect(),pr=places.getBoundingClientRect(),bodyDisplay=getComputedStyle(body).display,columns=getComputedStyle(body).gridTemplateColumns.trim().split(/\s+/).length,padding=cards.map(card=>{const p=getComputedStyle(card);return {top:parseFloat(p.paddingTop),right:parseFloat(p.paddingRight),bottom:parseFloat(p.paddingBottom),left:parseFloat(p.paddingLeft)};}),ps=[...main.querySelectorAll("p")].filter(p=>p.getClientRects().length).map(p=>({h:p.scrollHeight,ch:p.clientHeight,w:p.scrollWidth,cw:p.clientWidth}));return {width:innerWidth,mainWidth:Math.round(main.getBoundingClientRect().width),h1BeforeStatus:!!(h1.compareDocumentPosition(status)&Node.DOCUMENT_POSITION_FOLLOWING),statusVisible:sr.top>=0&&sr.bottom<=innerHeight,bodyDisplay,bodyColumns:columns,bodyStacked:bodyDisplay==="grid"&&columns===1&&pr.top>=br.bottom-2&&Math.abs(pr.left-br.left)<=2,beforeBottom:Math.round(br.bottom),placesTop:Math.round(pr.top),researchCardPadding:padding,researchCardCount:cards.length,clipped:ps.some(p=>p.h>p.ch+1||p.w>p.cw+1),overflow:document.documentElement.scrollWidth>innerWidth};});
  const paddingMinimum=width<=680?18:22,paddingPass=higginsLayout.researchCardCount===3&&higginsLayout.researchCardPadding.every(p=>p.left>=paddingMinimum&&p.right>=paddingMinimum&&p.top>=paddingMinimum&&p.bottom>=paddingMinimum-2);
  assert.ok(higginsLayout.h1BeforeStatus&&higginsLayout.statusVisible,width+"px Higgins verdict must follow the title and lead the first screen: "+JSON.stringify(higginsLayout));
  assert.ok(higginsLayout.bodyStacked,width+"px Higgins Before you swim and park choices must form one sequential layout: "+JSON.stringify(higginsLayout));
  assert.ok(paddingPass,width+"px Higgins research cards need the full internal padding standard: "+JSON.stringify(higginsLayout.researchCardPadding));
  assert.ok(!higginsLayout.clipped&&!higginsLayout.overflow,width+"px Higgins must not clip paragraphs or overflow: "+JSON.stringify(higginsLayout));
  if(width>=1280)assert.ok(higginsLayout.mainWidth>=1200,"Higgins and guide desktop frames must remain aligned");
  const higginsAxe=await new AxeBuilder({page:higginsPage}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa","best-practice"]).analyze();accessibilityReports.push({page:"higgins",width,violations:higginsAxe.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.length}))});assert.equal(higginsAxe.violations.length,0,width+"px Higgins axe violations: "+JSON.stringify(accessibilityReports.at(-1)));
  await higginsPage.screenshot({path:screenshots+"/higgins-"+width+".png",fullPage:true});assert.equal(higginsErrors.length,0,higginsErrors.join(";"));
  higginsReports.push({width,...higginsLayout,paddingMinimum,paddingPass,cssResponses:higginsCssResponses,axe:accessibilityReports.at(-1),pageErrors:higginsErrors});
  await higginsPage.close();
  await context.close();
 }
 const liveContext=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"reduce"}),livePage=await liveContext.newPage();
 await livePage.goto("https://chrisizworski.com/michigan-swimmers-itch/",{waitUntil:"domcontentloaded",timeout:45000});
 const liveGIS=await livePage.evaluate(async targets=>{
  const endpoint="https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/23/query",fields="OBJECTID,NAME,LAKE_NAME,COUNTY,ACRES_GIS",results=[];
  async function query(params){const response=await fetch(endpoint+"?"+new URLSearchParams(params),{mode:"cors"});if(!response.ok)throw Error("GIS HTTP "+response.status);const data=await response.json();if(data.error)throw Error("GIS query error "+JSON.stringify(data.error));return data;}
  for(const t of targets){
   const where="UPPER(LAKE_NAME) LIKE '%"+t.name.toUpperCase()+"%' AND UPPER(COUNTY) = '"+t.county.toUpperCase()+"'";
   const search=await query({where,outFields:fields,returnGeometry:"false",resultRecordCount:"25",f:"json"});
   const geometry=await query({objectIds:String(t.id),outFields:fields,returnGeometry:"true",outSR:"4326",f:"geojson"});
   const point=await query({geometry:t.lon+","+t.lat,geometryType:"esriGeometryPoint",inSR:"4326",outSR:"4326",spatialRel:"esriSpatialRelIntersects",returnGeometry:"false",outFields:fields,f:"json"});
   const feature=geometry.features?.[0];results.push({id:t.id,name:t.name,searchMatch:search.features?.some(f=>Number(f.attributes?.OBJECTID)===t.id)===true,geometryType:feature?.geometry?.type,vertexCount:feature?.geometry?.coordinates?.[0]?.length??0,pointMatch:point.features?.some(f=>Number(f.attributes?.OBJECTID)===t.id)===true});
  }
  return {origin:location.origin,results};
 },Object.values(discovered.discovery).map(x=>({id:x.item.id,name:x.item.name,county:x.item.county,lat:x.geometry.lake.lat,lon:x.geometry.lake.lon})));
 assert.equal(liveGIS.origin,"https://chrisizworski.com");assert.ok(liveGIS.results.length===3&&liveGIS.results.every(x=>x.searchMatch&&x.geometryType==="Polygon"&&x.vertexCount>20&&x.pointMatch),"production-origin browser CORS, search, geometry and point roundtrips");
 console.log("live production-origin GIS browser evidence",JSON.stringify(liveGIS));await liveContext.close();
 const fallbackContext=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
 await fallbackContext.route("**/api/carto-basemap-config",route=>route.fulfill({json:liveConfig,headers:{"Access-Control-Allow-Origin":"*"}}));
 await fallbackContext.route("https://a.basemaps.cartocdn.com/**",route=>route.abort());
 const fallbackPage=await fallbackContext.newPage();await fallbackPage.goto(url);await fallbackPage.locator("#browse-lakes summary").click();
 await fallbackPage.waitForFunction(()=>document.querySelector("#browse-status").textContent.includes("Some map tiles are unavailable."),{},{timeout:20000});
 assert.ok(await fallbackPage.locator("#lake-search").isVisible());assert.ok(await fallbackPage.getByRole("button",{name:"Find lake",exact:true}).isEnabled());await fallbackContext.close();
 const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
 const page=await context.newPage();await page.goto(url);assert.ok(await page.locator("noscript").isVisible());await context.close();
 await (await import("node:fs/promises")).writeFile(screenshots+"/report.json",JSON.stringify({evidenceKind:"automated",results:reports,higginsResults:higginsReports,timingTargets:{recognitionMs:5000,decisionGuidanceMs:15000},timingMethod:"synthetic Playwright DOM/content availability; not human comprehension",noJS:true,tileFailureFallback:true,liveProductionOriginGIS:liveGIS,accessibility:{method:"axe-core automated WCAG 2.2 A/AA and best-practice scan; manual keyboard checks also run",results:accessibilityReports,screenReader:"NOT VERIFIED"},creativeAcceptance:"NOT MEASURED"},null,2)+"\n");
}finally{await browser.close();server.close();}
