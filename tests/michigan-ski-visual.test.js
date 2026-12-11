'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('premium Michigan hub uses one map carousel and simple primary selectors',()=>{
 const h=read('scripts/generate-michigan-ski-pages.mjs');
 const i=h.slice(h.indexOf('function index(){'));
 assert.ok(i.includes('id="ski-point-map"'));
 assert.ok(i.includes('id="ski-resort-carousel"'));
 assert.ok(i.includes('id="ski-carousel-prev"'));
 assert.ok(i.includes('id="ski-carousel-next"'));
 assert.ok(!i.includes('id="ski-snow-bars"'),'no duplicate snow-leaders chart');
 assert.equal((i.match(/Three checks before you buy or drive/g)||[]).length,1,'one readiness checklist, not repeated');
 assert.match(i,/<details class="panel s7-ski-readiness"[^>]*><summary id="s7-ski-title">Three checks before you buy or drive/);
 assert.ok(i.indexOf('id="ski-decision-results"')<i.indexOf('id="s7-ski-title"'),'checklist remains secondary to the planner');
 assert.ok(i.includes('ski-advanced-comparison')&&i.includes('ski-directory'),'optional detail and no-JS directory preserved');
 assert.ok(i.includes('id="ski-decision-results"'));
 assert.ok(i.includes('id="ski-goal"'));
 assert.ok(i.includes('id="ski-day"'));
 assert.ok(i.includes('id="origin"'));
 assert.equal((i.match(/id="origin"/g)||[]).length,1);
 assert.ok(i.indexOf('ski-point-map')<i.indexOf('02 / Lake-effect watch'));
 assert.ok(i.includes('trip-options'));
});
test('no hero photo; factual archival image strip appears after decision and matches actual ski resorts',()=>{
 const g=read('scripts/generate-michigan-ski-pages.mjs');
 const i=g.slice(g.indexOf('function index(){'));
 assert.ok(!g.includes('heroPhoto('));
 assert.ok(!g.includes('hero-photo'));
 assert.equal((g.match(/credit:'/g)||[]).length,4);
 assert.ok(g.includes('PHOTO_LIBRARY'));
 assert.ok(g.includes("photoFigure(r.slug)"));
 assert.ok(g.includes("photoFigure(k,'strip')"));
 assert.ok(i.indexOf('ski-photo-strip')>i.indexOf('ski-decision-results'));
 assert.ok(i.indexOf('ski-photo-strip')<i.indexOf('<div id="resort-list"')); // Compare with actual ranking container, not the new cross-link anchor
 assert.ok(i.indexOf('ski-photo-strip')>i.indexOf('ski-decision-results'));
 for(const name of ['Boyne_Mountain.JPG','Crystal_Mountain_-_Cheers_Chair.jpg','Caberfae_Peaks.jpg','Looking_over_Lac_La_Belle.jpg'])assert.ok(g.includes(name));
 for(const term of ['CC BY-SA 3.0','CC BY-SA 4.0','creativecommons.org','Historical, not live'])assert.ok(g.includes(term),term);
 assert.ok(!g.includes('PHOTO_BOYNE'));
 assert.ok(!g.includes('640px-Caberfae_Peaks.jpg'));
 assert.ok(g.includes('1280px-Caberfae_Peaks.jpg'));
 assert.ok(g.includes('loading="lazy"'));
});

test('map and carousel respond to day selection and preserve keyboard operation',()=>{
 const map=read('public/assets/michigan-ski-map.js');
 const d=read('public/assets/michigan-ski-decision.js');
 const board=read('public/assets/michigan-ski.js');
 for(const k of ['renderCarousel()','drawMap(','ski-card-select','ski-carousel-card',"addEventListener('keydown'","michigan-ski:filters",'requestAnimationFrame'])assert.ok(map.includes(k),k);
 assert.ok(map.includes('OPEN_PER_OPERATOR')&&map.includes('CLOSED_PER_OPERATOR'));
 assert.ok(!map.includes('PUBLISHED_OFFICIAL_REPORT'),'no obsolete status contract');
 assert.ok(map.includes("document.getElementById('ski-day')?.addEventListener('change',refresh)"));
 assert.ok(d.includes("stale||(offSeason&&S.goal==='powder')?[]:candidates()")); // Fails closed for old/invalid forecasts
 assert.ok(d.includes('snapshotAge>2*3600000'));
 assert.match(d,/function childTicket\(\)\{return null/);
 assert.ok(board.includes('hill-extra'));
 assert.ok(board.includes("document.dispatchEvent(new CustomEvent('michigan-ski:data'"));
 for(const p of ['public/assets/michigan-ski.js','public/assets/michigan-ski-decision.js','public/assets/michigan-ski-map.js']){
  assert.doesNotThrow(()=>new Function(read(p)),p);
 }
});

test('resort location searches use shared place contract and static fallback, never directions',()=>{
 const map=read('public/assets/michigan-ski-map.js'),g=read('scripts/generate-michigan-ski-pages.mjs');
 assert.match(map,/VisitorMapLinks\?\.placeSearch\(/);assert.match(g,/placeSearch\(\{role:'public-place'/);
 assert.ok(g.includes('ski-directory-maps'));assert.ok(g.includes('/assets/visitor-map-links.js'));
 assert.doesNotMatch(map,/verifiedDirections|maps\/dir/);
});

test('dated operator status and evidence note agree, uncertain reasons remain distinct',()=>{
 const vm=require('node:vm'),src=read('public/assets/michigan-ski.js');
 const f=vm.runInNewContext(src.slice(src.indexOf('function operatingLabel('),src.indexOf('function operatorOpeningPlans('))+'\n({operatingLabel,evidenceNote})');
 const resort=(status,reason,open)=>({official:{status,reason,lifts:{open}}});
 for(const [status,expected,count] of [['OPEN_PER_OPERATOR',/confirms lifts running/,2],['CLOSED_PER_OPERATOR',/lists zero lifts/,0]]){
  const r=resort(status,undefined,count);assert.match(f.evidenceNote(r),expected);assert.doesNotMatch(f.evidenceNote(r),/could not be established/);
 }
 assert.match(f.evidenceNote(resort('STALE_REPORT','REPORT_OVER_36_HOURS',0)),/older than 36 hours/);
 assert.match(f.evidenceNote(resort('UNVERIFIED','UNDATED_OPERATOR_REPORT',0)),/no published report date/);
 assert.match(f.evidenceNote(resort('UNVERIFIED','OPERATOR_STATUS_CONFLICT',2)),/conflicts/);
 assert.match(f.evidenceNote(resort('UNVERIFIED','INVALID_REPORT_DATE',2)),/invalid or in the future/);
 assert.match(f.evidenceNote(resort('UNVERIFIED','NO_LIFT_COUNT',null)),/does not publish a usable lift count/);
});

test('CARTO explorer preserves same-origin configuration, exact coordinates and static fallback',()=>{
 const g=read('scripts/generate-michigan-ski-pages.mjs'),map=read('public/assets/michigan-ski-map.js');
 for(const id of ['ski-map-reset','ski-map-selected','ski-map-status','ski-map-drag'])assert.ok(g.includes('id="'+id+'"'));
 assert.match(g,/\/assets\/vendor\/leaflet-1\.9\.4\.css/);assert.match(g,/\/assets\/leaflet-1\.9\.4\.js/);
 assert.match(map,/fetch\('\/api\/carto-basemap-config'/);assert.match(map,/basemaps\.cartocdn\.com\/rastertiles\/voyager/);
 assert.match(map,/L\.marker\(\[r\.lat,r\.lon\]/);assert.match(map,/scrollWheelZoom:false/);assert.match(map,/fallbackMap\(/);assert.match(map,/mapGeneration\+\+;destroyMap\(\)/);
 assert.doesNotMatch(map,/key=cb1_/);assert.ok(map.includes('OpenStreetMap contributors'));
});

test('Ski CARTO release assets revalidate and the outline offers a recovery action',()=>{
 const g=read('scripts/generate-michigan-ski-pages.mjs'),map=read('public/assets/michigan-ski-map.js'),config=JSON.parse(read('vercel.json'));
 assert.ok(g.includes('michigan-ski-map.js?v=carto-'));assert.ok(g.includes('id="ski-map-retry"'));assert.ok(map.includes('Retry CARTO'));
 for(const source of ['/michigan-ski-hills','/michigan-ski-hills/:path*','/assets/michigan-ski.:ext(css|js)','/assets/michigan-ski-map.js','/assets/michigan-ski-decision.js']){
  const rule=config.headers.find(h=>h.source===source);assert.ok(rule,source);assert.ok(rule.headers.some(h=>h.key==='Cache-Control'&&h.value.includes('no-store')),source);
 }
});

test('neutral map pins distinguish absent snowfall from a valid zero and explain coverage',()=>{
 const map=read('public/assets/michigan-ski-map.js'),g=read('scripts/generate-michigan-ski-pages.mjs');
 assert.ok(map.includes('ski-location-dot'));assert.ok(map.includes('updateForecastNote'));assert.ok(g.includes('id="ski-map-forecast-note"'));assert.doesNotMatch(map,/fmt\(v\):'\?'/);assert.ok(map.includes('Number.isFinite(v)'));
});

test('Michigan Ski Hills hub publishes rights-attributed social and Discover images without changing resort pages',()=>{
 const html=read('public/michigan-ski-hills/index.html');
 const social='https://chrisizworski.com/assets/visual-discovery/michigan-ski-hills-social.jpg';
 const discover='https://chrisizworski.com/assets/visual-discovery/michigan-ski-hills-discover.jpg';
 const source='https://commons.wikimedia.org/wiki/File:HighlandsAtHarborSptings.jpg';
 const license='https://creativecommons.org/licenses/by-sa/4.0/';
 const meta=(pattern)=>html.match(pattern)?.[1]||null;
 assert.equal(meta(/<meta property="og:image" content="([^"]+)"/),social);
 assert.equal(meta(/<meta property="og:image:width" content="([^"]+)"/),'1200');
 assert.equal(meta(/<meta property="og:image:height" content="([^"]+)"/),'630');
 assert.equal((html.match(/<meta property="og:image" content=/g)||[]).length,1);
 assert.equal(meta(/<meta property="og:image:alt" content="([^"]+)"/),'Snow-covered ski runs and chairlifts at The Highlands at Harbor Springs, Michigan. Historical photograph from January 13, 2012.');
 assert.equal(meta(/<meta name="twitter:card" content="([^"]+)"/),'summary_large_image');
 assert.equal(meta(/<meta name="twitter:image" content="([^"]+)"/),social);
 assert.equal((html.match(/<meta name="twitter:image" content=/g)||[]).length,1);
 assert.equal(meta(/<meta name="twitter:image:alt" content="([^"]+)"/),'Snow-covered ski runs and chairlifts at The Highlands at Harbor Springs, Michigan. Historical photograph from January 13, 2012.');
 assert.match(html,/max-image-preview:large/);
 const jsonOpen='<script type="application/ld+json">';
 const jsonStart=html.indexOf(jsonOpen);
 assert.notEqual(jsonStart,-1,'JSON-LD script exists');
 const jsonBodyStart=jsonStart+jsonOpen.length;
 const jsonEnd=html.indexOf('</script>',jsonBodyStart);
 assert.notEqual(jsonEnd,-1,'JSON-LD script closes');
 const jsonText=html.slice(jsonBodyStart,jsonEnd);
 assert.ok(jsonText,'JSON-LD graph exists');
 const graph=JSON.parse(jsonText)['@graph'];
 const webPage=graph.find(x=>x['@type']==='WebPage');
 const image=graph.find(x=>x['@type']==='ImageObject');
 const person=graph.find(x=>x['@type']==='Person');
 assert.equal(webPage.primaryImageOfPage?.['@id'],'https://chrisizworski.com/michigan-ski-hills/#primary-image');
 assert.equal(image?.['@id'],'https://chrisizworski.com/michigan-ski-hills/#primary-image');
 assert.equal(image?.contentUrl,discover);
 assert.equal(image?.width,1200);
 assert.equal(image?.height,675);
 assert.equal(image?.license,license);
 assert.equal(image?.acquireLicensePage,source);
 assert.equal(image?.creator?.name,'Mr Swordfish2');
 assert.match(image?.creditText||'',/Mr Swordfish2/);
 assert.match(image?.description||'',/historical/i);
 assert.equal(person?.['@id'],'https://chrisizworski.com/#person');
 assert.equal(person?.name,'Chris Izworski');
 assert.ok(html.includes('Built by <a rel="author" href="https://chrisizworski.com/chris-izworski/">Chris Izworski</a>'));
 assert.ok(html.includes('Preview photograph:'),'visible image credit is present');
 assert.ok(html.includes('Mr Swordfish2')&&html.includes('CC BY-SA 4.0'),'creator and license are visibly credited');
 const catalog=JSON.parse(read('config/visual-discovery.json'));
 const entry=catalog.entries.find(x=>x.id==='michigan-ski-hills');
 assert.equal(entry.status,'approved-source-candidate');
 assert.equal(entry.creator,'Mr Swordfish2');
 assert.equal(entry.rights,'CC BY-SA 4.0');
 assert.equal(entry.sourcePage,source);
 assert.equal(entry.licenseUrl,license);
 const sourceBytes=fs.readFileSync(path.join(root,'public',entry.source));
 assert.equal(sourceBytes.length,entry.sourceBytes,'source master byte count matches catalog');
 assert.equal(require('node:crypto').createHash('sha256').update(sourceBytes).digest('hex'),entry.sourceSha256,'source master hash matches catalog');
 assert.deepEqual(entry.outputs.social.size,[1200,630]);
 assert.deepEqual(entry.outputs.discover.size,[1200,675]);
 for(const role of ['social','discover']){
  const output=entry.outputs[role];
  const bytes=fs.readFileSync(path.join(root,'public',output.path.slice(1)));
  assert.equal(bytes.length,output.bytes,role+' byte count matches catalog');
  assert.ok(bytes.length<=300*1024,role+' derivative stays under 300 KiB');
  assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),output.sha256,role+' hash matches catalog');
 }
 const generator=read('scripts/generate-michigan-ski-pages.mjs');
 const detailGenerator=generator.slice(generator.indexOf('function details('),generator.indexOf('function index('));
 assert.ok(detailGenerator.includes('slug:r.slug'),'resort pages continue to use the detail-page shell');
 assert.doesNotMatch(detailGenerator,/visualDiscovery|HUB_VISUAL_DISCOVERY/,'only the statewide hub opts into the preview image');
 assert.ok(generator.includes('...(visualDiscovery?['),'image metadata is opt-in rather than global');
});
