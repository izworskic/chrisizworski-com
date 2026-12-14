#!/usr/bin/env node
'use strict';
// Kīlauea Live, next-episode section: phone and desktop render with the USGS update stubbed from
// tests/fixtures/kilauea/hvo-2026-12-13.json, the engine served from CORE_ASSETS, and a fixed clock of
// Dec 14, 2026, 1 a.m. HST. The page's own /api/kilauea-live call gets a 503, which the page already handles.
// Also checks vercel.json sends the old Episode Watch address here. No live calls leave the runner.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../public');
const CORE = path.resolve(process.env.CORE_ASSETS || '');
const out = path.resolve(__dirname, '../artifacts/kilauea-next-episode');
fs.mkdirSync(out, { recursive: true });
const HVO = JSON.parse(fs.readFileSync(path.join(__dirname, '../tests/fixtures/kilauea/hvo-2026-12-13.json'), 'utf8'));
const NOW = Date.parse('2026-12-14T11:00:00Z');
const failures = [];
const need = (ok, what) => { if (!ok) { failures.push(what); console.log('FAIL', what); } };
const shot = (name, buf) => { fs.writeFileSync(path.join(out, name + '.jpg'), buf); console.log(`SHOT ${name} ${buf.toString('base64')}`); };
const server = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://localhost').pathname;
  const file = p === '/national-tools/kilauea-live/' ? path.join(root, 'synced-national-tools/kilauea-live/index.html') : path.resolve(root, '.' + p);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  const data = await fs.promises.readFile(file).catch(() => null);
  if (!data) { res.writeHead(p.startsWith('/api/') ? 503 : 404, { 'content-type': 'application/json' }); res.end('{"ok":false}'); return; }
  res.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); res.end(data);
});
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
async function open(browser, d, { down = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: 1, timezoneId: 'America/New_York' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: NOW });
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    if (u.hostname === 'national-outdoor-core.vercel.app' && u.pathname.startsWith('/assets/')) {
      const f = path.join(CORE, path.basename(u.pathname));
      return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: '' });
    }
    if (down && /usgs\.gov/.test(u.hostname)) return route.fulfill({ status: 503, body: 'down' });
    if (/getMonitoredVolcanoes/.test(u.pathname)) return json(route, HVO.list);
    if (/hans-public\/api\/notice\/fixture/.test(u.href)) return json(route, HVO.notice);
    return route.fulfill({ status: 204, body: '' });
  });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  return { ctx, page, errors };
}
let url;
async function main() {
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, '../vercel.json'), 'utf8'));
  for (const src of ['/national-tools/kilauea-episode-watch', '/national-tools/kilauea-episode-watch/']) {
    const r = (v.redirects || []).filter((x) => x.source === src);
    need(r.length === 1 && r[0].destination === '/national-tools/kilauea-live/' && r[0].permanent === true, `redirect for ${src}`);
    need(!(v.rewrites || []).some((x) => x.source === src), `no rewrite left for ${src}`);
  }
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = 'http://127.0.0.1:' + server.address().port + '/national-tools/kilauea-live/';
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const report = [];
  try {
    for (const d of [{ name: 'phone', width: 390, height: 844 }, { name: 'desktop', width: 1366, height: 900 }]) {
      const { ctx, page, errors } = await open(browser, d);
      await page.waitForFunction(() => !/Reading/.test(document.querySelector('#neHead')?.textContent || ''), null, { timeout: 30000 });
      await page.waitForTimeout(500);
      await page.locator('#next-episode').scrollIntoViewIfNeeded();
      shot(`${d.name}-next-episode`, await page.locator('#next-episode').screenshot({ type: 'jpeg', quality: 70 }));
      await page.evaluate(() => window.scrollTo(0, 0));
      shot(`${d.name}-first-screen`, await page.screenshot({ type: 'jpeg', quality: 60 }));
      const row = { name: d.name, head: await page.locator('#neHead').innerText() };
      need(/episode 58/.test(row.head) && /Dec 13/.test(row.head), `${d.name}: headline names episode 58 and the USGS window (${row.head})`);
      row.note = await page.locator('#neCalNote').innerText();
      need(/day 2 of 3/.test(row.note), `${d.name}: today is day 2 of 3 (${row.note})`);
      need(await page.locator('.ne-day.win').count() === 3 && await page.locator('.ne-day.today').count() === 1, `${d.name}: three window days, one today`);
      row.since = await page.locator('#neSince').innerText();
      need(/^20 days$/.test(row.since), `${d.name}: days since episode 57 (${row.since})`);
      need(/^\d+$/.test(await page.locator('#neCount').innerText()), `${d.name}: episode count`);
      need(await page.locator('#neTimeline svg circle').count() >= 18, `${d.name}: timeline draws every episode`);
      row.chance = await page.locator('#neChance').innerText();
      need(/^In the 2026 record, \d+% of 7-day stretches/.test(row.chance), `${d.name}: trip answer for the default week (${row.chance})`);
      await page.locator('#neTo').fill('2026-12-27'); await page.locator('#neTo').dispatchEvent('change');
      need(/14-day/.test(await page.locator('#neChance').innerText()), `${d.name}: trip dates update the answer`);
      await page.locator('#neTo').fill('2027-03-13'); await page.locator('#neTo').dispatchEvent('change');
      need(/60 days or fewer/.test(await page.locator('#neChance').innerText()) && !(await page.locator('#neChanceUsgs').innerText()), `${d.name}: trips over 60 days are explained, not cut`);
      need(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${d.name}: no sideways scroll`);
      const own = errors.filter((e) => /next|episode|KilaueaEngine|neHead/i.test(e));
      need(own.length === 0, `${d.name}: no errors from the new section (${own.join('; ')})`);
      report.push(row);
      await ctx.close();
    }
    const { ctx, page } = await open(browser, { width: 390, height: 844 }, { down: true });
    await page.waitForFunction(() => !/Reading/.test(document.querySelector('#neHead')?.textContent || ''), null, { timeout: 30000 });
    need(!(await page.locator('#neError').isHidden()), 'outage: error line shown');
    need(/could not be read/.test(await page.locator('#neHead').innerText()), 'outage: headline says the update could not be read');
    need(/could not be read/.test(await page.locator('#neChanceUsgs').innerText()), 'outage: trip answer does not claim the USGS published no window');
    shot('phone-outage', await page.locator('#next-episode').screenshot({ type: 'jpeg', quality: 65 }));
    await ctx.close();
  } finally { await browser.close(); server.close(); }
  console.log('REPORT ' + JSON.stringify({ report, failures }));
  if (failures.length) process.exit(1);
}
main().catch((e) => { console.error(e); process.exit(1); });
