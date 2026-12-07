'use strict';
const {chromium}=require('playwright'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const root=path.resolve('public'), real=process.env.REAL_BRIDGE_CAMERAS==='1';
const pix=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jxZkAAAAASUVORK5CYII=','base64');
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.startsWith('/api/'))return res.writeHead(503,{'content-type':'application/json'}).end('{}');
  let p=path.resolve(root,'.'+url.pathname);
  if(!p.startsWith(root+path.sep))return res.writeHead(404).end();
  try{if(fs.statSync(p).isDirectory())p=path.join(p,'index.html');
   return res.writeHead(200,{'content-type':{'.html':'text/html','.js':'application/javascript','.css':'text/css'}[path.extname(p)]||'application/octet-stream'}).end(fs.readFileSync(p));
  }catch{return res.writeHead(404).end();}
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of (real?[390,1440]:[360,390,768,1440])){
   const context=await b.newContext({viewport:{width,height:850}}), seen=[], errors=[];
   let fail=false;
   await context.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin===base)return r.continue();
    const m=u.hostname==='www.mackinacbridge.org'&&u.pathname.match(/^\/wp-content\/camimages\/MacBridge_image([1-5])_(?:medium|large)\.jpg$/);
    if(!m)return r.abort();
    seen.push(Number(m[1]));
    if(fail)return r.fulfill({status:503,body:''});
    if(real){
      try{
       const {stdout}=await require('node:util').promisify(require('node:child_process').execFile)('curl',['-fsSL','--max-time','9','-H','Referer: https://chrisizworski.com/mackinac-bridge-ship-watch/',u.href],{encoding:'buffer',maxBuffer:8500000});
       assert.equal(stdout.readUInt16BE(0),0xffd8);
       return r.fulfill({contentType:'image/jpeg',body:stdout});
      }catch{return r.abort();}
    }
    return r.fulfill({contentType:'image/png',body:pix});
   });
   const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+'/mackinac-bridge-ship-watch/');
   const c=p.getByRole('region',{name:'Bridge Authority camera views'});
   const pick=c.getByRole('combobox',{name:'Camera view'});
   await pick.waitFor();
   assert.equal(await pick.locator('option').count(),5);
   assert.deepEqual(seen,[],'no frames fetched while the camera area is below the map');
   assert.match(await pick.locator('option:checked').innerText(),/Bridge View Park/);
   const next=c.getByRole('button',{name:'Next bridge camera'});
   const prev=c.getByRole('button',{name:'Previous bridge camera'});
   await c.scrollIntoViewIfNeeded();
   await c.getByText('Official still image.',{exact:false}).waitFor();
   assert.deepEqual(seen,[3],'Bridge View Park loads on scroll with no click');
   assert.ok(await c.locator('img').evaluate(e=>e.complete&&e.naturalWidth>0));
   await p.evaluate(()=>scrollTo(0,0));
   await c.scrollIntoViewIfNeeded();
   assert.deepEqual(seen,[3],'reentering the camera area does not trigger another load');
   if(real){
    for(const [i,n] of [[1,4],[2,2],[3,1],[4,5]]){
      await pick.selectOption(String(i));await c.getByText('Official still image.',{exact:false}).waitFor();
      assert.equal(seen.at(-1),n);assert.ok(await c.locator('img').evaluate(e=>e.naturalWidth>32),'decoded real provider image');
    }
    if(process.env.SCREENSHOTS){await pick.selectOption('0'); await c.getByText('Official still image.',{exact:false}).waitFor();fs.mkdirSync(process.env.SCREENSHOTS,{recursive:true});await p.locator('#bridge-cameras').screenshot({path:path.join(process.env.SCREENSHOTS,'mackinac-cameras-'+width+'.png')});}
   }else{
    fail=true;await next.click();
    await c.getByText('This view is unavailable here.',{exact:false}).waitFor();
    assert.equal(await c.locator('img').count(),0,'do not keep previous view under a different camera name');
    assert.match(await p.locator('#bridge-camera-official').getAttribute('href'),/#cam4$/);
    fail=false;
    // The test route may retain a previous failure in the minute cache. Move to a new camera.
    await next.click();await c.getByText('Official still image.',{exact:false}).waitFor();
    assert.equal(seen.at(-1),2);
    await pick.selectOption('0');await c.getByText('Official still image.',{exact:false}).waitFor();
    await prev.focus();await p.keyboard.press('Enter');
    await c.getByText('Official still image.',{exact:false}).waitFor();
    assert.equal(await pick.inputValue(),'4','keyboard wraps from first to last');
    assert.ok(await prev.evaluate(el=>document.activeElement===el));
   }
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.deepEqual(errors,[]);
   await context.close();
   console.log(width+' carousel, one selected feed, keyboard and '+(real?'real image delivery':'outage')+' verified');
  }
  if(!real){
   const legacy=await b.newContext({viewport:{width:390,height:850}});
   await legacy.addInitScript(()=>{ delete window.IntersectionObserver; });
   let frames=0;
   await legacy.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===base)return r.continue();
    if(u.hostname==='www.mackinacbridge.org'&&u.pathname.includes('/camimages/')){frames++;return r.fulfill({contentType:'image/png',body:pix});}
    return r.abort();
   });
   const fallback=await legacy.newPage();await fallback.goto(base+'/mackinac-bridge-ship-watch/#bridge-cameras');
   const card=fallback.getByRole('region',{name:'Bridge Authority camera views'});
   await card.scrollIntoViewIfNeeded();
   assert.equal(frames,0);
   await card.getByRole('button',{name:'Load this camera'}).click();
   await card.getByText('Official still image.',{exact:false}).waitFor();
   assert.equal(frames,1);
   await legacy.close();
  }
  const ctx=await b.newContext({javaScriptEnabled:false});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const p=await ctx.newPage();await p.goto(base+'/mackinac-bridge-ship-watch/');
  assert.equal(await p.locator('#bridge-camera-sources a:visible').count(),5);
  assert.equal(await p.locator('#bridge-camera-carousel').isVisible(),false);
  await ctx.close();
  console.log('No-JavaScript official camera links verified');
 }finally{await b.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
