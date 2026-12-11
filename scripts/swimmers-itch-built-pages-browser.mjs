import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createReadStream} from 'node:fs';
import {createRequire} from 'node:module';

const args=process.argv.slice(2);
const rootArg=args[args.indexOf('--root')+1];
if(!rootArg)throw new Error('Pass --root to the extracted verified public site.');
const root=path.resolve(rootArg);
const output=path.resolve('artifacts/swimmers-itch-built-pages');
fs.mkdirSync(output,{recursive:true});
const slugs=[
  ['','Michigan swimmer’s itch guide'],
  ['crystal-lake','Crystal Lake'],
  ['higgins-lake','Higgins Lake'],
  ['glen-lake','Glen Lake'],
  ['lake-leelanau','Lake Leelanau'],
  ['lime-lake','Lime Lake'],
  ['douglas-lake','Douglas Lake'],
  ['platte-lake','Platte Lake'],
  ['burt-lake','Burt Lake']
];
const sitemap=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
const robots=fs.readFileSync(path.join(root,'robots.txt'),'utf8');
const directory=fs.readFileSync(path.join(root,'michigan-swimmers-itch/index.html'),'utf8');
const robotGroup=(robots.match(/User-agent:\s*\*([\s\S]*?)(?:\n\n|$)/i)||[])[1]||'';
const robotDirectives=robotGroup.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
const globalRobotsAllow=robotDirectives.some(line=>/^Allow:\s*\/\s*$/i.test(line))&&!robotDirectives.some(line=>/^Disallow:\s*\/\s*$/i.test(line));
const pathAllowed=pathname=>!robotDirectives.some(line=>{const match=line.match(/^Disallow:\s*(\S+)/i);return match&&match[1]!=='/'&&pathname.startsWith(match[1]);});
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.xml':'application/xml','.txt':'text/plain; charset=utf-8','.woff2':'font/woff2'};
const server=http.createServer((request,response)=>{
  let pathname;
  try{pathname=decodeURIComponent(new URL(request.url,'http://127.0.0.1').pathname);}catch{response.writeHead(400).end();return;}
  let file=path.resolve(root,'.'+pathname);
  if(file!==root&&!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  if(!fs.existsSync(file)){response.writeHead(404).end('Not found');return;}
  response.setHeader('content-type',mime[path.extname(file).toLowerCase()]||'application/octet-stream');
  response.setHeader('cache-control','no-store');
  createReadStream(file).pipe(response);
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const address=server.address();
const base='http://127.0.0.1:'+address.port;
const playwrightPath=process.env.PLAYWRIGHT_MODULE;
if(!playwrightPath)throw new Error('PLAYWRIGHT_MODULE is required.');
const require=createRequire(import.meta.url);
const {chromium}=require(playwrightPath);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[];
try{
  for(const [width,height] of [[360,844],[390,844],[768,900],[1440,900]]){
    const context=await browser.newContext({viewport:{width,height},ignoreHTTPSErrors:true});
    for(const [slug,lake] of slugs){
      if((width===360||width===768)&&slug!=="higgins-lake"&&slug!=="")continue;
      const page=await context.newPage();
      const suffix=slug?slug+'/':'';
      const url='https://chrisizworski.com/michigan-swimmers-itch/'+suffix;
      const localUrl=base+'/michigan-swimmers-itch/'+suffix;
      const errors=[];
      page.on('pageerror',error=>errors.push(String(error.message||error)));
      let status=null,meta=null,error=null;
      try{
        const response=await page.goto(localUrl,{waitUntil:'domcontentloaded',timeout:20000});
        status=response?.status()??null;
        await page.locator('h1').first().waitFor({state:'visible',timeout:10000});
        meta=await page.evaluate(()=>{
          const canonical=document.querySelector('link[rel="canonical"]')?.href||null;
          const robots=document.querySelector('meta[name="robots"]')?.content||'';
          const h1=document.querySelector('h1');
          const rect=h1?.getBoundingClientRect();
          return {title:document.title,canonical,robots,h1:h1?.textContent?.trim()||'',
            h1Visible:!!(rect&&rect.width>0&&rect.height>0&&rect.top>=0&&rect.bottom<=innerHeight),
            horizontalOverflow:document.documentElement.scrollWidth>innerWidth,
            bodyTextLength:document.body.innerText.length,
            mainWidth:Math.round(document.querySelector('main')?.getBoundingClientRect().width||0),
            verdictFirst:(()=>{const v=document.querySelector('.swim-verdict-banner')||document.querySelector('.higgins-verdict'),next=document.querySelector('.dock-search')||document.querySelector('.higgins-body');return !!v&&!!next&&!!(v.compareDocumentPosition(next)&Node.DOCUMENT_POSITION_FOLLOWING)})(),
            verdictVisible:(()=>{const v=document.querySelector('.swim-verdict-banner')||document.querySelector('.higgins-verdict'),r=v?.getBoundingClientRect();return !!r&&r.top>=0&&r.bottom<=innerHeight})(),
            paragraphsClipped:[...document.querySelectorAll('main p')].filter(p=>p.getClientRects().length).some(p=>p.scrollHeight>p.clientHeight+1||p.scrollWidth>p.clientWidth+1)};
        });
        const expectedCanonical=url;
        const checks={
          http200:status===200,
          canonical:meta.canonical===expectedCanonical,
          indexFollow:/\bindex\b/i.test(meta.robots)&&/\bfollow\b/i.test(meta.robots)&&!/\bnoindex\b/i.test(meta.robots),
          sitemap:sitemap.includes('<loc>'+expectedCanonical+'</loc>'),
          directory:slug?directory.includes('href="/michigan-swimmers-itch/'+slug+'/"'):true,
          robotsAllows:globalRobotsAllow&&pathAllowed('/michigan-swimmers-itch/'+slug+'/'),
          heading:meta.h1.toLowerCase().includes(lake.toLowerCase()),
          rendered:meta.h1Visible&&meta.bodyTextLength>100,
          noHorizontalOverflow:!meta.horizontalOverflow,
          verdictFirst:slug===''||slug==='higgins-lake'?meta.verdictFirst&&meta.verdictVisible:true,
          noClippedParagraphs:!meta.paragraphsClipped,
          desktopWidth:width<1280||slug!==''&&slug!=='higgins-lake'||meta.mainWidth>=1200
        };
        const passed=Object.values(checks).every(Boolean);
        const screenshot=output+'/'+(slug||'guide')+'-'+width+'.png';
        await page.screenshot({path:screenshot,fullPage:true});
        results.push({slug,lake,width,status:passed?'PASS':'FAIL',httpStatus:status,checks,meta,screenshot,pageErrors:errors});
      }catch(e){
        error=String(e.message||e);
        results.push({slug,lake,width,status:'NOT_MEASURED',httpStatus:status,error,pageErrors:errors});
      }finally{await page.close();}
    }
    await context.close();
  }
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
const complete=results.length===22&&results.every(item=>item.status==='PASS');
const report={schemaVersion:1,head:process.env.GITHUB_SHA||'UNAVAILABLE',evaluatedAt:new Date().toISOString(),
  status:complete?'PASS':'FAIL',verificationKind:'Rendered browser check of the exact-head verified-site-output artifact; not a direct public-origin crawl.',
  canonicalOrigin:'https://chrisizworski.com',robotsGlobalAllow:globalRobotsAllow,
  robotsText:robots,viewports:[{width:360,height:844,scope:"guide+higgins"},{width:390,height:844,scope:"guide+higgins"},{width:768,height:900,scope:"guide+higgins"},{width:1440,height:900,scope:"guide+higgins"}],results,
  limitation:'Vercel preview authentication may prevent anonymous external inspection. This report proves the exact-head build artifact renders and emits indexable metadata; it is not a search-engine indexation report or a public-origin crawl.'};
fs.writeFileSync(output+'/report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,head:report.head,results:results.map(x=>({slug:x.slug,width:x.width,status:x.status,checks:x.checks}))}));
if(!complete)process.exitCode=1;
