#!/usr/bin/env node
'use strict';
/**
 * Snorkel Today browser QA in Chromium at 390 and 1366 px.
 * Serves public/ locally, feeds the page a fresh reading (SNORKEL_DATA, made by
 * scripts/big-island-snorkel/refresh.mjs in the same job) in place of the data branch,
 * and lets the page call api.weather.gov for live alerts, so the run also proves that a
 * visitor's browser can read NWS alerts (CORS). Checks render, controls, overflow, errors
 * and the missing-data state, and checks that raw.githubusercontent.com answers a browser
 * fetch (CORS) using an existing published data file.
 */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../artifacts/big-island-snorkel');
fs.mkdirSync(out, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json' };
const DATA_URL = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/big-island-snorkel-data/big-island-snorkel/west-hawaii.json';
const RAW_PROBE = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/seed-finder-data/seed-finder/index.json';
const dataFile = process.env.SNORKEL_DATA;
const reading = dataFile && fs.existsSync(dataFile) ? fs.readFileSync(dataFile, 'utf8') : null;
const E = require('../public/big-island-snorkel/engine.js');
const beginners = E.SPOTS.filter((s) => s.skill === 'beginner').length;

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
function check(v, m) { if (!v) throw new Error(m); }
// Prints small JPEG screenshots to the job log (artifact downloads are not reachable from
// every review environment), so a reviewer can inspect the actual render.
async function logShot(page, name, fullPage) {
  if (!process.env.SHOTS_LOG) return;
  const buf = await page.screenshot({ type: 'jpeg', quality: fullPage ? 45 : 70, fullPage });
  console.log(`SHOT ${name} ${buf.toString('base64')}`);
}

(async () => {
  let browser;
  const report = { reading: !!reading, sizes: [], errors: [] };
  try {
    check(reading, 'no fresh reading: set SNORKEL_DATA to the refresh output');
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${server.address().port}/big-island-snorkel/`;
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    for (const size of [{ name: 'phone360', width: 360, height: 740 }, { name: 'phone390', width: 390, height: 844, full: true }, { name: 'tablet768', width: 768, height: 1024 }, { name: 'desktop1440', width: 1440, height: 900, full: true }]) {
      const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => report.errors.push(`${size.name} pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error' && !/googlesyndication|googletagmanager|_vercel|ERR_FAILED/.test(m.text())) report.errors.push(`${size.name} console: ${m.text()}`); });
      await page.route(/googlesyndication|googletagmanager|_vercel\/insights/, (r) => r.abort());
      await page.route(DATA_URL, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: reading }));
      const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      check(resp?.status() === 200, `${size.name} page status`);
      await page.waitForFunction(() => document.querySelectorAll('#spots .spot').length > 0, null, { timeout: 15000 });
      await page.waitForFunction(() => /checked live|as of the refresh|not available/.test(document.getElementById('sources').textContent), null, { timeout: 15000 });
      await page.waitForTimeout(2500); // allow the live alerts request to land
      const cards = await page.locator('#spots .spot').count();
      check(cards === E.SPOTS.length, `${size.name} shows ${cards} spots`);
      const answer = (await page.locator('#answer-value').textContent()).trim();
      const answerSub = (await page.locator('#answer-sub').textContent()).trim();
      check(answer && !/Reading the water/.test(answer), `${size.name} answer filled`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(overflow <= 1, `${size.name} horizontal overflow ${overflow}px`);
      const sources = await page.locator('#sources').textContent();
      const verdicts = await page.$$eval('#spots .spot', (els) => els.map((e) => `${e.querySelector('.name strong').textContent}: ${e.querySelector('.verdict').textContent} ${e.querySelector('.hours-text').textContent} | ${[...e.querySelectorAll('.why li')].map((l) => l.textContent).join(' / ')}`));
      // Map: real tiles, one marker per spot, and an open detail for the selected spot.
      await page.waitForFunction(() => document.getElementById('map').dataset.tiles === 'loaded' && document.querySelectorAll('#map .leaflet-tile-loaded').length >= 4, null, { timeout: 20000 });
      const tiles = await page.locator('#map .leaflet-tile-loaded').count();
      await page.waitForTimeout(600);
      await logShot(page, `${size.name}-first`, false);
      if (size.full) await logShot(page, `${size.name}-full`, true);
      const markers = await page.locator('#map .leaflet-marker-icon.mk').count();
      check(markers === E.SPOTS.length, `${size.name} map shows ${markers} markers`);
      check(await page.locator('#map .leaflet-control-attribution').count() === 1, `${size.name} map attribution`);
      const openRows = await page.locator('#spots button.row[aria-expanded="true"]').count();
      check(openRows === 1, `${size.name} ${openRows} rows open on load`);
      const firstSel = await page.locator('#spots .spot.selected').getAttribute('data-id');
      // Photo with credit: open Spencer (it has one) and check the image really loads.
      await page.locator('#spot-spencer button.row').click();
      if (!(await page.locator('#d-spencer').isVisible())) await page.locator('#spot-spencer button.row').click();
      await page.waitForFunction(() => { const i = document.querySelector('#d-spencer .photo img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 });
      check(/Wikimedia Commons/.test(await page.locator('#d-spencer .photo figcaption').textContent()), `${size.name} photo credit`);
      await page.locator(`#spot-${firstSel} button.row`).click();
      if (!(await page.locator(`#d-${firstSel}`).isVisible())) await page.locator(`#spot-${firstSel} button.row`).click();
      // A -> B -> A: open another spot from the list, then the first again from the keyboard.
      const other = E.SPOTS.find((s) => s.id !== firstSel).id;
      await page.locator(`#spot-${other} button.row`).click();
      check((await page.locator('#spots .spot.selected').getAttribute('data-id')) === other, `${size.name} select B`);
      check((await page.locator(`#d-${other}`).isVisible()), `${size.name} B detail open`);
      check(!(await page.locator(`#d-${firstSel}`).isVisible()), `${size.name} A detail closed`);
      check(await page.locator(`#spot-${other} button.row`).evaluate((b) => b === document.activeElement), `${size.name} focus kept on B`);
      await page.locator(`#spot-${firstSel} button.row`).focus();
      await page.keyboard.press('Enter');
      check((await page.locator('#spots .spot.selected').getAttribute('data-id')) === firstSel, `${size.name} back to A by keyboard`);
      check((await page.locator(`#d-${firstSel}`).isVisible()), `${size.name} A detail open again`);
      // Selecting from the map opens that spot in the list.
      const target = E.SPOTS.filter((s) => s.id !== firstSel && s.id !== other).pop().id;
      await page.locator('#map').scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      const box = await page.locator(`#map .mk-${target}`).boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(300);
      const fromMap = await page.locator('#spots .spot.selected').getAttribute('data-id');
      check(fromMap === target && (await page.locator(`#d-${target}`).isVisible()), `${size.name} map click on ${target} selected ${fromMap}`);
      // Keyboard on the map: focus a pin and press Enter.
      const kTarget = E.SPOTS.find((x) => x.id !== fromMap).id;
      await page.locator(`#map .mk-${kTarget}`).focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      check((await page.locator('#spots .spot.selected').getAttribute('data-id')) === kTarget, `${size.name} map pin by keyboard`);
      // Answer button opens the pick; the week strip switches the day and keeps the spot.
      await page.locator(`#spot-${firstSel} button.row`).click();
      await page.evaluate(() => window.scrollTo(0, 0));
      check(await page.locator('#answer-go').isVisible(), `${size.name} answer action shown`);
      const goId = await page.locator('#answer-go').getAttribute('data-id');
      await page.locator('#answer-go').click();
      check((await page.locator('#spots .spot.selected').getAttribute('data-id')) === goId && await page.locator(`#d-${goId}`).isVisible(), `${size.name} answer opens ${goId}`);
      const wkBtn = page.locator(`#d-${goId} button.wk`).nth(2);
      const wkDay = await wkBtn.getAttribute('data-ymd');
      await wkBtn.click();
      check((await page.locator(`#days [data-ymd="${wkDay}"]`).getAttribute('aria-pressed')) === 'true' && (await page.locator('#spots .spot.selected').getAttribute('data-id')) === goId, `${size.name} week strip day`);
      await page.locator('#days [data-ymd]').first().click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(out, `${size.name}-today.png`), fullPage: true });

      // Tomorrow
      await page.locator('#days [data-ymd]').nth(1).click();
      check((await page.locator('#days [data-ymd]').nth(1).getAttribute('aria-pressed')) === 'true', `${size.name} tomorrow selected`);
      const tomorrow = (await page.locator('#answer-value').textContent()).trim();
      // Where you stay: the answer names the nearest calm spot and the link carries the base.
      await page.locator('#base').selectOption('kona');
      const nearSub = (await page.locator('#answer-sub').textContent()).trim();
      const good = await page.locator('#spots .spot.v-go, #spots .spot.v-go_early').count();
      if (good) check(/^Nearest calm spot to Kailua-Kona/.test(nearSub), `${size.name} nearest calm answer: ${nearSub}`);
      check(/from=kona/.test(page.url()), `${size.name} URL keeps the base`);
      check(!/on Tomorrow|on Today/.test(nearSub), `${size.name} answer wording: ${nearSub}`);
      if (size.full) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await logShot(page, `${size.name}-base-top`, false);
        await page.locator('#spots .spot.selected').scrollIntoViewIfNeeded();
        await page.waitForTimeout(800);
        await logShot(page, `${size.name}-base-spot`, false);
      }
      check(await page.locator('.base-pin').count() === 1, `${size.name} base marker on the map`);
      check(/miles? away|under a mile away/.test(await page.locator('#spots .spot .area').first().textContent()), `${size.name} rows show distance`);
      check(await page.locator('#spots .spot .detail:not([hidden]) button.share').count() === 1, `${size.name} share button in the open spot`);
      await page.locator('#base').selectOption('');
      // Beginners
      await page.locator('[data-skill="beginner"]').click();
      const bc = await page.locator('#spots .spot').count();
      check(bc === beginners, `${size.name} beginner filter shows ${bc}, expected ${beginners}`);
      // A browser fetch to raw.githubusercontent.com works cross-origin.
      const rawOk = await page.evaluate(async (u) => { try { const r = await fetch(u, { cache: 'no-cache' }); return r.ok; } catch { return false; } }, RAW_PROBE);
      report.sizes.push({ size: size.name, answer, sub: answerSub, nearSub, tiles, markers, tomorrow, liveAlerts: /checked live just now/.test(sources), rawGithubCors: rawOk, verdicts });
      await ctx.close();
    }
    // A shared link opens on its day, spot and base.
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await page.route(/googlesyndication|googletagmanager|_vercel\/insights/, (r) => r.abort());
      await page.route(DATA_URL, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: reading }));
      const day = await (async () => { const d = new Date(Date.now() - 10 * 3600000 + 86400000); return d.toISOString().slice(0, 10); })();
      await page.goto(`${url}?day=${day}&spot=kahaluu&from=keauhou`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelectorAll('#spots .spot[data-id]').length > 0, null, { timeout: 15000 });
      check((await page.locator(`#days [data-ymd="${day}"]`).getAttribute('aria-pressed')) === 'true', `shared link day ${day}`);
      check((await page.locator('#spots .spot.selected').getAttribute('data-id')) === 'kahaluu', 'shared link spot');
      check(await page.locator('#d-kahaluu').isVisible(), 'shared link opens the spot');
      check((await page.locator('#base').inputValue()) === 'keauhou', 'shared link base');
      report.sharedLink = `day ${day}, Kahaluʻu open, Keauhou selected`;
      await ctx.close();
    }
    // No JavaScript: the twelve spots, their notes and official links are still on the page.
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
      const page = await ctx.newPage();
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      const n = await page.locator('#spots article.spot[id^="static-"]').count();
      check(n === E.SPOTS.length, `no-JS shows ${n} spots`);
      report.noJs = `${n} spots with notes and links`;
      await ctx.close();
    }
    // Missing data: the page says so instead of guessing.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.route(/googlesyndication|googletagmanager|_vercel\/insights/, (r) => r.abort());
    await page.route(DATA_URL, (r) => r.fulfill({ status: 404, body: 'Not found' }));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => /No call yet/.test(document.getElementById('answer-value').textContent), null, { timeout: 15000 });
    report.missingData = 'No call yet shown';
    await ctx.close();
    check(report.errors.length === 0, 'browser errors: ' + report.errors.join(' | '));
    check(report.sizes.every((s) => s.liveAlerts), 'live NWS alerts did not load in the browser');
    check(report.sizes.every((s) => s.rawGithubCors), 'raw.githubusercontent.com fetch failed in the browser');
    console.log(JSON.stringify(report, null, 1));
  } catch (e) {
    console.log(JSON.stringify(report, null, 1));
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})();
