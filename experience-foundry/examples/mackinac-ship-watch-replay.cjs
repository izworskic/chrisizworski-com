'use strict';
// Foundry replay for the dedicated Mackinac Bridge ship watch. Baseline: the task lived only in the tracker's
// Mackinac tab. Identical synthetic AIS fixture and fixed clock for baseline and candidate.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const {chromium} = require('playwright');
const arg = process.argv.indexOf('--source-root'); if (arg < 0 || !process.argv[arg + 1]) throw Error('Missing captured source');
const source = path.resolve(process.argv[arg + 1], 'public');
const route = '/mackinac-bridge-ship-watch/';
const now = Date.parse('2026-07-15T15:00:00Z');
const v = (mmsi, name, lat, lon, o = {}) => ({mmsi, name, lat, lon, seen: new Date(now - 3 * 60000).toISOString(), speedKnots: 11, course: 95, shipType: 70, lengthMeters: 194, source: 'aishub', destination: 'TEST DESTINATION', ...o});
const eastbound = v('123456789', 'TEST EASTBOUND', 45.80, -84.95);
const ferry = v('345678901', 'TEST FERRY', 45.84, -84.65, {shipType: 60, speedKnots: 20});
const cases = [], add = (id, passed, observed) => cases.push({id, passed: Boolean(passed), observed: JSON.stringify(observed)});
const types = {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json'};
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://local');
  if (u.pathname === '/api/freighter-ais') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ok: true, displayPolicy: 'authorized-ship-watch-v1', checkedAt: new Date(now).toISOString(), vessels: [eastbound, ferry], attribution: [{source: 'aishub', credit: 'TEST FIXTURE ONLY'}]})); }
  if (u.pathname.startsWith('/api/')) return res.writeHead(503, {'content-type': 'application/json'}).end('{}');
  let file = path.resolve(source, '.' + u.pathname); if (!file.startsWith(source + path.sep)) return res.writeHead(403).end();
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file)); }
  catch { res.writeHead(404, {'content-type': 'text/html'}).end('<!doctype html><title>Not found</title><p>Not found</p>'); }
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
  try {
    const context = await browser.newContext({viewport: {width: 390, height: 900}, reducedMotion: 'reduce'});
    await context.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
    const page = await context.newPage(); page.setDefaultTimeout(3500); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.clock.install({time: new Date(now)});
    const response = await page.goto(base + route); const exists = response && response.ok();
    let answer = '', mapNext = false, duplicate = 0, ferryShown = 0, selected = false, planCount = false;
    if (exists) {
      await page.waitForLoadState('networkidle'); await page.clock.runFor(1500);
      answer = await page.locator('#span-now').innerText();
      planCount = (await page.locator('#plan-west').innerText()) === '1' && (await page.locator('.plan-window').count()) === 0;
      mapNext = await page.locator('#span-now').evaluate(el => el.nextElementSibling?.id === 'live-map');
      duplicate = await page.locator('#straits-strip, #strip-ships, #strip-list').count();
      ferryShown = await page.locator('#span-now').filter({hasText: 'TEST FERRY'}).count();
      // The ship is 10 mi out, beyond the opening bridge view; the answer's Show on map pans to it.
      const show = page.locator('#span-now .show-map').first();
      if (await show.count()) { await show.click(); await page.clock.runFor(300); selected = (await page.locator('#live-inspector').innerText()).includes('TEST EASTBOUND') && await page.locator('.live-vessel-marker[title="TEST EASTBOUND"]').isVisible(); }
    }
    add('approach-answer', /TEST EASTBOUND is 10\.\d mi west of the bridge, heading for it/.test(answer) && /on to Lake Huron/.test(answer), {page: !!exists, namesShip: /TEST EASTBOUND/.test(answer)});
    add('map-follows-answer', mapNext && duplicate === 0 && ferryShown === 0 && planCount, {mapNext, duplicate, ferryShown, planCount});
    add('dedicated-map-selection', selected, {selected});
    assert.deepEqual(errors, []); await context.close();
    const staticContext = await browser.newContext({javaScriptEnabled: false}); await staticContext.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
    const s = await staticContext.newPage();
    const r2 = await s.goto(base + route); const text = r2 && r2.ok() ? await s.locator('main').innerText() : '';
    add('no-js-bridge-and-parks', /155 feet of clearance/.test(text) && (await s.locator('a[href*="google.com/maps/search/"]').count()) === 4, {clearance: /155 feet/.test(text)});
    const t = await s.goto(base + '/great-lakes-freighter-tracking/'); const tracker = t && t.ok() ? await s.content() : '';
    add('tracker-mackinac-view', /data-freighter-view="mackinac"/.test(tracker) && /rel="canonical" href="https:\/\/chrisizworski\.com\/great-lakes-freighter-tracking\/"/.test(tracker), {tab: /data-freighter-view="mackinac"/.test(tracker)});
    await staticContext.close();
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify({cases}));
})().catch(e => { console.error(e); server.close(); process.exitCode = 1; });
