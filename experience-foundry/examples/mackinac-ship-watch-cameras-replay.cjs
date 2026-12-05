'use strict';
const {chromium}=require('playwright'), http=require('node:http'), fs=require('node:fs'), path=require('node:path');
const arg=process.argv.indexOf('--source-root');
if(arg<0||!process.argv[arg+1])throw Error('Missing captured source');
const root=path.resolve(process.argv[arg+1],'public'), route='/mackinac-bridge-ship-watch/';
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jxZkAAAAASUVORK5CYII=','base64');
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://local');
 if(u.pathname.startsWith('/api/'))return res.writeHead(503).end();
 let f=path.resolve(root,'.'+u.pathname);
 if(!f.startsWith(root+path.sep))return res.writeHead(404).end();
 try{
  if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');
  return res.writeHead(200,{'content-type':{'.html':'text/html','.js':'application/javascript','.css':'text/css'}[path.extname(f)]||'application/octet-stream'}).end(fs.readFileSync(f));
 }catch{return res.writeHead(404).end();}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const cases=[],add=(id,passed,observed)=>cases.push({id,passed,observed});
 try{
  const p=await b.newPage({viewport:{width:390,height:850}}), requested=[], errors=[];
  let outage=false;
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin===base)return r.continue();
   const match=u.hostname==='www.mackinacbridge.org'&&u.pathname.match(/\/MacBridge_image([1-5])_/);
   if(!match)return r.abort();
   requested.push(Number(match[1]));
   return outage?r.fulfill({status:503,body:''}):r.fulfill({contentType:'image/png',body:pixel});
  });
  await p.goto(base+route,{waitUntil:'domcontentloaded'});
  const above=await p.evaluate(()=>document.getElementById('span-now')?.nextElementSibling?.id==='live-map'&&Boolean(document.getElementById('live-map')?.compareDocumentPosition(document.querySelector('.camera'))&Node.DOCUMENT_POSITION_FOLLOWING));
  add('map-first',above,'Ship answer is immediately followed by the map before the camera area.');
  const c=p.locator('#bridge-camera-carousel');
  let comparison=false, failed=false;
  if(await c.count()){
   const initial=requested.length;
   await c.scrollIntoViewIfNeeded();
   await c.getByText('Official still image.',{exact:false}).waitFor();
   const next=c.getByRole('button',{name:'Next bridge camera'});
   await next.focus();await p.keyboard.press('Enter');
   await c.getByText('Official still image.',{exact:false}).waitFor();
   comparison=initial===0&&requested.join(',')==='3,4'&&await next.evaluate(e=>document.activeElement===e);
   outage=true;await next.click();
   await c.getByText('This view is unavailable here.',{exact:false}).waitFor();
   failed=await c.locator('img').count()===0&&/#cam2$/.test(await p.locator('#bridge-camera-official').getAttribute('href'));
  }
  add('compare-angles-on-page',comparison,comparison?'Camera 3 loaded on reaching the carousel; Camera 4 followed a keyboard switch without losing focus.':'Baseline has publisher link, not an embedded selector.');
  add('camera-outage-fallback',failed,failed?'A failed Camera 2 removed the old image and kept the exact publisher link.':'No on-page camera load and failure UI.');
  if(errors.length)throw Error(errors.join('; '));
  const staticPage=await b.newPage({javaScriptEnabled:false});
  await staticPage.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await staticPage.goto(base+route);
  add('official-link-without-js',await staticPage.locator('.camera a[href*="mackinacbridge.org/fares-traffic/bridge-cam/"]:visible').count()>0,'The official camera link remains available without client scripts.');
 }finally{await b.close();server.close();}
 console.log(JSON.stringify({cases}));
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
