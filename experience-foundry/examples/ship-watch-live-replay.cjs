'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const arg=process.argv.indexOf('--source-root');if(arg<0||!process.argv[arg+1])throw Error('Missing captured source');
const source=path.resolve(process.argv[arg+1],'public');
const route=['/saginaw-river-ship-watch/','/marquette-ore-dock/','/great-lakes-freighter-tracking/'].find(x=>fs.existsSync(path.join(source,x,'index.html')));if(!route)throw Error('No owning page');
const mack=route.includes('great-lakes'),bay=route.includes('saginaw'),site=mack?'mackinac':bay?'saginaw':'marquette';
const now=Date.parse('2026-12-03T18:00:00Z');
const v=(mmsi,name,lat,lon,age)=>({mmsi,name,lat,lon,seen:new Date(now-age*60000).toISOString(),speedKnots:9,course:100,shipType:70,lengthMeters:210,source:'fixture',destination:'TEST REPORTED DESTINATION'});
const near=mack?v('123456789','TEST LOCAL',45.817,-84.74,1):bay?v('123456789','TEST LOCAL',43.6,-83.89,1):v('123456789','TEST LOCAL',46.58,-87.38,1);
const far=mack?v('234567890','TEST DISTANT',45.85,-86.05,1):v('234567890','TEST DISTANT',45.83,-84.75,1);
const old={...near,mmsi:'345678901',name:'TEST EXPIRED',seen:new Date(now-31*60000).toISOString()};
const cases=[],add=(id,passed,observed)=>cases.push({id,passed:Boolean(passed),observed:JSON.stringify(observed)});
let calls=0;
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://local');
 if(u.pathname==='/api/freighter-ais'){calls++;res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,...(u.searchParams.get('shipWatch')==='1'?{displayPolicy:'authorized-ship-watch-v1'}:{}),checkedAt:new Date(now).toISOString(),vessels:[near,far,old],attribution:[{source:'fixture',credit:'TEST FIXTURE ONLY'}]}));}
 if(u.pathname.startsWith('/api/'))return res.writeHead(503,{'content-type':'application/json'}).end('{}');
 let file=path.resolve(source,'.'+u.pathname);if(!file.startsWith(source+path.sep))return res.writeHead(403).end();try{if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const context=await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce'});await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 const page=await context.newPage();page.setDefaultTimeout(3500);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(now)});await page.goto(base+route+(mack?'#mackinac':''));await page.waitForLoadState('networkidle');
 const marker=n=>page.locator(mack?'.tracker-ship-marker[title="'+n+'"]':'.live-vessel-marker[title="'+n+'"]');
 const detail=page.locator(mack?'#ship-inspector':'#live-inspector');
 const before={requests:calls,localMarkers:await marker('TEST LOCAL').count(),expired:await marker('TEST EXPIRED').count(),distant:await marker('TEST DISTANT').count()};
 let localSelected=false;
 if(before.localMarkers){await marker('TEST LOCAL').click();localSelected=(await detail.innerText()).includes('TEST LOCAL');}
 add('local-current-report',localSelected&&before.expired===0,{...before,localSelected});
 // Same action on the original map if it provides controls, otherwise record the missing interaction.
 const host=page.locator(mack?'#freighterMap':site==='saginaw'?'#live-ship-map, #river-map':'#live-ship-map, #carto-map');
 const zoom=host.locator('.leaflet-control-zoom-out').first();let zooms=0;
 const inMap=async n=>{const q=marker(n);if(!(await q.count())||!(await q.isVisible())||!(await host.isVisible()))return false;const [a,b]=await Promise.all([q.boundingBox(),host.boundingBox()]);return !!a&&!!b&&a.x+a.width/2>b.x+8&&a.x+a.width/2<b.x+b.width-8&&a.y+a.height/2>b.y+8&&a.y+a.height/2<b.y+b.height-8;};
 const closePopup=page.locator('.leaflet-popup-close-button').first();if(localSelected&&await closePopup.count()&&await closePopup.isVisible()){await page.clock.runFor(700);await closePopup.click();}
 // Prefer the public Great Lakes extent when present, otherwise use manual zoom.
 // Both paths still require actually opening the distant marker and reading the report.
 const extent=page.getByRole('button',{name:'Great Lakes',exact:true}).first();
 const hasExtent=await extent.count()&&await extent.isVisible();
 if(hasExtent){await extent.click();await page.clock.runFor(500);}
 else if(await zoom.count()&&await zoom.isVisible()){for(let i=0;i<7;i++){if(await zoom.getAttribute('aria-disabled')==='true')break;await zoom.click();zooms++;await page.clock.runFor(500);if(await inMap('TEST DISTANT'))break;}}
 let distantSelected=false,reportedDestination=false;
 if(await inMap('TEST DISTANT')){
  // At lake-wide scale two valid hull glyphs can overlap. Use the visible,
  // named vessel control instead of forcing a click at an occluded position.
  const named=page.locator('#live-vessels').getByRole('button',{name:'TEST DISTANT',exact:true});
  if(hasExtent&&await named.count()&&await named.isVisible())await named.click();
  else await marker('TEST DISTANT').click();
  const content=await detail.innerText();
  distantSelected=content.includes('TEST DISTANT');reportedDestination=content.includes('TEST REPORTED DESTINATION');
 }
 add('distant-current-report',distantSelected&&reportedDestination,{zooms,usedPublicExtent:Boolean(hasExtent),requests:calls,distantSelected,reportedDestination,route:page.url().includes(route)});
 // Old maps can have deliberate absence of current data, but a script exception is never a baseline gain.
 assert.deepEqual(errors,[]);await context.close();
 const staticContext=await browser.newContext({javaScriptEnabled:false});await staticContext.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());const staticPage=await staticContext.newPage();await staticPage.goto(base+route);
 const canonical=await staticPage.locator('link[rel=canonical]').getAttribute('href');const links=await staticPage.locator('a[href*="google.com/maps/search/"]').count();
 add('shore-and-identity',canonical==='https://chrisizworski.com'+route&&links>0,{canonical,publicSearchLinks:links});await staticContext.close();
 }finally{await browser.close();server.close();}
 console.log(JSON.stringify({cases}));
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
