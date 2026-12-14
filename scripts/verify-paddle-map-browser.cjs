#!/usr/bin/env node
'use strict';
/**
 * Michigan Paddling Map browser QA in Chromium at 360, 390, 768 and 1440 px.
 * Serves public/ locally; the page reads the published paddle data from the
 * paddle-sites-data branch and live USGS readings, as a visitor's browser does.
 * Checks the launch count, the filters, an Au Sable launch opened by link (river read
 * and float trips), a take-out tap, overflow and page errors. Prints small screenshots
 * to the log because artifact downloads are not reachable from every review environment.
 */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../public');
const out = path.resolve(__dirname, '../artifacts/paddle-map');
fs.mkdirSync(out, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png' };
const KEYSTONE = 'dnr:07d31072-1ec3-48b8-887e-ab2836e6e2ac'; // Keystone Landing, Au Sable River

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
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    for (const size of [{ name: 'phone360', width: 360, height: 740 }, { name: 'phone390', width: 390, height: 844, full: true }, { name: 'tablet768', width: 768, height: 1024 }, { name: 'desktop1440', width: 1440, height: 900, full: true }]) {
      const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height } });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => report.errors.push(`${size.name} pageerror: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error' && !/googlesyndication|googletagmanager|_vercel|ERR_FAILED|tile\.openstreetmap/.test(m.text())) report.errors.push(`${size.name} console: ${m.text()}`); });
      await page.route(/googlesyndication|googletagmanager|_vercel\/insights/, (r) => r.abort());

      // Overview
      const resp = await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 });
      check(resp?.status() === 200, `${size.name} page status`);
      await page.waitForFunction(() => /launches, [\d,]+ with float trips/.test(document.getElementById('answer-value').textContent), null, { timeout: 30000 });
      const answer = (await page.locator('#answer-value').textContent()).trim();
      const shown = (await page.locator('#count').textContent()).trim();
      check(Number(shown.replace(/\D/g, '')) >= 100, `${size.name} trips filter shows ${shown}`);
      await page.click('[data-filter="all"]');
      const all = Number((await page.locator('#count').textContent()).replace(/\D/g, ''));
      check(all >= 2000, `${size.name} all filter shows ${all}`);
      await page.click('[data-filter="trips"]');
      // Search by part of a river name; the results list must open a launch by keyboard.
      await page.fill('#q', 'Sable');
      await page.press('#q', 'Enter');
      await page.waitForFunction(() => document.querySelectorAll('#results .result').length > 1, null, { timeout: 10000 });
      const results = await page.locator('#results .result').count();
      await page.locator('#results .result').first().focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('#panel h2') && !/Tap a launch/.test(document.querySelector('#panel h2').textContent), null, { timeout: 15000 });
      check(results > 1, `${size.name} partial river search found ${results}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(overflow <= 1, `${size.name} horizontal overflow ${overflow}px`);
      await page.waitForTimeout(1500);
      await logShot(page, `${size.name}-overview`, false);

      // A launch opened by link: Keystone Landing on the Au Sable
      await page.goto(base + '?site=' + encodeURIComponent(KEYSTONE), { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForFunction(() => document.querySelectorAll('#panel .trip').length > 0, null, { timeout: 30000 });
      await page.waitForFunction(() => !/Reading the gauge/.test(document.getElementById('panel').textContent), null, { timeout: 30000 });
      const title = (await page.locator('#panel h2').textContent()).trim();
      check(/Keystone/.test(title), `${size.name} panel title ${title}`);
      const read = (await page.locator('#panel .read-band').textContent().catch(() => '')).trim();
      const trips = await page.$$eval('#panel .trip', (els) => els.map((e) => e.querySelector('.trip-name').textContent + ' ' + e.querySelector('.trip-miles').textContent + ' | ' + e.querySelector('.trip-time').textContent));
      check(trips.length >= 3, `${size.name} Keystone trips ${trips.length}`);
      await page.locator('#panel .trip-to').first().click();
      await page.waitForTimeout(800);
      const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(overflow2 <= 1, `${size.name} horizontal overflow with a launch open ${overflow2}px`);
      await logShot(page, `${size.name}-keystone`, false);
      if (size.full) await logShot(page, `${size.name}-keystone-full`, true);
      report.sizes.push({ size: size.name, answer, tripsFilter: shown, all, read, trips: trips.slice(0, 4) });
      check(!(await page.locator('#panel a[href*="/maps/dir/"]').count()), `${size.name} no turn-by-turn directions`);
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
