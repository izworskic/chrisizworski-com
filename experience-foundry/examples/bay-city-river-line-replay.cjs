'use strict';
// Foundry replay for the Bay City river line. Identical synthetic AIS fixture and fixed clock for baseline and candidate.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const {chromium} = require('playwright');
const arg = process.argv.indexOf('--source-root'); if (arg < 0 || !process.argv[arg + 1]) throw Error('Missing captured source');
const source = path.resolve(process.argv[arg + 1], 'public');
const route = '/saginaw-river-ship-watch/';
const now = Date.parse('2026-02-10T15:00:00Z'); // a winter weekday: drawbridges need 12 hours' notice under 33 CFR 117.647
const v = (mmsi, name, lat, lon, o = {}) => ({mmsi, name, lat, lon, seen: new Date(now - 3 * 60000).toISOString(), speedKnots: 4.2, course: 230, shipType: 70, lengthMeters: 194, source: 'aishub', destination: 'TEST DESTINATION', ...o});
const upbound = v('123456789', 'TEST UPBOUND', 43.6085, -83.8835);
const inbound = v('234567890', 'TEST INBOUND', 43.86, -83.62, {speedKnots: 11, course: 210, destination: 'BAY CITY MI'});
const cases = [], add = (id, passed, observed) => cases.push({id, passed: Boolean(passed), observed: JSON.stringify(observed)});
const types = {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp'};
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://local');
  if (u.pathname === '/api/freighter-ais') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ok: true, displayPolicy: 'authorized-ship-watch-v1', checkedAt: new Date(now).toISOString(), vessels: [upbound, inbound], attribution: [{source: 'aishub', credit: 'TEST FIXTURE ONLY'}]})); }
  if (u.pathname.startsWith('/api/')) return res.writeHead(503, {'content-type': 'application/json'}).end('{}');
  let file = path.resolve(source, '.' + u.pathname); if (!file.startsWith(source + path.sep)) return res.writeHead(403).end();
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file)); }
  catch { res.writeHead(404).end(); }
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
  try {
    const context = await browser.newContext({viewport: {width: 390, height: 900}, reducedMotion: 'reduce'});
    await context.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
    const page = await context.newPage(); page.setDefaultTimeout(3500); const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.clock.install({time: new Date(now)}); await page.goto(base + route); await page.waitForLoadState('networkidle'); await page.clock.runFor(1500);
    const answer = page.locator('#river-now');
    const answerText = await answer.count() ? await answer.innerText() : '';
    add('river-position-answer', /TEST UPBOUND/.test(answerText) && /mile 4\.5/.test(answerText) && /heading upriver/.test(answerText) && /Central Michigan Railroad Bridge/.test(answerText),
      {answerFound: answerText.length > 0, namesShip: /TEST UPBOUND/.test(answerText), mile: (answerText.match(/mile \d+\.\d/) || [null])[0], nextBridge: /Central Michigan Railroad Bridge/.test(answerText)});
    const desk = await page.locator('#passage-desk').count() ? await page.locator('#passage-desk').innerText() : '';
    // innerText includes the visual uppercase styling of the approach label.
    const downtown = {
      statesDowntownLimit: /latest report is below downtown/.test(answerText),
      statesDockLimit: /below Wenonah Park/.test(answerText),
      inboundListed: /TEST INBOUND/.test(answerText),
      parkAhead: /selected park lies ahead on the reported course/i.test(desk),
      passageUnconfirmed: /A passage is not established/.test(desk)
    };
    add('downtown-reach', Object.values(downtown).every(Boolean), downtown);
    const ruleText = await page.locator('#bridges-today').count() ? await page.locator('#bridges-today').innerText() : '';
    add('bridge-rule-today', /12 hours/.test(ruleText) && /february 10/i.test(ruleText), {ruleShown: ruleText.length > 0, winterNotice: /12 hours/.test(ruleText), dated: /february 10/i.test(ruleText)});
    // Preservation: the existing live map still selects a current local report.
    const marker = page.locator('.live-vessel-marker[title="TEST UPBOUND"]'); let selected = false;
    if (await marker.count()) { await marker.click(); selected = (await page.locator('#live-inspector').innerText()).includes('TEST UPBOUND'); }
    add('live-map-selection', selected, {markers: await marker.count(), selected});
    assert.deepEqual(errors, []); await context.close();
    const staticContext = await browser.newContext({javaScriptEnabled: false}); await staticContext.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
    const s = await staticContext.newPage(); await s.goto(base + route);
    const canonical = await s.locator('link[rel=canonical]').getAttribute('href'); const links = await s.locator('a[href*="google.com/maps/search/"]').count();
    add('shore-and-identity', canonical === 'https://chrisizworski.com' + route && links > 0, {canonical, publicSearchLinks: links});
    const bridges = await s.locator('#river-line li.bridge').count(); const lineVisible = bridges ? await s.locator('#river-line').isVisible() : false;
    add('no-js-river-line', bridges === 6 && lineVisible, {drawbridgesListed: bridges, visible: lineVisible});
    await staticContext.close();
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify({cases}));
})().catch(e => { console.error(e); server.close(); process.exitCode = 1; });
