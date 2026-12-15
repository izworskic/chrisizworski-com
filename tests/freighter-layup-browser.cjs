'use strict';
/* Live-browser acceptance on the checked-out STATIC artifact, not a protected cloud preview.
 * Requires Playwright and system Chrome; never leaks secrets or changes production.
 * Run: node tests/freighter-layup-browser.cjs
 */
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..','public');
const {seasonForDate}=require('../lib/freighter-layup-season');
const activeSeason=seasonForDate(new Date()),activeYear=Number(activeSeason.slice(0,4));
const historyData=JSON.parse(fs.readFileSync(path.join(root,'assets','freighter-layup-history.json'),'utf8'));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
  const raw=(req.url||'/').split('?')[0];
  let decoded;
  try{decoded=decodeURIComponent(raw)}catch{res.writeHead(400);res.end();return}
  let file=path.resolve(root,'.'+decoded);
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
  if(decoded.startsWith('/api/')){res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"intentional fallback check"}');return}
  try{if(fs.statSync(file).isDirectory())file=path.join(file,'index.html')}catch{}
  fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404);res.end('Not found');return}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(data);
  });
});
function check(cond,message){assert.ok(cond,message)}
async function run(){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port+'/great-lakes-freighter-winter-layup/';
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
  const results=[];
  try{
    fs.mkdirSync(path.resolve(__dirname,'..','artifacts/layup-qa'),{recursive:true});
    for(const size of [{width:1440,height:950,name:'desktop-1440'},{width:1024,height:800,name:'compact-desktop-1024'},{width:768,height:860,name:'tablet-768'},{width:390,height:844,name:'mobile-390'},{width:360,height:780,name:'small-mobile-360'}]){
      const context=await browser.newContext({viewport:{width:size.width,height:size.height},reducedMotion:'reduce'});
      // Exercise map markers without letting an external tile/photo/CDN outage block tests.
      await context.route('**/*',route=>{
        const host=new URL(route.request().url()).hostname;
        return host==='127.0.0.1'?route.continue():route.abort();
      });
      // An empty opening week remains a required case even after live reports arrive.
      await context.route('**/assets/freighter-layup-live-season.json',route=>route.fulfill({json:{
        schemaVersion:1,season:activeSeason,startedAt:activeYear+'-11-01T04:00:00Z',updatedAt:null,events:[],previousSeasons:[]
      }}));
      const page=await context.newPage(),pageErrors=[];
      page.on('pageerror',err=>pageErrors.push(err.message));
      await page.goto(url,{waitUntil:'domcontentloaded',timeout:15000});
      await page.locator('#winter-live').waitFor({timeout:10000});
      await page.waitForFunction(()=>!document.getElementById('live-update-status')?.textContent?.includes('Loading the new winter'),{timeout:10000});
      check(await page.locator('#season').inputValue()===activeSeason,size.name+': current winter is default even before new reports');
      check(await page.locator('#winter-live').isVisible(),size.name+': living winter desk stays visible while browsing archives');
      await page.waitForFunction(()=>document.getElementById('stat-year')?.textContent==='0 / 0',{timeout:10000});
      check(await page.locator('#stat-ships').textContent()==='0',size.name+': empty current winter shows zero vessel records');
      check(await page.locator('#stat-harbors').textContent()==='0',size.name+': empty current winter shows zero harbors with records');
      check(await page.locator('#stat-year').textContent()==='0 / 0',size.name+': empty current winter shows 0 verified / 0 reported, not Pending');
      check(!(await page.locator('.atlas-stats').innerText()).includes('Pending'),size.name+': no unfinished Pending stat placeholder');
      check((await page.locator('#season-note').textContent()).includes('no dated layup records reported yet'),size.name+': current-season note explains the empty ledger');
      check((await page.locator('#map-intro').textContent()).includes('No dated layup records have been reported'),size.name+': empty map explains missing dated reports and archive action');
      const emptyMapStatus=(await page.locator('#map-status').textContent()).toLowerCase();
      check(emptyMapStatus.includes('no harbor records for this season')||emptyMapStatus.includes('no harbor markers for this winter yet'),size.name+': empty map status does not invite a click on a nonexistent pin');
      await page.screenshot({path:path.resolve(__dirname,'..','artifacts/layup-qa/'+size.name+'-empty.png'),fullPage:true});
      await page.locator('#source-evidence-details > summary').click();
      check(await page.locator('#layup-reporting-network .coverage-source').count()===20,size.name+': twenty linked reporting inputs');
      check(await page.locator('#source-evidence-details').evaluate(el=>el.open),size.name+': source disclosure expanded');
      await page.locator('#source-evidence-details > summary').click();
      check(await page.locator('#winter-feed .live-empty').count()===1,size.name+': new winter does not invent arrivals');
      check(await page.locator('#winter-live').evaluate(e=>e.classList.contains('is-preseason')),size.name+': empty current winter is presented as preseason');
      if(size.width===390){
       check(await page.locator('#winter-live').evaluate(e=>e.getBoundingClientRect().height)<1150,size.name+': compact preseason does not push the useful archive too far down');
      }
      // Foundry 0.3: an empty live season must NOT silently become last winter.
      const firstHarbor=page.locator('#layup-port-guide [data-port-select-harbor="superior"]');
      await firstHarbor.click();
      const evidencePanel=page.locator('#layup-port-guide [data-port-harbor="superior"] [data-harbor-evidence-choices]');
      check(await evidencePanel.isVisible(),size.name+': opening a port reveals dated evidence choices');
      check(await page.locator('#season').inputValue()===activeSeason,size.name+': port choice never silently changes from current winter');
      check((await evidencePanel.textContent()).includes('does not establish an empty harbor'),
        size.name+': empty new-season ledger qualifies unknown berths');
      const olderChoice=evidencePanel.getByRole('button',{name:/Explore Winter 2025/});
      check(await olderChoice.count()===1,size.name+': specifically labeled 2025–26 archival harbor choice');
      await olderChoice.click();
      check(await page.locator('#season').inputValue()==='2025-26',size.name+': only an explicit archival click changes winter');
      check(await page.locator('#harbor-filter').inputValue()==='superior',size.name+': archive choice keeps the selected harbor');
      await page.locator('#season').selectOption(activeSeason);

      await page.locator('#season').selectOption('2025-26');
      try{await page.locator('[data-ship]').first().waitFor({timeout:10000});}
      catch(err){
       console.error('LAYUP BOOT DEBUG',JSON.stringify({
         errors:pageErrors,
         countNote:await page.locator('#count-note').textContent().catch(()=>null),
         mapStatus:await page.locator('#map-status').textContent().catch(()=>null),
         fleetHTML:(await page.locator('#ship-grid').innerHTML().catch(()=>'' )).slice(0,430),
         scripts:await page.evaluate(()=>[...document.scripts].filter(x=>x.src).map(x=>({src:x.src}))).catch(()=>[]),
         season:await page.locator('#season').inputValue().catch(()=>null),
       }));
       throw err;
      }
      check(await page.locator('[data-ship]').count()===27,size.name+': 2025–26 shows twenty-seven ships');
      for(const id of ['harbor-filter','berth-filter']){
       const fit=await page.locator('#'+id).evaluate(el=>{const option=el.selectedOptions[0],canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=getComputedStyle(el).font;return {text:option?.textContent||'',required:ctx.measureText(option?.textContent||'').width+40,actual:el.clientWidth}});
       check(fit.actual>=fit.required,size.name+': untruncated '+id+' label '+JSON.stringify(fit));
      }

      check(await page.locator('#harbor-filter option').count()===19,size.name+': eighteen source-dated historical harbor choices, not current berth claims');
      check(await page.locator('.feature-story').count()===3,size.name+': three editorial stories');
      check(await page.locator('body.layup-home .hero h1').isVisible(),size.name+': hero storytelling');
      check(await page.locator('.hero-media img').evaluate(img=>img.complete && img.naturalWidth>0),size.name+': self-hosted winter freighter hero image');
      check(await page.locator('.feature-story img').count()===3,size.name+': three licensed fleet photographs');
      for(const img of await page.locator('.feature-story img').all()){await img.evaluate(el=>el.decode().catch(()=>{}));const state=await img.evaluate(el=>({src:el.getAttribute('src'),complete:el.complete,hidden:el.hidden,width:el.naturalWidth}));check(state.complete&&state.width>0,size.name+': local story image available: '+JSON.stringify(state));}

      check(await page.locator('.atlas-workspace #layup-map').count()===1,size.name+': integrated map and harbor notebook');
      await page.locator('.layup-pin').first().waitFor({timeout:10000});
      // Controlled AIS fixture: only eight nearby signals appear until explicitly expanded.
      const simulatedAIS={ok:true,notLayupConfirmations:true,checkedAt:'2026-10-26T10:00:00Z',activity:Array.from({length:13},(_,i)=>({
        name:'QA Vessel '+(i+1),harborId:'superior',seen:'2026-10-26T09:58:00Z',behavior:'moving'
      }))};
      await context.route('**/api/freighter-layup-live',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(simulatedAIS)}));
      await page.locator('#ais-refresh').click();
      await page.waitForFunction(()=>document.querySelector('#ais-watch-list')?.querySelectorAll('li').length===8,{timeout:7000});
      check(await page.locator('#ais-watch-list li').count()===8,size.name+': AIS limited to eight visible observations');
      check(await page.locator('#ais-show-more').isVisible(),size.name+': user can expand nearby AIS observations');
      await page.locator('#ais-show-more').click();
      check(await page.locator('#ais-watch-list li').count()===13,size.name+': show more reveals all mock signals');
      await page.locator('#ais-show-more').click();
      check(await page.locator('#ais-watch-list li').count()===8,size.name+': show fewer restores eight');
      await context.unroute('**/api/freighter-layup-live');
      check(await page.locator('#stat-ships').textContent()==='27',size.name+': 2025–26 atlas reports 27 vessel records');
      check(await page.locator('#stat-harbors').textContent()==='18',size.name+': 2025–26 atlas reports 18 harbors with records');
      check(await page.locator('#stat-year').textContent()==='10 / 17',size.name+': 2025–26 atlas reports 10 verified / 17 reported');
      check(await page.locator('.history-insight').count()===0,size.name+': Winter Manifest has no duplicate summary cards');
      check(await page.locator('.history-season-button span').count()===0,size.name+': Winter Manifest season tabs do not repeat record totals');
      check(!/\\b\\d+\\s+of\\s+\\d+\\b/.test(await page.locator('#history-selection').textContent()),size.name+': manifest filter status does not repeat the total count');
      const statLayout=await page.locator('.atlas-stats .stats').evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:el.clientWidth,scrollWidth:el.scrollWidth,cards:[...el.children].map(x=>{const b=x.getBoundingClientRect();return {left:b.left,right:b.right,scrollWidth:x.scrollWidth,clientWidth:x.clientWidth}})}});
      check(statLayout.scrollWidth<=statLayout.width+3,size.name+': stat cards do not create horizontal overflow '+JSON.stringify(statLayout));
      check(statLayout.cards.every(c=>c.left>=statLayout.left-1&&c.right<=statLayout.right+1&&c.scrollWidth<=c.clientWidth+2),size.name+': each stat card and label remains within its card '+JSON.stringify(statLayout));
      const pillLayout=await page.locator('.port-filter-bar').evaluate(el=>{const r=el.getBoundingClientRect(),buttons=[...el.querySelectorAll('.port-filter-btn')].map(x=>{const b=x.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,scrollWidth:x.scrollWidth,clientWidth:x.clientWidth}});return {left:r.left,right:r.right,width:el.clientWidth,scrollWidth:el.scrollWidth,rows:new Set(buttons.map(b=>Math.round(b.top))).size,buttons}});
      check(pillLayout.buttons.length===5,size.name+': all five port filter pills are present');
      check(pillLayout.scrollWidth<=pillLayout.width+3&&pillLayout.buttons.every(b=>b.left>=pillLayout.left-1&&b.right<=pillLayout.right+1&&b.scrollWidth<=b.clientWidth+2),size.name+': port filter pills wrap without clipping or overflow '+JSON.stringify(pillLayout));
      if(size.width<=390)check(pillLayout.rows>1,size.name+': narrow-screen filter pills wrap onto multiple rows');
      check(await page.locator('.layup-pin').count()===18,size.name+': eighteen source-dated historical harbor map markers');
      check(await page.locator('.atlas-harbor-column').isHidden(),size.name+': no empty harbor notebook panel');
      await page.locator('#layup-map').scrollIntoViewIfNeeded();
      const pinBounds=await page.locator('.layup-pin').first().evaluate(el=>{const p=el.getBoundingClientRect(),m=document.querySelector('#layup-map').getBoundingClientRect(),x=p.left+p.width/2,y=p.top+p.height/2,hit=document.elementFromPoint(x,y);return {centerInside:x>=m.left&&x<=m.right&&y>=m.top&&y<=m.bottom,hit:hit===el||el.contains(hit),center:{x,y},map:{left:m.left,right:m.right,top:m.top,bottom:m.bottom}}});
      check(pinBounds.centerInside&&pinBounds.hit,size.name+': map pin center is visible and hit-testable '+JSON.stringify(pinBounds));
      await page.locator('.layup-pin').first().click();
      check(await page.locator('.atlas-harbor-column').isVisible(),size.name+': selected harbor details integrated into map');
      check(await page.locator('.atlas-harbor-column .harbor-vessels li').count()>0,size.name+': harbor selection reveals vessel links');
      check(await page.locator('.harbor-chip button').count()===0,size.name+': no duplicate harbor button list');
      await page.locator('.harbor-panel-heading button').click();
      check(await page.locator('.atlas-harbor-column').isHidden(),size.name+': closing harbor restores full map');
      const headings=await page.locator('main h2').allTextContents();
      for(const title of ['Winter Harbor Map','Current Winter Arrivals','Harbor Roster','Ship Stories','Why Freighters Lay Up'])check(headings.some(x=>x.includes(title)),size.name+': functional section heading '+title);
      check(await page.locator('main > .wrapper > section').evaluateAll(nodes=>nodes.map(n=>n.id||n.className).join('|')).then(v=>v.startsWith('explorer|fleet|ship-biographies|stories|sources-evidence')),size.name+': page section order');
      check(await page.locator('#source-evidence-details').evaluate(e=>!e.open),size.name+': source and evidence methods collapsed by default');
      // Python-compiled harbor manifest: every archive ship remains in the HTML,
      // while the client offers a reversible season + harbor view.
      const hist = page.locator('#winter-fleet-history');
      await page.waitForFunction(()=>document.getElementById('winter-fleet-history')?.dataset.historyEnhanced==='true');
      check(await hist.locator('[data-history-vessel]').count()===historyData.recordCount,size.name+': every archived source record is crawlable');
      check(await hist.locator('[data-history-season="'+historyData.seasons[0].id+'"] [data-history-vessel]:visible').count()===historyData.seasons[0].recordCount,
        size.name+': latest historical winter is initially selected even when its records are empty');
      check(await hist.locator('[data-history-season="2024-25"]').isHidden(),size.name+': past year hidden only after JS enhancement');
      await hist.locator('[data-history-pick="2024-25"]').click();
      check(await hist.locator('[data-history-season="2024-25"] [data-history-vessel]:visible').count()===14,
        size.name+': fourteen source-backed entries when selecting 2024–25');
      check(await hist.locator('[data-history-pick="2024-25"]').getAttribute('aria-pressed')==='true',
        size.name+': year selection is keyboard/assistive accessible');
      await hist.locator('#history-harbor').selectOption('owen-sound');
      check(await hist.locator('[data-history-season="2024-25"] [data-history-vessel]:visible').count()===2,
        size.name+': Owen Sound shows both curated historic records');
      await hist.locator('[data-history-pick="2025-26"]').click();
      check(await hist.locator('#history-harbor').inputValue()==='all',size.name+': switching season clears incompatible harbor filter');
      await hist.locator('#history-harbor').selectOption('superior');
      check(await hist.locator('[data-history-season="2025-26"] [data-history-vessel]:visible').count()===6,
        size.name+': Superior narrows the selected winter to six documented ships');
      await hist.locator('#history-harbor').selectOption('all');
      check(await hist.locator('[data-history-season="2025-26"] [data-history-vessel]:visible').count()===27,
        size.name+': clearing harbor restores all twenty-seven records (A-to-B-to-A)');
      await hist.locator('#history-confidence').selectOption('reported');
      check(await hist.locator('[data-history-season="2025-26"] [data-history-vessel]:visible').count()===17,
        size.name+': reported-only evidence filter shows 17 explicitly lower-confidence records');
      await hist.locator('#history-confidence').selectOption('verified');
      check(await hist.locator('[data-history-season="2025-26"] [data-history-vessel]:visible').count()===10,
        size.name+': verified-only filter shows 10 independent source records');
      await hist.locator('#history-confidence').selectOption('all');
      check(await hist.locator('[data-history-season="2025-26"] [data-history-vessel]:visible').count()===27,
        size.name+': confidence A-to-B-to-A resets the full historical set');
      check((await hist.locator('#history-selection').textContent()).includes('Not a total fleet count'),
        size.name+': history never presents sampled records as a complete fleet census');
      check(await hist.locator('a[href^="https://"]').count()>=14,
        size.name+': primary evidence remains linked on historical records');

      const adFlow=await page.evaluate(()=>{
        const hero=document.querySelector('main > .hero'),wrapper=document.querySelector('main > .wrapper');
        const slot=document.createElement('div');slot.className='google-auto-placed';slot.style.height='280px';
        hero.after(slot);
        const result={slotAfterMainTool:slot.getBoundingClientRect().top>=wrapper.getBoundingClientRect().bottom-1,
          remainsInDOM:slot.isConnected,mapFollowsHero:hero.getBoundingClientRect().bottom<=wrapper.getBoundingClientRect().top+1};
        slot.remove();return result;
      });
      check(adFlow.slotAfterMainTool&&adFlow.remainsInDOM&&adFlow.mapFollowsHero,size.name+': injected auto ad retained but follows map-first tool');
      const fixedAdOverlays=await page.evaluate(()=>[...document.querySelectorAll('iframe,.google-auto-placed,.adsbygoogle')].filter(el=>['fixed','sticky'].includes(getComputedStyle(el).position)).length);
      check(fixedAdOverlays===0,size.name+': no fixed/sticky ad overlay covers page content');
      const filterWidths=await page.evaluate(()=>{
        const row=document.querySelector('.filter-row');
        return {width:row.getBoundingClientRect().width,scrollWidth:row.scrollWidth,
          controls:[...row.querySelectorAll('select')].map(e=>e.getBoundingClientRect().width)};
      });
      check(filterWidths.scrollWidth<=filterWidths.width+3,size.name+': filters do not overflow');
      check(filterWidths.controls.every(w=>w>=220||size.width<621),size.name+': harbor and berth select widths avoid truncation');
      const boundsText=await page.evaluate(()=>document.querySelector('#layup-map')?.dataset.initialBounds||'');
      const bounds=boundsText.split('|').map(v=>v.split(',').map(Number));
      check(bounds.length===2&&bounds.every(b=>b.length===2&&b.every(Number.isFinite)),size.name+': map exposes real initial bounds');
      check(bounds[0][0]>40&&bounds[1][0]<49.5&&bounds[0][1]<-91.5&&bounds[1][1]>-74,
        size.name+': Great Lakes rather than eastern-seaboard extent '+boundsText);
      const mapCenter=await page.evaluate(()=>document.querySelector('#layup-map')?.dataset.initialBounds);
      check(!!mapCenter,size.name+': initial map bounds verified');

      check(await page.locator('#stat-ships').textContent()==='27',size.name+': season stats');
      // Real browser runs local Leaflet and a deterministic missing-CARTO fallback.
      check(await page.evaluate(()=>Boolean(window.L&&document.querySelector('#layup-map .leaflet-pane'))),size.name+': Leaflet initialized');
      check(await page.locator('#layup-map .map-loading').count()===0,size.name+': map loading hint removed');
      check(await page.locator('.ship-monogram').count()===27,size.name+': all twenty-seven ships use consistent monogram tiles');
      check((await page.locator('#count-note').textContent()).indexOf('27 sourced')===-1,size.name+': counts are not duplicated in roster');
      for(const ship of ['manitoulin','stewart-j-cort','algoma-compass','american-spirit']){
        const berth=await page.locator('[data-card="'+ship+'"] .berth').textContent();
        check(!/not verified|not documented|layup verified|winter 2025/i.test(berth),size.name+': concise berth label for '+ship);
      }
      check(await page.locator('#harbor-panel').count()===1,size.name+': harbor notebook exists only inside map workspace');
      check(await page.locator('.ship-art img').count()===0,size.name+': mixed roster photography removed');
      check(await page.locator('#ship-biographies .bio-related').count()===3,size.name+': nonfeatured biographies deduplicated');


      await page.locator('#harbor-filter').selectOption('sturgeon-bay');
      check(await page.locator('.atlas-harbor-column').isVisible(),size.name+': harbor filter highlights map notebook');
      check(await page.locator('[data-ship]').count()===3,size.name+': Sturgeon Bay harbor filter');
      await page.locator('#focus-harbor').click();
      await page.locator('#ship-search').fill('James R Barker');
      check(await page.locator('[data-ship]').count()===1,size.name+': normalized ship alias');
      await page.locator('[data-ship="james-r-barker"]').click();
      check(await page.locator('#ship-detail').isVisible(),size.name+': ship detail opens');
      check((await page.locator('#detail-body').textContent()).includes('Fincantieri'),size.name+': right historical berth');
      check(await page.locator('#detail-body a[href*="/vessels/james-r-barker/"]').count()===1,size.name+': biography link in detail');
      await page.locator('#clear-filters').click();
      check(await page.locator('[data-ship]').count()===27,size.name+': clear restores fleet');
      await page.locator('#harbor-filter').selectOption('milwaukee');
      check(await page.locator('[data-ship]').count()===1,size.name+': Milwaukee filter');

      await page.locator('#season').selectOption('2024-25');
      check(await page.locator('[data-ship]').count()===14,size.name+': previous winter contains fourteen sourced records');
      check(await page.locator('.layup-pin').count()===11,size.name+': eleven documented archive harbors');
      await page.locator('[data-ship="algoma-compass"]').click();
      check(await page.locator('[data-winter="2025-26"]').count()===1,size.name+': historical cross-winter link');
      await page.locator('[data-winter="2025-26"]').click();
      check(await page.locator('#season').inputValue()==='2025-26',size.name+': cross-winter season navigation');
      check((await page.locator('#detail-title').textContent())==='Algoma Compass',size.name+': vessel identity preserved across winters');

      await page.locator('#season').selectOption(activeSeason);
      check(await page.locator('#winter-live').isVisible(),size.name+': live desk visible in current season');
      check(await page.locator('[data-ship]').count()===0,size.name+': no invented future ship records');
      check(await page.locator('.layup-pin').count()===0,size.name+': no old harbor markers in future season');
      await page.locator('#season').selectOption('2025-26');
      check(await page.locator('[data-ship]').count()===27,size.name+': archive restored');

      // Simulated authorized dated report exercises live-season integration, not AIS inference.
      const sampleLive={schemaVersion:1,season:activeSeason,startedAt:activeYear+'-11-01T04:00:00.000Z',updatedAt:(activeYear+1)+'-01-16T12:00:00Z',previousSeasons:[],events:[{
       id:'winter-demo-arrival',vessel:{key:'lee-a-tregurtha',name:'Lee A. Tregurtha'},harborId:'superior',
       kind:'arrival',date:(activeYear+1)+'-01-16',confidence:'reported',
       summary:'Lee A. Tregurtha arrived for winter layup according to a dated harbor report.',
       source:{url:'https://www.duluthharborcam.com/2027/01/lee-arrival.html',title:'Arrival for winter layup',publisher:'Duluth Harbor Cam',class:'journalistic_report'}
      }]};
      await context.route('**/assets/freighter-layup-live-season.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(sampleLive)}));
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('#winter-feed .winter-update').first().waitFor({timeout:10000});
      check(await page.locator('#season').inputValue()===activeSeason,size.name+': sourced winter chosen');
      check(await page.locator('#live-arrivals').textContent()==='1',size.name+': dated report adds arrival');
      check(await page.locator('.layup-pin').count()===1,size.name+': sourced record adds harbor map pin');
      check(await page.locator('[data-ship="lee-a-tregurtha"]').count()===1,size.name+': new winter roster grows');
      check((await page.locator('#winter-feed').textContent()).includes('Duluth Harbor Cam'),size.name+': exact source attribution');
      check((await page.locator('#winter-feed').textContent()).includes('Reported source'),size.name+': non-official remains reported');
      await page.locator('#season').selectOption('2025-26');
      check(await page.locator('[data-ship]').count()===27,size.name+': live ledger cannot overwrite last winter');

      // A departure ends the current berth but must NOT erase the dated story.
      sampleLive.events.push({
       id:'winter-demo-departure',vessel:{key:'lee-a-tregurtha',name:'Lee A. Tregurtha'},harborId:'superior',
       kind:'departure',date:(activeYear+1)+'-03-01',confidence:'reported',
       summary:'Lee A. Tregurtha departed winter layup at Superior.',
       source:{url:'https://www.duluthharborcam.com/2027/03/lee-departure.html',title:'Departure',publisher:'Duluth Harbor Cam',class:'journalistic_report'}
      });
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('#winter-feed .winter-update').first().waitFor({timeout:10000});
      check(await page.locator('#winter-live').isVisible(),size.name+': current-season story desk remains visible in archive view');
      check(await page.locator('#season').inputValue()===activeSeason,size.name+': season remains current after a departure');
      check(await page.locator('#live-departures').textContent()==='1',size.name+': departure is retained as a real winter event');
      await page.locator('#season').selectOption(activeSeason);
      check(await page.locator('.layup-pin').count()===0,size.name+': departed vessel removed from occupied winter harbor map');
      check(await page.locator('[data-ship]').count()===0,size.name+': departed vessel removed from current berth cards');
      check((await page.locator('#winter-feed').textContent()).includes('departed winter layup'),size.name+': departure preserved in source timeline');
      check((await page.locator('#season-note').textContent()).includes('no active winter berths remain'),size.name+': all-departed season is not mislabeled as no reports');
      check((await page.locator('#map-intro').textContent()).includes('No active winter berths remain'),size.name+': map distinguishes departed vessels from an unreported season');
      check(!(await page.locator('#map-intro').textContent()).includes('No dated layup records have been reported'),size.name+': existing dated arrivals are not erased by departure');
      check((await page.locator('#map-status').textContent()).toLowerCase().includes('no active winter berths remain'),size.name+': map footer reflects dated departures rather than an empty ledger');

      // A confirmed arrival in one harbor does not confirm an unverified move
      // to one of the other eight candidate harbor areas.
      sampleLive.events.splice(0,sampleLive.events.length,{
       id:'first-verified-arrival',vessel:{key:'lee-a-tregurtha',name:'Lee A. Tregurtha'},harborId:'superior',
       kind:'arrival',date:(activeYear+1)+'-01-16',confidence:'confirmed',summary:'Confirmed arrival at Superior.',
       source:{url:'https://duluthport.com/news/arrival/',title:'Verified winter arrival',publisher:'Duluth Seaway Port Authority',class:'port_authority'}
      },{
       id:'unverified-harbor-move',vessel:{key:'lee-a-tregurtha',name:'Lee A. Tregurtha'},harborId:'sarnia',
       kind:'berth_change',date:(activeYear+1)+'-01-20',confidence:'reported',summary:'Reported move to Sarnia, pending independent confirmation.',
       source:{url:'https://www.duluthharborcam.com/2027/01/ship-moved.html',title:'Possible move to Sarnia',publisher:'Duluth Harbor Cam',class:'journalistic_report'}
      });
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('[data-ship="lee-a-tregurtha"]').waitFor({timeout:10000});
      check(await page.locator('#season').inputValue()===activeSeason,size.name+': active winter regains default');
      check(await page.locator('#harbor-filter option').count()===2,size.name+': newly sourced candidate harbor now filterable');
      check(await page.locator('#harbor-filter option[value="sarnia"]').count()===1,size.name+': Sarnia can be shown with actual dated evidence');
      check((await page.locator('#stat-year').textContent())==='0 / 1',size.name+': old confirmed harbor cannot validate new reported berth');
      sampleLive.events[1].harborId='superior';
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('[data-ship="lee-a-tregurtha"]').waitFor({timeout:10000});
      check((await page.locator('#stat-year').textContent())==='0 / 1',size.name+': unverified same-harbor move stays reported');
      sampleLive.events[1].harborId='sarnia';

      check(await page.locator('.layup-pin').count()===1,size.name+': one source-dated new harbor marker');
            await context.unroute('**/assets/freighter-layup-live-season.json');


      const bioUrl=url+'vessels/algoma-compass/';
      await page.goto(bioUrl,{waitUntil:'domcontentloaded'});
      check((await page.locator('h1').textContent()).includes('Algoma Compass'),size.name+': permanent biography loads');
      check(await page.locator('body.layup-biography .bio-hero h1').isVisible(),size.name+': designed ship hero');
      check(await page.locator('body.layup-biography .bio-trust-bar').isVisible(),size.name+': source-date honesty');
      check(await page.locator('.bio-chapter').count()>=2,size.name+': editorial history chapters');
      const overflowBio=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      check(overflowBio<=3,size.name+': ship biography overflow '+overflowBio);
      check((await page.locator('#winter-record').textContent()).includes('Winter 2024–25'),size.name+': earlier season biography table');
      check((await page.locator('#winter-record').textContent()).includes('Winter 2025–26'),size.name+': current archive biography table');
      check(await page.locator('meta[name="description"]').count()===1,size.name+': page-specific metadata');
      fs.mkdirSync(path.resolve(__dirname,'..','artifacts/layup-qa'),{recursive:true});
      await page.screenshot({path:path.resolve(__dirname,'..','artifacts/layup-qa/'+size.name+'-biography.png'),fullPage:true});
      await page.goto(url+'vessels/oakglen/',{waitUntil:'domcontentloaded'});
      check(await page.locator('.bio-hero-media img').evaluate(i=>i.complete&&i.naturalWidth>0),size.name+': Oakglen historical photo');
      await page.goto(url+'vessels/james-r-barker/',{waitUntil:'domcontentloaded'});
      check(await page.locator('.bio-hero-media img').evaluate(i=>i.complete&&i.naturalWidth>0),size.name+': Barker historical photo');
      await page.screenshot({path:path.resolve(__dirname,'..','artifacts/layup-qa/'+size.name+'-barker.png'),fullPage:true});


      await page.goto(url,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>!document.getElementById('live-update-status')?.textContent?.includes('Loading the new winter'),{timeout:10000});
      await page.locator('#season').selectOption('2025-26');
      await page.locator('[data-ship]').first().waitFor({timeout:10000});
      check(await page.locator('label[for="ship-search"]').count()===1,size.name+': search label');
      check(await page.locator('a.skip').count()===1,size.name+': keyboard skip link');
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      if(overflow>3){
        const offenders=await page.evaluate(()=>[...document.body.querySelectorAll('*')]
          .filter(el=>{const b=el.getBoundingClientRect();return b.width>0&&(b.right>innerWidth+2||b.left< -2)})
          .slice(0,18).map(el=>{const b=el.getBoundingClientRect();return {tag:el.tagName,id:el.id,cls:String(el.className||'').slice(0,85),left:Math.round(b.left),right:Math.round(b.right),width:Math.round(b.width)}}));
        console.error('LAYUP OVERFLOW DEBUG',JSON.stringify({width:size.width,overflow,offenders}));
      }
      check(overflow<=3,size.name+': horizontal overflow '+overflow+'px');
      // Navigation and harbor details now flow with the document; no fixed ad reserve.
      const flow=await page.evaluate(()=>{
        const header=document.querySelector('.topbar'),nav=header.querySelector('nav');
        const links=[...nav.querySelectorAll('a')];
        window.scrollTo(0,0);
        const rects=links.map(a=>a.getBoundingClientRect()),navWidth=nav.getBoundingClientRect().width;
        const bodyPadding=parseFloat(getComputedStyle(document.body).paddingBottom);
        const headerPosition=getComputedStyle(header).position;
        const panelPosition=getComputedStyle(document.querySelector('.atlas-harbor-column')).position;
        window.scrollTo(0,Math.min(500,document.documentElement.scrollHeight-innerHeight));
        return {links:links.length,allVisible:rects.every(r=>r.left>=-1&&r.right<=innerWidth+1),
          navWidth,viewport:innerWidth,bodyPadding,headerPosition,panelPosition,
          headerAfterScroll:header.getBoundingClientRect().top};
      });
      check(flow.links===7&&flow.allVisible,size.name+': all seven maritime links visible without horizontal scrolling '+JSON.stringify(flow));
      check(flow.navWidth>=flow.viewport*.75,size.name+': navigation spans page width');
      check(flow.headerPosition==='static'&&flow.headerAfterScroll< -20,size.name+': header scrolls with content');
      check(flow.panelPosition==='static',size.name+': harbor notebook does not stick');
      check(flow.bodyPadding<20,size.name+': no artificial fixed ad reserve');
      check(await page.locator('script[src*="pagead/js/adsbygoogle.js"]').count()===0,size.name+': layup page excludes AdSense');

      const hero=await page.locator('.hero').boundingBox();
      const map=await page.locator('#explorer').boundingBox();
      check(hero&&map&&map.y>=hero.y+hero.height-3,size.name+': first tool is map directly after hero');

      check(pageErrors.length===0,size.name+': unhandled browser exceptions: '+pageErrors.join('; '));
      fs.mkdirSync(path.resolve(__dirname,'..','artifacts/layup-qa'),{recursive:true});
      await page.screenshot({path:path.resolve(__dirname,'..','artifacts/layup-qa/'+size.name+'-archive.png'),fullPage:true});
      results.push(size.name+': PASS — historical statuses, map, filters, seasons, biographies, layout, JS exceptions');
      await context.close();
    }
    // Replay a reviewed winter snapshot so newer reports and annual rollover
    // cannot turn a known test voyage into a claim about today's positions.
    {
      const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
      await page.addInitScript(()=>{window.measured=[];window.gtag=(type,name,data)=>window.measured.push({name,data})});
      const {freshSeason,addEvidence}=require('../lib/freighter-layup-season');
      const {season,...cort}=require('../data/freighter-layup-editorial.json').events.find(e=>e.season==='2026-27'&&e.vessel.key==='stewart-j-cort');
      const ledger=addEvidence(freshSeason(season),cort,'2026-12-15T15:00:00Z').ledger;
      const registry=require('../public/assets/freighter-layup-registry.json');
      const snapshot={...registry,seasons:[{id:season,label:'Winter 2026–2027',records:[],state:'upcoming_unconfirmed'},
        ...registry.seasons.filter(s=>s.id<season)]};
      await context.route('**/*',route=>{
        const u=new URL(route.request().url());
        if(u.hostname!=='127.0.0.1')return route.abort();
        if(u.pathname.endsWith('freighter-layup-registry.json'))return route.fulfill({json:snapshot});
        if(u.pathname.endsWith('freighter-layup-live-season.json'))return route.fulfill({json:ledger});
        if(u.pathname==='/api/freighter-ais')return route.fulfill({json:{ok:true,attribution:[],vessels:[
          {name:'STEWART J CORT',mmsi:'999000001',source:'fixture',lat:44.83,lon:-87.37,seen:'2026-12-15T14:58:00Z',course:null,speedKnots:0,lengthMeters:300}
        ]}});
        return route.continue();
      });
      await page.goto(url,{waitUntil:'domcontentloaded'});
      const result=page.locator('#wake-result'),search=page.locator('#wake-search');
      await search.waitFor({timeout:8000});
      check((await search.boundingBox()).y<500,'ship lookup appears on the first phone screen');
      assert.equal(await page.locator('#stat-year').textContent(),'0 / 1');
      assert.equal(await page.locator('#live-arrivals').textContent(),'1');
      await page.locator('.wake-latest').click();
      assert.match(await result.innerText(),/Oct 31, 2026[\s\S]*Nov 1, 2026[\s\S]*Fincantieri Shipyard/);
      assert.equal(await result.locator('ol a').count(),2);
      assert.equal(await result.getAttribute('data-outcome'),'reported');
      await result.getByRole('button',{name:'Save ship'}).click();
      await page.locator('#wake-picks button').filter({hasText:'Anderson'}).click();
      assert.equal(await result.getAttribute('data-outcome'),'transfer');
      assert.equal(await result.locator('.wake-actions button').count(),0);
      await search.fill('Tregurtha');await search.press('Enter');
      assert.equal(await result.locator('button').count(),2);
      await result.getByRole('button',{name:'Lee A. Tregurtha'}).click();
      assert.equal(await result.getAttribute('data-outcome'),'unknown');
      assert.doesNotMatch(await result.innerText(),/Fraser/);
      await result.getByRole('button',{name:/Archive/}).click();
      assert.match(await result.innerText(),/Winter arrival[\s\S]*Fraser[\s\S]*Departure/);
      assert.equal(await page.locator('#season').inputValue(),season);
      await result.getByRole('button',{name:/Harbor map/}).click();
      assert.equal(await page.locator('#harbor-filter').inputValue(),'superior');
      assert.equal(await page.locator('#season').inputValue(),'2025-26');
      await search.fill('No match <img>');await search.press('Enter');
      assert.equal(await result.getAttribute('data-outcome'),'unmatched');
      assert.equal(await result.locator('img').count(),0);
      const outcomes=await page.evaluate(()=>measured.filter(x=>x.name.startsWith('layup_')));
      const count=event=>outcomes.filter(x=>x.name===event).length;
      assert.equal(count('layup_ship_lookup'),4);
      assert.equal(count('layup_ship_resolved'),1);
      assert.equal(count('layup_ship_linked'),1);
      assert.equal(count('layup_archive_resolved'),1);
      assert.equal(count('layup_archive_location_confirmed'),1);
      assert.equal(count('layup_ship_location_confirmed'),0);
      assert.doesNotMatch(JSON.stringify(outcomes),/Tregurtha|Anderson|Cort|<img>/);
      await page.locator('#wake-saved button').first().click();
      await result.getByRole('link',{name:/Check recent AIS/}).click();
      await page.locator('#freighterVessels button').first().waitFor();
      assert.equal(await page.locator('#freighterNameSearch').inputValue(),'Stewart J. Cort');
      await page.locator('#freighterVessels button').first().click();
      await page.locator('#ship-winter-link').click();
      await result.locator('h2').waitFor();
      assert.equal(await result.locator('h2').innerText(),'Stewart J. Cort');
      assert.equal(await result.getAttribute('data-outcome'),'reported');
      assert.equal(await page.locator('#wake-saved button').count(),1);
      assert.deepEqual(errors,[]);
      results.push('Ship lookup: PASS — evidence, archive separation, measurement, saving and tracker round trip');
      await context.close();
    }
    // A useful historical answer and supporting article links must survive without JS.
    const noJS = await browser.newContext({viewport:{width:390,height:844},javaScriptEnabled:false,reducedMotion:'reduce'});
    await noJS.route('**/*',route=>{
      const host=new URL(route.request().url()).hostname;
      return host==='127.0.0.1'?route.continue():route.abort();
    });
    const staticPage = await noJS.newPage();
    await staticPage.goto(url,{waitUntil:'domcontentloaded',timeout:15000});
    check(await staticPage.locator('#winter-fleet-history [data-history-vessel]').count()===historyData.recordCount,
      'no-JS: all historical ship records remain in the document');
    check(await staticPage.locator('#winter-fleet-history .history-season-panel').count()===historyData.seasons.length,
      'no-JS: every archived winter remains directly available');
    check(await staticPage.locator('#winter-fleet-history .history-controls').isHidden(),
      'no-JS: inert history controls are not shown');
    check(await staticPage.locator('#winter-fleet-history a[href^="https://"]').count()>=historyData.recordCount,
      'no-JS: original evidence links survive');
    await noJS.close();
    // Simulate a visit two November rollovers in the future, before a
    // scheduled ledger refresh. The browser must show that year's EMPTY
    // provisional desk, not the old 2026-27 season or its ship locations.
    const nextYear=activeYear+2;
    const futureId=nextYear+'-'+String((nextYear+1)%100).padStart(2,'0');
    const frozen=Date.UTC(nextYear,10,2,12);
    const future=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    await future.addInitScript(ms=>{
      const OriginalDate=Date;
      window.Date=class extends OriginalDate {
        constructor(...args){super(...(args.length?args:[ms]));}
        static now(){return ms;}
      };
    },frozen);
    await future.route('**/*',route=>{
      const host=new URL(route.request().url()).hostname;
      return host==='127.0.0.1'?route.continue():route.abort();
    });
    const futurePage=await future.newPage();
    await futurePage.goto(url,{waitUntil:'domcontentloaded',timeout:15000});
    await futurePage.waitForFunction(expected=>document.querySelector('#season')?.value===expected,
      futureId,{timeout:10000});
    check(await futurePage.locator('#season').inputValue()===futureId,
      'future date: generated year appears as living season without a rebuild');
    check(await futurePage.locator('[data-ship]').count()===0,
      'future date: stale year never invents current ship locations');
    check((await futurePage.locator('#live-update-status').textContent()).includes('pending'),
      'future date: unavailable source ledger is explicitly pending, not zero ships');
    await futurePage.locator('#wake-search').fill('Lee A Tregurtha');
    await futurePage.locator('#wake-search').press('Enter');
    assert.equal(await futurePage.locator('#wake-result').getAttribute('data-outcome'),'unavailable');
    assert.equal(await futurePage.locator('#stat-ships').textContent(),'—');
    await future.close();
    for(const r of results)console.log(r);
  }finally{await browser.close();await new Promise(r=>server.close(r))}
}
run().catch(err=>{console.error('LAYUP BROWSER SMOKE FAILED:',err.stack||err.message);process.exitCode=1;server.close()});
