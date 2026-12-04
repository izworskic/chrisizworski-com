'use strict';
// Foundry replay for the Marquette approach answer and dial. Identical synthetic AIS fixture and fixed clock for baseline and candidate.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const {chromium} = require('playwright');
const arg = process.argv.indexOf('--source-root'); if (arg < 0 || !process.argv[arg + 1]) throw Error('Missing captured source');
const source = path.resolve(process.argv[arg + 1], 'public');
const route = '/marquette-ore-dock/';
const now = Date.parse('2026-10-15T15:00:00Z');
const v = (mmsi, name, lat, lon, o = {}) => ({mmsi, name, lat, lon, seen: new Date(now - 3 * 60000).toISOString(), speedKnots: 11, course: 0, shipType: 70, lengthMeters: 228, source: 'fixture', destination: 'TEST DESTINATION', ...o});
const atDock = v('123456789', 'TEST AT DOCK', 46.57965, -87.38720, {speedKnots: 0.1, course: 40});
const inbound = v('234567890', 'TEST FROM SOO', 46.62, -86.70, {course: 268});
const cases = [], add = (id, passed, observed) => cases.push({id, passed: Boolean(passed), observed: JSON.stringify(observed)});
const types = {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json'};
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://local');
  if (u.pathname === '/api/freighter-ais') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ok: true, displayPolicy: 'authorized-ship-watch-v1', checkedAt: new Date(now).toISOString(), vessels: [atDock, inbound], attribution: [{source: 'fixture', credit: 'TEST FIXTURE ONLY'}]})); }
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
    const answer = await page.locator('#dock-now').count() ? await page.locator('#dock-now').innerText() : '';
    add('dock-answer', /TEST AT DOCK is reported at the ore dock/.test(answer) && /northeast face/.test(answer) && /not a confirmed berth or loading/.test(answer),
      {answerFound: answer.length > 0, namesDockShip: /TEST AT DOCK/.test(answer), side: /northeast face/.test(answer)});
    add('inbound-distance', /TEST FROM SOO/.test(answer) && /3\d mi east of the dock/.test(answer) && /course pointed at Marquette/.test(answer),
      {inboundListed: /TEST FROM SOO/.test(answer), distance: (answer.match(/\d+ mi east/) || [null])[0]});
    const dialShips = await page.locator('#dial-ships .dial-ship').count(), dialInbound = await page.locator('#dial-ships .dial-ship.inbound').count();
    add('approach-dial', dialShips === 2 && dialInbound === 1, {dialShips, dialInbound});
    const marker = page.locator('.live-vessel-marker[title="TEST AT DOCK"]'); let selected = false;
    if (await marker.count()) { await marker.click(); selected = (await page.locator('#live-inspector').innerText()).includes('TEST AT DOCK'); }
    add('live-map-selection', selected, {markers: await marker.count(), selected});
    assert.deepEqual(errors, []); await context.close();
    const staticContext = await browser.newContext({javaScriptEnabled: false}); await staticContext.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
    const s = await staticContext.newPage(); await s.goto(base + route);
    const canonical = await s.locator('link[rel=canonical]').getAttribute('href'); const links = await s.locator('a[href*="google.com/maps/search/"]').count();
    const text = await s.locator('main').innerText();
    add('shore-and-identity', canonical === 'https://chrisizworski.com' + route && links > 0 && /Lakeshore Boulevard/.test(text), {canonical, publicSearchLinks: links});
    add('no-js-working-dock', /has not loaded a ship since 1971/.test(text) && /200/.test(text) && /50,000 tons/.test(text), {idleDockStated: /since 1971/.test(text), capacity: /50,000 tons/.test(text)});
    await staticContext.close();
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify({cases}));
})().catch(e => { console.error(e); server.close(); process.exitCode = 1; });
