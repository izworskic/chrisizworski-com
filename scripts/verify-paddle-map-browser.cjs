#!/usr/bin/env node
'use strict';
/**
 * Michigan Paddling Map browser QA in Chromium at 360, 390, 768 and 1440 px.
 * Serves public/ locally; the page reads the published paddle data from the
 * paddle-sites-data branch and live USGS readings, as a visitor's browser does.
 * Checks the statewide rivers-today answer and list, the filters, a river view and saving it,
 * partial search by keyboard, a shared float link (launch plus take-out), sharing, the
 * saved river on return, a USGS outage, overflow and page errors. Prints small screenshots
 * to the log because artifact downloads are not reachable from every review environment.
 */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../artifacts/paddle-map');
fs.mkdirSync(out, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png' };
const { DATA } = require('../public/assets/paddle-river-read.js');
const { resolveQaEndpoints } = require('./paddle-map-qa-endpoints.cjs');
async function publishedQaEndpoints() {
  const [sites, floats] = await Promise.all(['sites.json', 'floats.json'].map(async file => {
    const response = await fetch(DATA + file, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Paddle QA catalog ' + file + ' HTTP ' + response.status);
    return response.json();
  }));
  return resolveQaEndpoints(sites, floats);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const route = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
  const file = path.resolve(root, '.' + route);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  const stat = await fs.promises.stat(file).catch(() => null);
  if (!stat?.isFile()) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
  res.end(await fs.promises.readFile(file));
});
const check = (v, m) => { if (!v) throw new Error(m); };
async function logShot(page, name, fullPage) {
  const buf = await page.screenshot({ type: 'jpeg', quality: fullPage ? 40 : 65, fullPage });
  fs.writeFileSync(path.join(out, name + '.jpg'), buf);
  if (process.env.SHOTS_LOG) console.log(`SHOT ${name} ${buf.toString('base64')}`);
}

(async () => {
  let browser;
  const report = { sizes: [], errors: [] };
  try {
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}/michigan-paddling-map/`;
    const { keystone: KEYSTONE, stephans: STEPHANS } = await publishedQaEndpoints();
    console.log('Verified published QA endpoints: ' + KEYSTONE + ' -> ' + STEPHANS);
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    for (const size of [{ name: 'phone360', width: 360, height: 740 }, { name: 'phone390', width: 390, height: 844, full: true }, { name: 'tablet768', width: 768, height: 1024 }, { name: 'desktop1440', width: 1440, height: 900, full: true }]) {
      const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height } });
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
      const page = await ctx.newPage();
      // Exercise the clipboard fallback deterministically; native OS share is not testable in headless Chromium.
      await page.addInitScript(() => Object.defineProperty(navigator,'share',{value:undefined,configurable:true}));
      page.on('pageerror', (e) => report.errors.push(`${size.name} pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error' && !/googlesyndication|googletagmanager|_vercel|ERR_FAILED|tile\.openstreetmap|normals-day|404/.test(m.text())) report.errors.push(`${size.name} console: ${m.text()}`); });
      await page.route(/googlesyndication|googletagmanager|_vercel\/insights/, (r) => r.abort());
      const overflow = async (label) => { const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if(o>1) console.log('Overflow elements',await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(e=>!e.closest('#map')&&e.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(e=>({tag:e.tagName,id:e.id,cls:e.className,right:e.getBoundingClientRect().right})))); check(o <= 1, `${size.name} horizontal overflow ${label} ${o}px`); };

      // First screen, as a first-time visitor sees it: the statewide answer and the river list.
      const resp = await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 });
      check(resp?.status() === 200, `${size.name} page status`);
      await page.waitForFunction(() => document.querySelectorAll('#panel .river-row').length >= 10, null, { timeout: 45000 });
      const answer = (await page.locator('#answer-value').textContent()).trim();
      const answerSub = (await page.locator('#answer-sub').textContent()).trim();
      check(/running typical| low| high|No river compared|did not answer/.test(answer) && (/did not answer/.test(answer) || await page.locator("#answer-mix .mix span").count() >= 1), `${size.name} statewide answer: ${answer}`);
      const board = await page.$$eval('#panel .river-row', (els) => els.slice(0, 10).map((e) => e.querySelector('.rr-name').firstChild.textContent.trim() + ' | ' + e.querySelector('.rr-name small').textContent + ' | ' + (e.querySelector('.pill')?.textContent || '')));
      const shown = (await page.locator('#count').textContent()).trim();
      check(Number(shown.replace(/\D/g, '')) >= 100, `${size.name} trips filter shows ${shown}`);
      check(!(await page.locator('#mine').isVisible()), `${size.name} first visit shows no saved rivers`);
      await overflow('first screen');
      const firstMap=await page.locator('#map').evaluate(e=>{const b=e.getBoundingClientRect();return {top:b.top,visible:Math.max(0,Math.min(b.bottom,window.innerHeight)-Math.max(b.top,0))};});
      check(firstMap.top>=0 && firstMap.visible>=200,`${size.name} at least 200px of interactive map visible without scrolling: ${JSON.stringify(firstMap)}`);
      check(await page.locator('#map .leaflet-tile-pane').count()===1,size.name+' interactive map initialized on entry');

      await page.waitForTimeout(1200);
      await logShot(page, `${size.name}-first`, false);
      if (size.full) await logShot(page, `${size.name}-first-full`, true);

      // Statewide trip discovery: the visitor can find a float without a known launch.
      await page.waitForFunction(() => !document.getElementById('finder-submit').disabled);
      check(await page.locator('#trip-finder').evaluate(e=>e.getBoundingClientRect().top)<size.height,size.name+' finder in initial viewport');
      check(await page.locator('.atlas-photo figcaption').textContent().then(s=>s.includes('CC BY-SA 4.0')),size.name+' source photo attribution');
      check((await page.inputValue('#finder-date')).length===10,size.name+' dated planner');
      await page.click('#finder-saturday');
      await page.fill('#intent-query','Three-hour scenic float near Grayling');
      await page.click('#intent-submit');
      check((await page.locator('#intent-constraints').textContent()).includes('25 straight-line miles of Grayling'),size.name+' grounded town intent');
      check((await page.locator('#intent-notes').textContent()).includes('Scenery'),size.name+' subjective attribute disclosed');
      await page.click('#intent-apply');
      check(await page.inputValue('#finder-hours')==='3',size.name+' exact three-hour constraint');
      check(await page.locator('#active-intent').isVisible(),size.name+' active interpretation');
      await page.click('#intent-clear');
      await page.selectOption('#finder-hours', '4');
      const regions=await page.locator('#finder-region option').count();
      check(regions===10,size.name+' nine discovery areas plus statewide');
      await page.selectOption('#finder-region','north-east');
      await page.waitForFunction(()=>document.querySelectorAll('#finder-results .finder-result').length>0,null,{timeout:10000});
      check((await page.locator('#finder-results .float-region').first().textContent()).startsWith('Northeast Lower Peninsula'),size.name+' regional put-in');
      await page.selectOption('#finder-region','');
      await page.click('#finder-submit');
      await page.waitForSelector('#finder-results .finder-result button', {timeout:10000});
      const finderCount = await page.locator('#finder-results .finder-result').count();
      check(finderCount > 0 && finderCount <= 8, size.name + ' finder initial result limit');
      check((await page.locator('#finder-results .finder-result').first().textContent()).includes('Both ends listed public'), size.name + ' finder public access');
      await page.locator('#finder-results .finder-result button').first().click();
      await page.waitForFunction(() => document.querySelector('#panel .trip-to[aria-pressed="true"]'), null, {timeout:30000});
      check(await page.locator('#selected-float').isVisible(), size.name + ' selected float summary');
      check((await page.locator('#selected-float').textContent()).includes('Vehicle retrieval plan'), size.name + ' shuttle plan');
      check(await page.locator('#finder-results .float-condition').count() === finderCount, size.name + ' river gauge context');
      await page.click('#back-rivers');
      await page.waitForSelector('#panel .river-row');
      await overflow('trip finder');

      // Filters still switch the map.
      await page.click('[data-filter="all"]');
      const all = Number((await page.locator('#count').textContent()).replace(/\D/g, ''));
      check(all >= 2000, `${size.name} all filter shows ${all}`);
      await page.click('[data-filter="trips"]');

      // A river from the list: its read, its launches, and saving it.
      await page.locator('#panel .river-row').first().click();
      await page.waitForFunction(() => document.querySelectorAll('#panel .site-row').length > 2 && !/Reading the gauge/.test(document.getElementById('panel').textContent), null, { timeout: 20000 });
      const riverName = (await page.locator('#panel h2').textContent()).trim();
      // The seven-day chart and rising or falling line come from a second USGS request; report it.
      await page.waitForSelector('#panel .chart svg path', { timeout: 15000 }).catch(() => null);
      const trend = ((await page.locator('#panel .trend').textContent().catch(() => '')) || '').trim();
      const chart = await page.locator('#panel .chart svg path').count();
      check(/\?river=/.test(page.url()), `${size.name} river link in the address`);
      await page.click('#save-river');
      check((await page.getAttribute('#save-river', 'aria-pressed')) === 'true', `${size.name} save pressed`);
      await overflow('river view');
      await logShot(page, `${size.name}-river`, false);

      // Partial search lists rivers first, then launches, all reachable by keyboard.
      await page.fill('#q', 'Sable');
      await page.press('#q', 'Enter');
      await page.waitForFunction(() => document.querySelectorAll('#results .result').length > 1, null, { timeout: 10000 });
      const results = await page.locator('#results .result').count();
      check(await page.locator('#results .result.river').count() >= 1, `${size.name} search lists the river`);
      await page.locator('#results .result:not(.river)').first().focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('#panel .site h2'), null, { timeout: 15000 });

      // A shared float link: Keystone Landing to Stephans Bridge opens with the take-out marked.
      await page.goto(base + '?site=' + encodeURIComponent(KEYSTONE) + '&to=' + encodeURIComponent(STEPHANS), { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => document.querySelectorAll('#panel .trip').length > 0 && !/Reading the gauge/.test(document.getElementById('panel').textContent), null, { timeout: 30000 });
      await page.waitForFunction(() => document.querySelector('#panel .trip-to[aria-pressed="true"]'), null, { timeout: 15000 });
      await page.waitForFunction(()=>['ready','unavailable'].includes(document.getElementById('route-status')?.dataset.state),null,{timeout:20000});
      const routeState=await page.getAttribute('#route-status','data-state');
      check(routeState==='ready' || (await page.locator('#route-status').textContent()).includes('Only the launch and take-out'),size.name+' explicit route state');
      if(routeState==='ready') check(await page.locator('#float-route-pane canvas').count()>=1,size.name+' route pane rendered');
      check(await page.locator('.atlas-map-pin.start').count()===1,size.name+' put-in A');
      check(await page.locator('.atlas-map-pin.finish').count()===1,size.name+' take-out B');
      check(await page.locator('#trip-map-key').isVisible(),size.name+' selected route legend');
      await page.click('#map-expand');check(await page.locator('.map-column.is-expanded').count()===1,size.name+' expanded map');
      await page.click('#map-expand');check(await page.locator('.map-column.is-expanded').count()===0,size.name+' restored map');
      await page.click('#map-fit-trip');
      const endpointPin=page.locator('.atlas-map-pin.start');
      await endpointPin.hover();
      const tooltip=page.locator('#map .leaflet-tooltip').filter({hasText:'Put-in'}).first();
      await tooltip.waitFor({state:'visible',timeout:10000});
      const tooltipSize=await tooltip.evaluate(e=>({width:e.offsetWidth,height:e.offsetHeight}));
      check(tooltipSize.width>=100&&tooltipSize.width<=250&&tooltipSize.height<=90,size.name+' readable endpoint tooltip '+JSON.stringify(tooltipSize));
      await page.mouse.move(0,0);

      check(await page.locator('#selected-float .date-trip').isVisible(),size.name+' date-specific selected trip');
      check((await page.locator('#selected-float .date-trip').textContent()).includes('sunset'),size.name+' take-out daylight');
      const logistics=page.locator('#selected-float .logistics');
      check(await logistics.locator('.logistics-endpoint').count()===2,size.name+' endpoint logistics');
      check((await logistics.textContent()).includes('3 vehicle-only spaces'),size.name+' Keystone DNR parking');
      check((await logistics.textContent()).includes('6 vehicle-only spaces'),size.name+' Stephans DNR parking');
      check(await logistics.locator('a[href*="google.com/maps"]').count()===2,size.name+' independent endpoint map links');
      const title = (await page.locator('#panel h2').textContent()).trim();
      check(/Keystone/.test(title), `${size.name} panel title ${title}`);
      const read = (await page.locator('#panel .read-band').textContent().catch(() => '')).trim();
      const panelText = await page.locator('#panel').textContent();
      check(!/Water temperature not reported/.test(panelText), `${size.name} no repeated missing-temperature lines`);
      check(!/Unnamed take-out\b|Unnamed launch\b/.test(panelText), `${size.name} unnamed sites carry a place on the river`);
      const trips = await page.$$eval('#panel .trip', (els) => els.map((e) => e.querySelector('.trip-name').textContent + ' ' + e.querySelector('.trip-miles').textContent + ' | ' + e.querySelector('.trip-time').textContent));
      check(trips.length >= 3, `${size.name} Keystone trips ${trips.length}`);
      check(!(await page.locator('#panel a[href*="/maps/dir/"]').count()), `${size.name} no turn-by-turn directions`);
      await page.click('#share');
      await page.waitForFunction(()=>/Link copied|Copy this link/.test(document.getElementById('panel-note')?.textContent||''),null,{timeout:10000});
      const shareNote = (await page.locator('#panel-note').textContent()).trim();
      check(/Link copied|Copy this link/.test(shareNote) || size.name.startsWith('phone'), `${size.name} share answer: ${shareNote}`);
      await overflow('launch open');
      await page.waitForTimeout(800);
      await logShot(page, `${size.name}-keystone`, false);
      if (size.full) await logShot(page, `${size.name}-keystone-full`, true);

      // Coming back: the saved river is first on the page with a since-last-visit line.
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => document.querySelectorAll('#mine .river-row').length === 1 && document.querySelector('#mine .river-row small') && !/Reading/.test(document.querySelector('#mine').textContent), null, { timeout: 45000 });
      const mine = (await page.locator('#mine .river-row').textContent()).replace(/\s+/g, ' ').trim();
      check(mine.includes(riverName), `${size.name} saved river shows: ${mine}`);
      await logShot(page, `${size.name}-return`, false);
      await page.click('#clear-mine');
      check(!(await page.locator('#mine').isVisible()), `${size.name} clear saved rivers`);

      report.sizes.push({ size: size.name, answer, answerSub, board: board.slice(0, 6), trend, chart, tripsFilter: shown, all, results, riverName, read, shareNote, mine, trips: trips.slice(0, 4) });
      await ctx.close();
    }

    // Synthetic bent-channel fixture, generated by the real GIS compiler. Independent
    // of the weekly publisher: verifies the successful overlay and switching destinations.
    {
      const {buildGraph,computeFloats,geometryShards,geometryBucket}=await import('./paddle-sites/floats.mjs');
      const graph=buildGraph([{type:'way',id:101,tags:{name:'Fixture River'},nodes:[1,2,3,4],geometry:[{lat:44.6,lon:-84.6},{lat:44.61,lon:-84.59},{lat:44.6,lon:-84.58},{lat:44.6,lon:-84.56}]}]);
      const site=(id,lon)=>({id,name:'Fixture '+id,lat:44.6,lon,kind:'put-in-take-out',publicAccess:'yes',putIn:true,takeOut:true,water:{type:'river',name:'Fixture River'},sources:['osm']});
      const sites=[{...site('A',-84.6),sources:['dnr'],details:{carParking:3,recreationPassport:'Yes'}},{...site('B',-84.58),sources:['dnr'],details:{carParking:6,trailerParking:8,recreationPassport:'Yes'}},site('C',-84.565)];
      const {floats,geometry}=computeFloats(sites,[],graph);
      const computedAt='2026-12-14T00:00:00Z';
      for(const entry of Object.values(floats)) entry.computedAt=computedAt;
      const shards=geometryShards(geometry,computedAt);
      const ctx=await browser.newContext({viewport:{width:390,height:844}});
      const page=await ctx.newPage();
      page.on('pageerror',e=>report.errors.push('geometry fixture: '+e.message));
      await page.route(/googlesyndication|googletagmanager|_vercel\/insights/,r=>r.abort());
      await page.route('**/paddle-sites/**',r=>{
        const name=new URL(r.request().url()).pathname.split('/paddle-sites/').pop();
        const data={'sites.json':{sites},'floats.json':{floats},'hazards.json':{hazards:[]},'gauges.json':{gauges:[]},'index.json':{generatedAt:computedAt}};
        const body=name.startsWith('float-geometry/')?shards[name.split('/').pop().replace('.json','')]:data[name]||{gauges:{}};
        return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)});
      });
      let weatherOutage=false;
      await page.route('https://api.weather.gov/**',r=>{
        if(weatherOutage)return r.abort();
        const u=new URL(r.request().url());
        const headers={'access-control-allow-origin':'*'};
        const updated=new Date().toISOString(),baseTime=Math.floor(Date.now()/3600000)*3600000;
        const body=u.pathname.startsWith('/points/')?{properties:{forecastHourly:'https://api.weather.gov/gridpoints/APX/30,40/forecast/hourly'}}:{properties:{updateTime:updated,periods:Array.from({length:168},(_,i)=>({startTime:new Date(baseTime+i*3600000).toISOString(),endTime:new Date(baseTime+(i+1)*3600000).toISOString(),temperature:55,temperatureUnit:'F',windSpeed:'5 to 10 mph',windDirection:'NW',shortForecast:'Partly Sunny',probabilityOfPrecipitation:{value:20}}))}};
        return r.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify(body)});
      });
      await page.goto(base+'?site=A&to=B',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.getElementById('route-status')?.dataset.state==='ready',null,{timeout:20000});
      check(await page.locator('#float-route-pane canvas').count()>=1,'geometry fixture actual route canvas');
      check((await page.locator('#selected-float').textContent()).includes('Fixture B'),'geometry fixture B endpoint');
      check((await page.locator('.logistics-status').textContent()).includes('Car parking reported at both ends'),'fixture reported parking');
      // Tomorrow is within the actual hourly window even if the next Saturday is seven days away.
      const tomorrow=new Date(Date.now()+86400000).toLocaleDateString('en-CA',{timeZone:'America/Detroit'});
      await page.fill('#finder-date',tomorrow);await page.dispatchEvent('#finder-date','change');
      await page.click('#selected-weather');
      await page.waitForFunction(()=>/55–55°F.*20%.*10 mph/.test(document.getElementById('selected-weather-result')?.textContent||''),null,{timeout:25000});
      await page.click('#finder-submit');await page.click('#compare-weather');
      await page.waitForFunction(()=>document.querySelector('#weather-comparison ol li'),null,{timeout:25000});
      check((await page.locator('#weather-comparison').textContent()).includes('Future river flow not predicted'),'weather comparison keeps river forecast distinct');
      const future=new Date(Date.now()+10*86400000).toLocaleDateString('en-CA',{timeZone:'America/Detroit'});
      await page.fill('#finder-date',future);await page.dispatchEvent('#finder-date','change');await page.click('#selected-weather');
      await page.waitForFunction(()=>/Outside the seven-day/.test(document.getElementById('selected-weather-result')?.textContent||''),null,{timeout:10000});
      // Save an actual dated snapshot with the validated channel; download and reopen without network.
      await page.click('#save-trip');
      await page.waitForFunction(()=>document.getElementById('trip-save-status')?.textContent.includes('Trip saved'),null,{timeout:10000});
      const downloadPromise=page.waitForEvent('download');
      await page.click('#download-trip');const downloaded=await downloadPromise;
      const offlinePath=path.join(out,'fixture-offline-itinerary.html');await downloaded.saveAs(offlinePath);
      const exported=fs.readFileSync(offlinePath,'utf8');
      check(exported.includes('Fixture B')&&exported.includes('44.60000, -84.58000')&&exported.includes('6 vehicle-only spaces')&&exported.includes('Saved channel outline')&&!/<script|<img/i.test(exported),'offline export contains source-backed trip and no remote runtime');
      await page.click('#bucket-trip');
      await page.waitForFunction(()=>document.getElementById('trip-save-status')?.textContent.includes('bucket list'),null,{timeout:10000});
      weatherOutage=true;
      await page.locator('.trip-to[data-to="C"]').click();
      await page.waitForFunction(()=>document.getElementById('route-status')?.dataset.state==='ready'&&document.getElementById('selected-float')?.textContent.includes('Fixture C'),null,{timeout:20000});
      check(await page.locator('#float-route-pane canvas').count()===1,'geometry fixture single route canvas after switch');
      check((await page.locator('.logistics-status').textContent()).includes('needs confirmation'),'fixture unknown parking after switch');
      await page.check('#finder-parking'); await page.click('#finder-submit');
      check((await page.locator('#finder-results').textContent()).includes('Fixture B'),'parking filter retains reported route');
      check(!(await page.locator('#finder-results').textContent()).includes('Fixture C'),'parking filter excludes unreported route');
      await page.click('#back-rivers');
      check(!(await page.locator('#route-status').isVisible()),'geometry fixture clears route status on back');
      report.geometryFixture='rendered bent trace, switched take-out and cleared selection';
      await page.goto(base+'trips/',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.getElementById('library-status')?.textContent.includes('1 saved trip'),null,{timeout:10000});
      await page.selectOption('#trip-filter','bucket');
      check((await page.locator('#trip-list').textContent()).includes('Fixture B'),'bucket trip persisted after navigation');
      await page.click('#enable-offline');
      await page.waitForFunction(()=>document.getElementById('offline-status')?.textContent.includes('Offline library ready'),null,{timeout:20000});
      await ctx.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.getElementById('library-status')?.textContent.includes('1 saved trip'),null,{timeout:15000});
      await page.locator('#trip-list summary').click();
      check((await page.locator('#trip-list').textContent()).includes('Historical snapshot, not live conditions'),'offline saved snapshot labeled');
      await page.locator('#trip-list select').selectOption('completed');
      await page.waitForFunction(()=>document.querySelector('#trip-list select')?.value==='completed'&&document.getElementById('trip-filter').value==='all');
      await page.click('#clear-trips');await page.locator('#confirm button[value=confirm]').click();
      await page.waitForFunction(()=>document.getElementById('library-status')?.textContent.includes('0 saved trips'));
      await ctx.setOffline(false);report.offlineFixture='save/export/bucket list, offline reload, completion and clear';
      await ctx.close();
    }

    // Gauges down: the launches and trips still work and the page says so plainly.
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => report.errors.push(`usgs-down pageerror: ${e.message}`));
      await page.route(/googlesyndication|googletagmanager|_vercel\/insights|api\.waterdata\.usgs\.gov|float-geometry\//, (r) => r.abort());
      await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => /did not answer/.test(document.getElementById('answer-value').textContent), null, { timeout: 45000 });
      await page.goto(base + '?site=' + encodeURIComponent(KEYSTONE) + '&to=' + encodeURIComponent(STEPHANS), { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => document.querySelectorAll('#panel .trip').length >= 3, null, { timeout: 30000 });
      await page.waitForFunction(()=>document.getElementById('route-status')?.dataset.state==='unavailable',null,{timeout:20000});
      check(await page.locator('#selected-float').isVisible(),'geometry outage preserves selected float');
      await logShot(page, 'usgs-down-keystone', false);
      report.usgsDown = (await page.locator('#panel .read').textContent()).replace(/\s+/g, ' ').trim().slice(0, 160);
      await ctx.close();
    }
    check(report.errors.length === 0, 'page errors:\n' + report.errors.join('\n'));
    console.log(JSON.stringify(report, null, 2));
  } catch (err) {
    console.log(JSON.stringify(report, null, 2));
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})();
