'use strict';
// Same real browser, viewport and no-JS visitor tasks against both captured source roots.
// Scope: static first-screen hierarchy and chapter navigation, not live map or AIS behavior.
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),http=require('node:http');
(async()=>{
 const i=process.argv.indexOf('--source-root');if(i<0)throw Error('Missing source root');
 const root=path.resolve(process.argv[i+1],'public');
 const server=http.createServer((req,res)=>{try{let f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root+path.sep))return res.writeHead(403).end();if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');res.setHeader('content-type',f.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/sturgeon-bay-ship-watch/';
 let b;try{
 b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const c=await b.newContext({viewport:{width:390,height:844},javaScriptEnabled:false,reducedMotion:'reduce'});
 await c.route('**/*',r=>r.request().url().startsWith(base.replace('/sturgeon-bay-ship-watch/','/'))?r.continue():r.abort());
 const p=await c.newPage();await p.goto(base);const y=Math.round(await p.locator('#harbor-map').evaluate(el=>el.getBoundingClientRect().top));
 const mapResult={id:'map-first',passed:y<350,observed:'390px no-JS map starts at '+y+' CSS pixels; threshold 350.'};
 const nav=p.getByRole('navigation',{name:'Explore Sturgeon Bay',exact:true});const reached=[];
 if(await nav.count()===1){for(const [name,id] of [['Cameras','harbor-cameras'],['Winter fleet','fleet-title'],['Bridge openings','rules-title'],['Where to watch','shore-title']]){const l=nav.getByRole('link',{name,exact:true});if(await l.count()!==1)continue;await l.click();const target=p.locator('#'+id);if(new URL(p.url()).hash==='#'+id&&await target.count()===1&&await target.evaluate(el=>{const b=el.getBoundingClientRect();return b.top>=0&&b.top<innerHeight}))reached.push(id);}}
 const body=await p.locator('body').innerText();const sources=await p.locator('a[href*="117.1101"]').count()>0&&await p.locator('a[href*="dcmm.org/explore/hours-admissions"]').count()>0&&await p.locator('#cam-sources a[data-camera-video]').count()===2;
 const truth=/actual bridge openings are not verified/i.test(body)&&/No public shipyard arrival schedule was identified/i.test(body);
 const identity=await p.locator('link[rel=canonical]').getAttribute('href')==='https://chrisizworski.com/sturgeon-bay-ship-watch/'&&/Built by\s+Chris Izworski/.test(await p.locator('footer').innerText())&&await p.locator('footer a[href="https://chrisizworski.com/chris-izworski/"]').count()===1;
 console.log(JSON.stringify({cases:[mapResult,{id:'chapter-navigation',passed:reached.length===4,observed:'Reached '+reached.length+' of four decision chapters by direct first-screen links: '+reached.join(', ')},{id:'source-fallback',passed:sources&&truth,observed:'Official source links and no-live-opening/no-arrival-schedule qualifiers: '+(sources&&truth)},{id:'canonical-identity',passed:identity,observed:'Canonical and visible creator credit preserved: '+identity}]}));
 }finally{if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
