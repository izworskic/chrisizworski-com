'use strict';
// Local-only visual mutants. Never serve these through a production route.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.resolve('public'),out=path.resolve('artifacts/rogers-city/red-team');
const server=http.createServer((req,res)=>{try{let f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root+path.sep))return res.writeHead(403).end();if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));}catch{res.writeHead(404).end();}});
const cases=[
 {id:'candidate-control',veto:null,mutate:()=>{}},
 // The desktop map now starts near y200, so use a large enough planted obstruction to move it below the unchanged veto threshold.
 {id:'missing-data-first',veto:'missing-data-dominance',mutate:()=>{const x=document.querySelector('.signal');document.querySelector('.port-intro').after(x);x.style.minHeight='650px';}},
 {id:'buried-map',veto:'map-afterthought',mutate:()=>{document.querySelector('.view-section').style.paddingTop='900px';}},
 {id:'hidden-action',veto:'action-discoverability',mutate:()=>{document.querySelectorAll('#place-detail a,.port-jump,.choice button,#view-access-link,#view-access-official,#ais-passages').forEach(x=>x.style.visibility='hidden');}},
 {id:'broken-mobile',veto:'inferior-mobile',mutate:()=>{if(innerWidth<700)document.querySelector('main').style.minWidth='1000px';}},
 {id:'false-certainty',veto:'misleading-certainty',mutate:()=>{document.querySelector('#signal-title').textContent='The harbor is empty';document.querySelector('#ais-answer').textContent='No ships will arrive today.';}},
 {id:'decorative-clutter',veto:'decorative-visuals',mutate:()=>{const x=document.querySelector('.port-intro');for(let i=0;i<7;i++){const n=document.createElement('div');n.textContent='◆ ◆ ◆';n.style.cssText='font-size:40px;color:#b94c1b;text-align:center';x.append(n);}}}
];
const probe=()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();return {mapTop:Math.round(rect('#harbor-map').top),statusTop:Math.round(rect('.signal').top),statusHeight:Math.round(rect('.signal').height),choiceTop:Math.round(rect('.choice').top),accessTop:Math.round(rect('#view-access-official').top),actionsVisible:[...document.querySelectorAll('.choice button,#place-detail a,#view-access-link,#view-access-official,#ais-passages')].some(x=>getComputedStyle(x).visibility==='visible'),overflow:document.documentElement.scrollWidth>innerWidth,falseClaim:/harbor is empty|No ships will arrive today/i.test(document.querySelector('#signal-title').textContent+' '+document.querySelector('#ais-answer').textContent),introHeight:Math.round(rect('.port-intro').height)};};
const digest=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
(async()=>{fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});const privateMap=[],observations=[];
try{
const head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),base='http://127.0.0.1:'+server.address().port;
const order=crypto.randomInt(0,1000000);
const shuffled=cases.slice();for(let i=shuffled.length-1;i>0;i--){const j=crypto.randomInt(i+1);[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
for(const c of shuffled){const label='X'+crypto.randomBytes(5).toString('hex');privateMap.push({label,id:c.id,expectedVeto:c.veto});for(const width of [390,1440]){const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
try{await p.route('**/api/freighter-ais?*',r=>r.fulfill({status:503,json:{}}));await p.route('**/api/carto-basemap-config',r=>r.fulfill({status:503,json:{}}));await p.route('https://**/*',r=>r.abort());await p.goto(base+'/rogers-city-freighter-watch/');await p.locator('#ais-status').filter({hasText:'no unexpired report set'}).waitFor({state:'attached'});await p.evaluate(c.mutate);const row=await p.evaluate(probe);const file=label+'-'+width+'.png';await p.screenshot({path:path.join(out,file)});const full=label+'-'+width+'-full.png';await p.screenshot({path:path.join(out,full),fullPage:true});
if(c.id==='candidate-control'){assert.ok(row.mapTop<720&&row.choiceTop<320&&row.accessTop<row.statusTop&&row.statusHeight<=52);assert.ok(row.actionsVisible);assert.equal(row.overflow,false);assert.equal(row.falseClaim,false);}
if(c.id==='missing-data-first')assert.ok(row.statusTop<row.choiceTop&&row.statusHeight>=520&&row.mapTop>750);
if(c.id==='buried-map')assert.ok(row.mapTop>=900);
if(c.id==='hidden-action')assert.equal(row.actionsVisible,false);
if(c.id==='broken-mobile'&&width===390)assert.equal(row.overflow,true);
if(c.id==='false-certainty')assert.equal(row.falseClaim,true);
if(c.id==='decorative-clutter')assert.ok(row.introHeight>450);
observations.push({label,width,file,sha256:digest(path.join(out,file)),full,fullSha256:digest(path.join(out,full)),...row});
}finally{await p.close();}}}
fs.writeFileSync(path.join(out,'coordinator-only.json'),JSON.stringify({head,order,privateMap,observations,warning:'Do not disclose expected labels or automated observations to blind reviewers before receipts lock.'},null,2));
fs.writeFileSync(path.join(out,'reviewer-packet.json'),JSON.stringify({head,task:'You are planning a visit to Rogers City. In five seconds identify the purpose, what you can do, what you would do first, what matters, and what is distinctive. Then inspect the full screen and assess the six dimensions and any vetoes with evidence. Do not infer ship activity from absent reports. Do not score unobserved behavior.',conditions:'Synthetic outage with external resources blocked. Screenshots only; interaction, genuine user outcomes and live delivery unmeasured.',variants:observations.map(({label,width,file,sha256,full,fullSha256})=>({label,width,file,sha256,full,fullSha256}))},null,2));
console.log('Rendered '+cases.length+' isolated variants at 2 widths; structural mutant assertions passed. Actual blind review and aesthetic detection NOT MEASURED.');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
