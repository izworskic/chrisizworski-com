'use strict';
// Offline comparison only. No changes to public pages, APIs, or data permissions.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),cp=require('node:child_process');
const oldRoot=path.resolve('.calcite-control-base/public'),newRoot=path.resolve('public'),out=path.resolve('artifacts/rogers-city/paired-review');
const legacyCss=`
/* 1.2.1 proxy: compact operational answer and connected public-viewpoint atlas.
   Retain the existing evidence contract and all controls. */
main{max-width:1240px;padding:20px 24px 40px}
h1{font-size:clamp(2rem,4vw,3rem);line-height:1.1;margin-bottom:6px}
.lede{max-width:850px}
.signal{margin:14px 0 16px;padding:12px 15px;grid-template-columns:minmax(0,1fr) auto;gap:12px}
.signal h2{font-size:1.3rem}.signal p{margin:4px 0}
.signal .eyebrow{margin-bottom:4px}.report-summary{margin:6px 0;padding:5px 0}
.report-summary dd{font-size:1.35rem}.signal-actions{min-width:185px;gap:5px}
.signal-actions .action-link{font-size:.85rem}
.choice{margin:9px 0;gap:10px}.choice button{padding:10px 12px}
.choice strong{font-size:clamp(1.2rem,2vw,1.65rem)}
.atlas{grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:16px}
#harbor-map{height:clamp(400px,49vh,520px)}
#place-detail{padding:14px}.ships{margin-top:12px}
.legacy-status-detail{border:0;padding:0;margin:3px 0 0}
.legacy-status-detail summary{font-size:.8rem;min-height:44px;display:flex;align-items:center}
#ais-credit:empty,#destination-summary:empty{display:none}
.legacy-visit{font-size:.85rem;color:var(--muted);margin-top:8px}
@media(max-width:740px){
 main{padding:12px 14px 32px}
 h1{font-size:clamp(1.95rem,7.2vw,2.5rem)}
 .lede{font-size:.9rem;margin-bottom:5px}
 .signal{display:block;margin:9px 0 12px;padding:9px 10px}
 .signal .eyebrow{font-size:.64rem}.signal h2{font-size:1.15rem}
 #ais-answer{font-size:.83rem}
 .signal-actions{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:5px}
 .signal-actions button,.signal-actions .action-link{width:auto;flex:1 1 100px;font-size:.75rem;min-height:44px;padding:5px}
 .choice strong{font-size:1.12rem}.choice small{font-size:.73rem}
 .atlas{grid-template-columns:1fr;gap:10px}#harbor-map{height:340px}
 .map-controls{margin:5px 0 8px}.map-controls button{flex:1;font-size:.8rem;padding:5px}
}
`;
function legacyControl(html){
 // Keep current user task, exact legacy engine, schema, all IDs and official links.
 const counts=html.match(/<dl class="report-summary"[\s\S]*?<\/dl>/)?.[0];
 const status=html.match(/<p id="ais-status"[\s\S]*?<\/p>/)?.[0];
 const credit=html.match(/<p id="ais-credit"[\s\S]*?<\/p>/)?.[0];
 if(!counts||!status||!credit)throw Error('legacy control source changed');
 html=html.replace(counts,'').replace(status,'').replace(credit,'');
 html=html.replace('<p id="destination-summary"', '<details class="legacy-status-detail"><summary>Report counts and source details</summary>'+counts+status+credit+'</details><p id="destination-summary"');
 html=html.replace('Ship activity is not yet verified','Recent vessel reports').replace('Check the reports before making a freighter-only trip. A missing report does not mean the harbor is empty.','Choose a public viewpoint and check the most recent reports before traveling.');
 html=html.replace('<h2 id="view-heading">Choose your view</h2>','<h2 id="view-heading">Find your viewing spot</h2>');
 html=html.replace('</head>','<style>'+legacyCss+'</style></head>');
 return html;
}
function serve(kind){const root=['challenger','dual-task'].includes(kind)?newRoot:oldRoot;const s=http.createServer((req,res)=>{try{let f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root+path.sep))return res.writeHead(403).end();if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');let bytes=fs.readFileSync(f);if(kind==='legacy-proxy'&&f.endsWith('/rogers-city-freighter-watch/index.html'))bytes=legacyControl(bytes.toString('utf8'));if(kind==='challenger'&&f.startsWith(path.join(newRoot,'rogers-city-freighter-watch')+path.sep)){
 // The frozen challenger HTML needs the matching CSS and JS from head 042e32bb,
 // not the live candidate script, which rightly rejects incompatible cached markup.
 const asset=path.basename(f);
 if(asset==='index.html')bytes=fs.readFileSync('tests/fixtures/rogers-city-experience-os-2-challenger.html');
 else if(asset==='watch.css'||asset==='watch.js')bytes=fs.readFileSync('tests/fixtures/rogers-city-experience-os-2-challenger.'+asset);
}res.end(bytes);}catch{res.writeHead(404).end();}});return new Promise(resolve=>s.listen(0,'127.0.0.1',()=>resolve({s,origin:'http://127.0.0.1:'+s.address().port})));}
const digest=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const kinds=['baseline','legacy-proxy','challenger','dual-task'];
(async()=>{fs.mkdirSync(out,{recursive:true});const servers={};let browser;try{for(const k of kinds)servers[k]=await serve(k);browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
const head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),baseline=cp.execFileSync('git',['-C','.calcite-control-base','rev-parse','HEAD'],{encoding:'utf8'}).trim(),key=[],rows=[];
assert.equal(baseline,'75db2d05ad6d415ea20edb72a36d4305122493be');
const ordered=kinds.slice();for(let i=ordered.length-1;i>0;i--){let j=crypto.randomInt(i+1);[ordered[i],ordered[j]]=[ordered[j],ordered[i]];}
for(const kind of ordered){const label='P'+crypto.randomBytes(5).toString('hex');key.push({label,kind});for(const width of [390,1440])for(const state of ['unavailable','reported']){
const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});try{
await p.route('https://**/*',r=>r.abort());
if(kind==='dual-task')await p.route(/\/rogers-city-freighter-watch\/(?:harbor-nancy-anne-2020|calcite-quarry-2007)\.webp$/,r=>r.abort());
await p.route('**/api/carto-basemap-config',r=>r.fulfill({status:503,json:{}}));
await p.route('**/api/freighter-ais?*',r=>{const seen=new Date(Date.now()-60000).toISOString();return state==='unavailable'?r.fulfill({status:503,json:{}}):r.fulfill({json:{ok:true,displayPolicy:'authorized-ship-watch-v1',checkedAt:seen,attribution:[{source:'aishub',credit:'Synthetic comparison fixture'}],vessels:[{mmsi:'123456789',name:'Fixture cargo',seen,source:'aishub',lat:45.4173,lon:-83.7733,shipType:70,speedKnots:0,course:0}]}});});
await p.goto(servers[kind].origin+'/rogers-city-freighter-watch/');
await p.locator('#map-status').filter({hasText:'Basemap unavailable'}).waitFor();
if(state==='reported')await p.locator('#signal-title').filter({hasText:'1 recent commercial ship report'}).waitFor();else await p.waitForFunction(()=>document.querySelector('#ais-refresh')&&!document.querySelector('#ais-refresh').disabled&&document.querySelector('#ais-status').textContent.includes('Refresh failed'));
const first=label+'-'+width+'-'+state+'.png',full=label+'-'+width+'-'+state+'-full.png';
await p.screenshot({path:path.join(out,first)});await p.screenshot({path:path.join(out,full),fullPage:true});
const measure=await p.evaluate(()=>{const top=s=>Math.round(document.querySelector(s).getBoundingClientRect().top);return {mapTop:top('#harbor-map'),statusTop:top('.signal'),choiceTop:top('.choice'),accessTop:document.querySelector('#view-access-official')?top('#view-access-official'):null,signalHeight:Math.round(document.querySelector('.signal').getBoundingClientRect().height),overflow:document.documentElement.scrollWidth>innerWidth};});
assert.equal(measure.overflow,false);
if(kind==='dual-task'){
 assert.ok(measure.choiceTop<320&&measure.accessTop<measure.statusTop,'public viewpoints and access must precede the ship evidence');assert.ok(measure.mapTop<720,'map must begin on first screen');
 if(state==='unavailable'){assert.ok(measure.signalHeight<=52,'unavailable ship evidence must remain an inline note');assert.ok(await p.locator('#ais-passages').isVisible());}
 else assert.ok(await p.locator('#ais-answer').isVisible());
 await p.waitForFunction(()=>document.querySelector('.dual-photo').dataset.media==='unavailable');
 assert.equal(await p.locator('[data-view-photo=quarry]').getAttribute('src'),null,'Quarry image must not load before quarry selection');
 for(const a of await p.locator('.signal-actions .action-link:visible,#ais-refresh,.dual-details summary').all()){const b=await a.boundingBox();assert.ok(b&&b.height>=44&&b.x>=0&&b.x+b.width<=width+1);}
 await p.locator('.dual-details summary').click();assert.ok(await p.locator('#ais-status').isVisible());assert.deepEqual(await p.locator('.report-summary dd').allTextContents(),state==='reported'?['1','0','0']:['—','—','—']);await p.locator('.dual-details summary').click();
}
await p.locator('[data-place=quarry]').click();assert.match(await p.locator('#place-detail').innerText(),/Quarry View/);assert.match(await p.locator('#view-access-link,#place-detail .action-primary').getAttribute('href'),/Quarry%20View/);
if(kind==='dual-task'){await p.waitForFunction(()=>document.querySelector('[data-view-photo=quarry]').dataset.media==='unavailable');assert.ok(await p.locator('.dual-photo').evaluate(f=>getComputedStyle(f.querySelector('.photo-frame')).display==='none'&&f.getBoundingClientRect().height<160),'blocked archive image must retain a concise credit without a blank image');}
await p.locator('[data-place=harbor]').click();assert.match(await p.locator('#place-detail').innerText(),/Harbor View/);
if(state==='reported'){await p.locator('#ais-vessels button').click();assert.match(await p.locator('#ais-detail').innerText(),/Fixture cargo/);}
const changed=label+'-'+width+'-'+state+'-changed.png';await p.screenshot({path:path.join(out,changed),fullPage:true});
rows.push({label,width,state,first,firstSha256:digest(path.join(out,first)),full,fullSha256:digest(path.join(out,full)),changed,changedSha256:digest(path.join(out,changed)),measure,task:'AUTOMATED_PASS'});
}finally{await p.close();}}}
// Separate real-source photograph evidence, excluded from blinded matched comparison.
const media=[];
for(const width of [360,390,768,1440]){
 const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
 try{
 await p.route('https://**/*',r=>r.abort());
 await p.route('**/api/freighter-ais?*',r=>r.fulfill({status:503,json:{}}));
 await p.route('**/api/carto-basemap-config',async r=>{try{const response=await fetch('https://chrisizworski.com/api/carto-basemap-config',{signal:AbortSignal.timeout(10000)});return r.fulfill({status:response.status,json:await response.json()});}catch{return r.fulfill({status:503,json:{}});}});
 // Let real CARTO tile requests through only for the separate live-source render.
 await p.route(/^https:\/\/[a-d]\.basemaps\.cartocdn\.com\/rastertiles\/voyager\//,r=>r.continue());
 await p.goto(servers['dual-task'].origin+'/rogers-city-freighter-watch/',{waitUntil:'domcontentloaded'});const localPhotos={};
 for(const place of ['harbor','quarry']){
  await p.locator('[data-place='+place+']').click();
  await p.waitForFunction(id=>document.querySelector('[data-view-photo='+id+']').dataset.media==='loaded',place);
  const image=p.locator('[data-view-photo='+place+']');
  assert.equal(await image.evaluate(el=>el.naturalWidth),960);
  const file='dual-task-'+place+'-archive-painted-'+width+'.png';
  await image.screenshot({path:path.join(out,file)});
  localPhotos[place]={file,sha256:digest(path.join(out,file)),naturalWidth:960};
 }
 await p.evaluate(()=>scrollTo(0,0));
 const row=await p.locator('.dual-photo').evaluate(f=>({state:f.dataset.media,naturalWidth:f.querySelector('img:not([hidden])').naturalWidth,visible:getComputedStyle(f.querySelector('img:not([hidden])')).display!=='none',height:Math.round(f.getBoundingClientRect().height)}));
 if(row.state==='loaded'){assert.ok(row.naturalWidth>0&&row.visible);const photo=p.locator('.dual-photo img:not([hidden])');await photo.scrollIntoViewIfNeeded();await photo.evaluate(async i=>{await i.decode();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});const photoFile='dual-task-photo-painted-'+width+'.png';await photo.screenshot({path:path.join(out,photoFile)});row.photoPaintEvidence={file:photoFile,sha256:digest(path.join(out,photoFile))};await p.evaluate(()=>scrollTo(0,0));}else assert.ok(!row.visible&&row.height<160);
 await p.locator('#map-status').filter({hasText:'CARTO base map'}).waitFor({timeout:20000}).catch(()=>{});
 row.localPhotos=localPhotos;row.mapStatus=await p.locator('#map-status').innerText();row.loadedTiles=await p.locator('.leaflet-tile-loaded').count();row.mapDelivery=row.mapStatus.includes('CARTO base map')&&row.loadedTiles>0?'VERIFIED':'NOT_VERIFIED';
 const file='dual-task-real-source-'+width+'.png';await p.screenshot({path:path.join(out,file),fullPage:true});media.push({width,file,sha256:digest(path.join(out,file)),...row});
 }finally{await p.close();}
}
fs.writeFileSync(path.join(out,'dual-task-real-source.json'),JSON.stringify({head,photoSources:['https://commons.wikimedia.org/wiki/File:Tugboat_Nancy_Anne.jpg','https://commons.wikimedia.org/wiki/File:Michigan_Limestone_and_Chemical_quarry.jpg'],kind:'real delivery attempt; unavailable is not successful delivery',media},null,2));
fs.writeFileSync(path.join(out,'reviewer-packet.json'),JSON.stringify({head,baseline,conditions:'All variants use matched synthetic AIS states and blocked external resources. Map/media delivery, human outcomes and independent creative scores remain unmeasured. The legacy method proxy and fourth synthesis are same-agent experiments, not independent matched-budget controls. Real-source screenshots are separate, not part of the blind comparison.',task:'Choose a public overlook for the quarry, find directions, return to Harbor View, distinguish a nearby report from confirmed loading. Assess first impression before full view. Record preference and evidence separately for each width/state; do not guess interaction from screenshots.',variants:rows.map(({measure,task,...row})=>row)},null,2));
fs.writeFileSync(path.join(out,'coordinator-only.json'),JSON.stringify({head,baseline,key,rows,warning:'Do not provide answer key or structural results to blinded reviewers.'},null,2));
console.log('Rendered '+rows.length+' matched variant/width/state comparisons. Automated connected-selection checks passed; independent preference NOT MEASURED.');
}finally{try{if(browser)await browser.close();}finally{for(const {s} of Object.values(servers))s.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
