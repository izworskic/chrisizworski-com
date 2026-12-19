#!/usr/bin/env node
'use strict';
// Run with Playwright and Chromium (optional CHROME_PATH). No external requests.
// Delayed enhancement and unavailable sources; this is not a field measurement.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../public');
const origin = 'https://layout.invalid';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function intercept(route, addSiteNavigation) {
  const req = route.request();
  const url = new URL(req.url());
  if (url.origin !== origin) return route.abort();
  // Also let the lead photo fail after its reserved box has been painted.
  if (req.resourceType() === 'image' && ['/', '/tools/'].includes(new URL(req.frame().url()).pathname)) {
    await delay(180);
    return route.abort();
  }
  if (['fetch', 'xhr'].includes(req.resourceType())) {
    await delay(450);
    return route.fulfill({ status: 503, json: {} });
  }
  // Exercise the inaccessible-map recovery, not just the tile happy path.
  if (url.pathname.includes('leaflet') && req.frame().url().startsWith(origin + '/great-lakes-buoys/')) {
    return route.abort();
  }
  const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(root + path.sep)) return route.abort();
  if (req.resourceType() === 'script') await delay(350);
  if (req.resourceType() === 'document' && req.isNavigationRequest() && !req.frame().parentFrame()) {
    const html = addSiteNavigation(await readFile(file, 'utf8'), url.pathname);
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
  }
  return route.fulfill({ path: file }).catch(() => route.abort());
}

async function adInToolbar(toolbar, expected) {
  const position = () => toolbar.evaluate(el => getComputedStyle(el).position);
  const original = await position();
  assert.equal(original, expected);
  // Inert fixture only. Never call an ad network, click a unit or modify a real slot.
  await toolbar.evaluate(el => {
    const unit = document.createElement('div');
    unit.className = 'google-auto-placed';
    unit.style.cssText = 'width:300px;height:250px;flex:none;background:#ccc';
    unit.textContent = 'Layout fixture';
    el.append(unit);
  });
  assert.notEqual(await position(), 'sticky');
  const unit = toolbar.locator('.google-auto-placed');
  await unit.scrollIntoViewIfNeeded();
  assert.equal((await unit.boundingBox()).height, 250);
  assert.ok(await unit.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth &&
      document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
  }), 'placement must remain visible');
  await toolbar.locator('a').first().click({ trial: true });
  await unit.evaluate(el => el.remove());
  assert.equal(await position(), original);
}

async function stationList(page) {
  const buttons = page.locator('#buoyMap .map-alternatives button');
  await buttons.first().waitFor();
  assert.equal(await buttons.count(), (await page.locator('#mapStationPicker option').count()) - 1);
  const first = buttons.first();
  const id = await first.getAttribute('data-station');
  await first.focus();
  await page.evaluate(() => window.init());
  assert.equal(await page.evaluate(() => document.activeElement.dataset.station), id);
  await first.press('Enter');
  assert.equal(await page.locator('#mapStationPicker').inputValue(), id);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'mapStationTitle');
  assert.match(await page.locator('#liveStatus').innerText(), /saved snapshot/i);
}

async function testPage(browser, addSiteNavigation, pathname, width) {
  const page = await browser.newPage({
    viewport: { width, height: width < 600 ? 844 : 900 },
    reducedMotion: 'reduce', serviceWorkers: 'block', timezoneId: 'America/Detroit'
  });
  page.setDefaultTimeout(6000);
  try {
    await page.route('**/*', route => intercept(route, addSiteNavigation));
    await page.addInitScript(() => {
      let start = -Infinity, last = -Infinity, sum = 0;
      window.peakShift = 0;
      new PerformanceObserver(list => {
        for (const event of list.getEntries()) {
          if (event.hadRecentInput) continue;
          const time = event.startTime;
          if (time - last >= 1000 || time - start >= 5000) {
            start = time;
            sum = 0;
          }
          last = time;
          sum += event.value;
          window.peakShift = Math.max(window.peakShift, sum);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(origin + pathname, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);
    await delay(1200);
    const { cls, overflow } = await page.evaluate(() => ({
      cls: window.peakShift, overflow: document.documentElement.scrollWidth - innerWidth
    }));
    console.log(pathname, width, cls.toFixed(4));
    assert.equal(overflow, 0, pathname + ' horizontal overflow');
    assert.ok(cls <= 0.1, pathname + ' shifted during loading');
    if (pathname === '/great-lakes-buoys/') await stationList(page);
    if (pathname === '/tools/') {
      await page.locator('#finder input').first().waitFor();
      await adInToolbar(page.locator('.cluster-nav'), width <= 720 ? 'sticky' : 'static');
      // The build replaces some legacy headers. Exercise the shared style too.
      await page.evaluate(() => {
        const header = document.createElement('header');
        header.className = 'hm-masthead';
        header.innerHTML = '<a href="/">Home</a>';
        document.body.prepend(header);
      });
      await adInToolbar(page.locator('body > .hm-masthead').first(), width > 640 ? 'sticky' : 'relative');
    }
  } finally {
    await page.close();
  }
}

async function main() {
  const { addSiteNavigation } = await import('../lib/site-navigation.mjs');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const routes = ['/tools/', '/great-lakes-buoys/', '/welland-canal/', '/st-clair-river-ships/',
      '/soo-locks/', '/northern-lights-michigan/', '/great-lakes-freighter-tracking/', '/'];
    for (const pathname of routes) {
      await Promise.all([390, 1366].map(width => testPage(browser, addSiteNavigation, pathname, width)));
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
