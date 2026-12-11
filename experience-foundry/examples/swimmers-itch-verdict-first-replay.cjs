'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
function arg(name){const i=process.argv.indexOf(name);if(i<0||!process.argv[i+1])throw new Error('Missing '+name);return process.argv[i+1];}
const obs=x=>typeof x==='string'?x:JSON.stringify(x);
async function main(){
 const root=path.resolve(arg('--source-root')),dir=path.join(root,'public/michigan-swimmers-itch');
 const html=fs.readFileSync(path.join(dir,'index.html'),'utf8'),css=fs.readFileSync(path.join(dir,'shore.css'),'utf8'),js=fs.readFileSync(path.join(dir,'shore.js'),'utf8');
 const higgins=fs.readFileSync(path.join(dir,'higgins-lake/index.html'),'utf8');
 const evidence=await import(pathToFileURL(path.join(dir,'decision-evidence.mjs')).href);
 const mainDoc=html.replace('<link rel="stylesheet" href="shore.css">','<style>'+css+'</style>').replace('<script type="module" src="shore.js"></script>','');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname).replace(/^\\/+/, '')||'index.html',file=path.resolve(dir,name);if(file!==dir&&!file.startsWith(dir+path.sep)){res.writeHead(403);res.end();return;}fs.readFile(file,(error,body)=>{if(error){res.writeHead(404);res.end();return;}const type=({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream';res.writeHead(200,{'content-type':type,'cache-control':'no-store'});res.end(body);});});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});server.unref();const localBase='http://127.0.0.1:'+server.address().port+'/';
 const metrics=[];let noClip=true,noOverflow=true,mainStatusOrder=true,higginsStatusOrder=true,contrastPass=true,mapPass=true,higginsWide=true;
 try{
  const page=await browser.newPage();
  for(const [width,height] of [[360,844],[390,844],[768,900],[1440,900]]){
   await page.setViewportSize({width,height});await page.setContent(mainDoc,{waitUntil:'domcontentloaded'});
   await page.evaluate(()=>{
    const map=document.querySelector('#map');
    const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d','M80 190 C110 70 210 65 250 110 C320 85 390 140 500 175 C545 220 470 290 390 270 C310 250 250 315 190 265 C120 250 65 235 80 190 Z');p.setAttribute('class','lake-outline');map.replaceChildren(p);
    document.querySelector('#shoreline-legend').hidden=false;document.querySelector('#wind-legend').hidden=true;document.querySelector('#map-state').textContent='Mapped lake boundary only · no wind overlay.';
    const kind=document.querySelector('#map-kind');if(kind)kind.textContent='Mapped lake boundary';
    const last=document.querySelector('#last-lake');if(last){last.hidden=false;last.textContent='Last lake · Crystal Lake · Benzie County';}
    const forget=document.querySelector('#forget-last');if(forget){forget.hidden=false;forget.textContent='Forget';}
   });
   const m=await page.evaluate(()=>{
    function contrast(a,b){const rgb=x=>{const m=x.match(/[0-9.]+/g)||[];return m.slice(0,3).map(Number);};const lin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};const [r1,g1,b1]=rgb(a),[r2,g2,b2]=rgb(b);const l1=.2126*lin(r1)+.7152*lin(g1)+.0722*lin(b1),l2=.2126*lin(r2)+.7152*lin(g2)+.0722*lin(b2);return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);}
    const banner=document.querySelector('#swim-verdict-panel'),controls=document.querySelector('.dock-search'),h1=document.querySelector('h1'),map=document.querySelector('#map'),mapRect=map.getBoundingClientRect(),status=document.querySelector('#swim-verdict'),action=document.querySelector('#guide-action-summary'),legend=document.querySelector('#shoreline-legend'),wind=document.querySelector('#wind-legend'),main=document.querySelector('main');
    const ps=[...main.querySelectorAll('p')].filter(p=>p.getClientRects().length).map(p=>({h:p.scrollHeight,ch:p.clientHeight,w:p.scrollWidth,cw:p.clientWidth}));
    const statusStyle=getComputedStyle(status),bannerStyle=banner?getComputedStyle(banner):{backgroundColor:'rgb(255,255,255)'},legendText=getComputedStyle(legend),legendBg=getComputedStyle(legend);
    const root=document.querySelector('#main-answer'),decision=root?.querySelector('.decision'),mapArea=root?.querySelector('.maparea'),details=root?.querySelector('.comparison-details'),forget=document.querySelector('#forget-last'),forgetRect=forget?.getBoundingClientRect(),decisionRect=decision?.getBoundingClientRect(),mapAreaRect=mapArea?.getBoundingClientRect(),detailsRect=details?.getBoundingClientRect(),forgetLines=forget?(()=>{const range=document.createRange();range.selectNodeContents(forget);return range.getClientRects().length;})():0,stacked=innerWidth<=680;
    const layoutBalanced=!!decisionRect&&!!mapAreaRect&&!!detailsRect&&(stacked?(mapAreaRect.top>=decisionRect.bottom-3&&detailsRect.top>=mapAreaRect.bottom-3):(mapAreaRect.top<=decisionRect.top+4&&detailsRect.top>=decisionRect.bottom-3&&Math.abs(detailsRect.left-decisionRect.left)<=3&&detailsRect.right<=mapAreaRect.left+3&&Math.abs(detailsRect.bottom-mapAreaRect.bottom)<=120));
    return {width:innerWidth,height:innerHeight,statusBeforeControls:!!banner&&!!controls&&banner.compareDocumentPosition(controls)&Node.DOCUMENT_POSITION_FOLLOWING,
     h1BeforeStatus:!!h1&&!!banner&&h1.compareDocumentPosition(banner)&Node.DOCUMENT_POSITION_FOLLOWING,
     statusVisible:!!banner&&banner.getBoundingClientRect().top>=0&&banner.getBoundingClientRect().bottom<=innerHeight,
     actionVisible:!!action&&action.getBoundingClientRect().top>=0&&action.getBoundingClientRect().bottom<=innerHeight,
     mapVisible:mapRect.top>=0&&mapRect.bottom<=innerHeight,mapBottom:Math.round(mapRect.bottom),mainWidth:Math.round(main.getBoundingClientRect().width),
     legendVisible:!!legend&&!legend.hidden,windLegendHidden:wind.hidden,mapStroke:getComputedStyle(map.querySelector('.lake-outline')).strokeWidth,
     mapState:document.querySelector('#map-state').textContent,clipped:ps.some(p=>p.h>p.ch+1||p.w>p.cw+1),overflow:document.documentElement.scrollWidth>innerWidth,
     statusContrast:contrast(statusStyle.color,bannerStyle.backgroundColor),legendContrast:contrast(legendText.color,legendBg.backgroundColor),
     forgetLines,forgetWhiteSpace:forget?getComputedStyle(forget).whiteSpace:'',forgetWidth:forgetRect?Math.round(forgetRect.width):0,forgetNoWrap:!!forget&&forgetLines===1&&getComputedStyle(forget).whiteSpace==='nowrap'&&forgetRect.width>=44&&forget.scrollWidth<=forget.clientWidth+1,
     layoutBalanced};
   });
   metrics.push({page:'guide',...m});noClip&&=!m.clipped;noOverflow&&=!m.overflow;mainStatusOrder&&=m.statusBeforeControls&&m.h1BeforeStatus&&m.statusVisible&&m.actionVisible;mapPass&&=m.legendVisible&&m.windLegendHidden&&m.mapStroke==='3.5px'&&m.mapVisible;contrastPass&&=m.statusContrast>=4.5&&m.legendContrast>=4.5;
   const higginsPage=await browser.newPage({viewport:{width,height},deviceScaleFactor:1}),cssResponses=[];higginsPage.on('response',response=>{if(new URL(response.url()).pathname.endsWith('/shore.css'))cssResponses.push(response.status());});await higginsPage.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1')return route.continue();return route.abort();});await higginsPage.goto(localBase+'higgins-lake/index.html',{waitUntil:'domcontentloaded'});await higginsPage.waitForFunction(()=>{const body=document.querySelector('.higgins-body');return body&&getComputedStyle(body).display==='grid';});
   const h=await higginsPage.evaluate(()=>{
    function contrast(a,b){const rgb=x=>{const m=x.match(/[0-9.]+/g)||[];return m.slice(0,3).map(Number);};const lin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};const [r1,g1,b1]=rgb(a),[r2,g2,b2]=rgb(b);const l1=.2126*lin(r1)+.7152*lin(g1)+.0722*lin(b1),l2=.2126*lin(r2)+.7152*lin(g2)+.0722*lin(b2);return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);}
    const main=document.querySelector('main'),hero=document.querySelector('.higgins-hero'),h1=document.querySelector('h1'),status=document.querySelector('.higgins-verdict'),body=document.querySelector('.higgins-body'),before=document.querySelector('.higgins-before'),places=document.querySelector('.higgins-places'),cards=[...document.querySelectorAll('.higgins-research-card')],r=main.getBoundingClientRect(),s=status?.getBoundingClientRect(),b=body?.getBoundingClientRect(),beforeRect=before?.getBoundingClientRect(),placesRect=places?.getBoundingClientRect(),bodyDisplay=body?getComputedStyle(body).display:'',bodyColumns=body&&bodyDisplay==='grid'?getComputedStyle(body).gridTemplateColumns.trim().split(/\s+/).length:0,researchCardPadding=cards.map(card=>parseFloat(getComputedStyle(card).paddingLeft)),bodyStacked=bodyDisplay==='grid'&&!!beforeRect&&!!placesRect&&bodyColumns===1&&placesRect.top>=beforeRect.bottom-2&&Math.abs(placesRect.left-beforeRect.left)<=2,statusStyle=status?getComputedStyle(status.querySelector('h2')):{color:'rgb(0,0,0)'},statusBg=status?getComputedStyle(status):{backgroundColor:'rgb(255,255,255)'},ps=[...main.querySelectorAll('p')].filter(p=>p.getClientRects().length).map(p=>({h:p.scrollHeight,ch:p.clientHeight,w:p.scrollWidth,cw:p.clientWidth}));
    return {width:innerWidth,mainWidth:Math.round(r.width),heroColumns:hero?getComputedStyle(hero).gridTemplateColumns:'',bodyColumns:body?getComputedStyle(body).gridTemplateColumns:'',
     bodyDisplay,bodyColumnCount:bodyColumns,bodyStacked,researchCardCount:cards.length,beforeBottom:beforeRect?Math.round(beforeRect.bottom):null,placesTop:placesRect?Math.round(placesRect.top):null,researchCardPadding,
     h1BeforeStatus:!!h1&&!!status&&h1.compareDocumentPosition(status)&Node.DOCUMENT_POSITION_FOLLOWING,
     statusBeforeBody:!!status&&!!body&&status.compareDocumentPosition(body)&Node.DOCUMENT_POSITION_FOLLOWING,
     statusVisible:!!s&&s.top>=0&&s.bottom<=innerHeight,statusContrast:status?contrast(statusStyle.color,statusBg.backgroundColor):0,bodyTop:b?Math.round(b.top):null,
     clipped:ps.some(p=>p.h>p.ch+1||p.w>p.cw+1),overflow:document.documentElement.scrollWidth>innerWidth};
   });
   h.cssLoaded=cssResponses.includes(200);if(!h.cssLoaded)throw new Error(width+'px Higgins shared stylesheet did not load: '+JSON.stringify(cssResponses));metrics.push({page:'higgins',...h});noClip&&=!h.clipped;noOverflow&&=!h.overflow;higginsStatusOrder&&=h.h1BeforeStatus&&h.statusBeforeBody&&h.statusVisible;if(width>=1280)higginsWide&&=h.mainWidth>=1200;await higginsPage.close();
  }
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
 const hasSources=Array.isArray(evidence.EVIDENCE)&&evidence.EVIDENCE.length===8;
 const sourceTruth=/No live parasite measurements/i.test(html)&&/Wind and temperature (?:do not|cannot) establish swimming safety/i.test(html)&&html.includes('https://www.cdc.gov/swimmers-itch/about/')&&html.includes('mienviro.michigan.gov/nsite/beach/map/results')&&html.includes('gisagocss.state.mi.us')&&html.includes('waterqualitydata.us')&&higgins.includes('https://pmc.ncbi.nlm.nih.gov/articles/PMC6267424/')&&higgins.includes('https://doi.org/10.1371/journal.pone.0288948');
 const identity=html.includes('rel="canonical" href="https://chrisizworski.com/michigan-swimmers-itch/"')&&html.includes('https://chrisizworski.com/#person')&&html.includes('Built by')&&/index,follow/.test(html)&&/Michigan swimmer’s itch guide/i.test(html)&&higgins.includes('rel="canonical" href="https://chrisizworski.com/michigan-swimmers-itch/higgins-lake/"')&&higgins.includes('Built by')&&higgins.includes('https://chrisizworski.com/#person');
 const cases=[
  {id:'verdict-before-controls',passed:mainStatusOrder&&higginsStatusOrder,observed:'First-screen verdict ordering at all widths: '+obs(metrics.filter(x=>x.page==='guide'||x.page==='higgins').map(x=>({page:x.page,width:x.width,statusBeforeControls:x.statusBeforeControls??x.statusBeforeBody,h1BeforeStatus:x.h1BeforeStatus,statusVisible:x.statusVisible,actionVisible:x.actionVisible})))},
  {id:'truthful-map-only-state',passed:mapPass,observed:'Deterministic no-wind map-only rendering; synthetic outline used only to inspect cartographic styling, not geographic evidence: '+obs(metrics.filter(x=>x.page==='guide').map(x=>({width:x.width,mapVisible:x.mapVisible,legendVisible:x.legendVisible,windLegendHidden:x.windLegendHidden,mapStroke:x.mapStroke,mapState:x.mapState})))},
  {id:'higgins-full-width',passed:higginsWide,observed:'Higgins main widths: '+obs(metrics.filter(x=>x.page==='higgins').map(x=>({width:x.width,mainWidth:x.mainWidth,heroColumns:x.heroColumns,bodyColumns:x.bodyColumns})))},
  {id:'higgins-first-decision',passed:higginsStatusOrder,observed:'Higgins title/status/body order and first viewport: '+obs(metrics.filter(x=>x.page==='higgins').map(x=>({width:x.width,h1BeforeStatus:x.h1BeforeStatus,statusBeforeBody:x.statusBeforeBody,statusVisible:x.statusVisible})))},
  {id:'evidence-contrast-rhythm',passed:contrastPass&&metrics.filter(x=>x.page==='higgins').every(x=>x.heroColumns&&x.bodyColumns&&x.statusContrast>=4.5),observed:'Rendered text contrast and structured desktop/mobile sections: '+obs(metrics.map(x=>({page:x.page,width:x.width,statusContrast:x.statusContrast,legendContrast:x.legendContrast,heroColumns:x.heroColumns,bodyColumns:x.bodyColumns})))},
  {id:'source-and-safety-preservation',passed:hasSources&&sourceTruth,observed:'Eight lake history records retained: '+hasSources+'; historical/CDC/BeachGuard safety caveats retained: '+sourceTruth},
  {id:'remembered-forget-control',passed:metrics.filter(x=>x.page==='guide').every(x=>x.forgetNoWrap),observed:'Forget control remains a single unclipped line at all four widths: '+obs(metrics.filter(x=>x.page==='guide').map(x=>({width:x.width,forgetLines:x.forgetLines,forgetWhiteSpace:x.forgetWhiteSpace,forgetWidth:x.forgetWidth,forgetNoWrap:x.forgetNoWrap})))},
  {id:'guide-decision-layout-balance',passed:metrics.filter(x=>x.page==='guide').every(x=>x.layoutBalanced),observed:'Decision, map and evidence are contiguous on phone/tablet and the desktop map sits beside the complete evidence rail: '+obs(metrics.filter(x=>x.page==='guide').map(x=>({width:x.width,layoutBalanced:x.layoutBalanced})))},
  {id:'higgins-column-balance',passed:metrics.filter(x=>x.page==='higgins').every(x=>x.bodyStacked),observed:'Higgins before-swim and park-choice sections form a single sequential flow: '+obs(metrics.filter(x=>x.page==='higgins').map(x=>({width:x.width,bodyColumnCount:x.bodyColumnCount,bodyStacked:x.bodyStacked})))},
  {id:'higgins-research-card-padding',passed:metrics.filter(x=>x.page==='higgins').every(x=>x.researchCardCount===3&&x.researchCardPadding.length===3&&x.researchCardPadding.every(p=>p>=(x.width<=680?18:22))),observed:'Three research cards retain the full responsive internal padding standard: '+obs(metrics.filter(x=>x.page==='higgins').map(x=>({width:x.width,researchCardCount:x.researchCardCount,researchCardPadding:x.researchCardPadding})))},
  {id:'identity-and-indexability',passed:identity,observed:'Main guide canonical, Person entity, creator attribution, index/follow and query-first title/H1 retained: '+identity},
  {id:'no-clipping-and-reflow',passed:noClip&&noOverflow,observed:'Paragraph clipping and document overflow across both pages: '+obs(metrics.map(x=>({page:x.page,width:x.width,clipped:x.clipped,overflow:x.overflow})))}
 ];
 process.stdout.write(JSON.stringify({cases}));
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
