'use strict';
// Runs in the isolated, network-blocked seasonal discovery browser fixture.
const assert = require('node:assert/strict');

module.exports = async function verifyDirectory(page, base) {
  const field = page.locator('#tool-search');
  const topic = page.locator('#tool-topic');
  const best = page.locator('.hub-search-top a').first();
  const cards = page.locator('.tool-card');
  const count = await cards.count();
  const search = async (q, href) => {
    await field.fill(q);
    assert.equal(await best.getAttribute('href'), href, q);
    assert.equal(await page.locator('[data-seasonal-discovery]').isVisible(), false);
  };
  assert.ok((await field.boundingBox()).y < 250);
  assert.equal(await page.locator('[data-directory-count]').textContent(), String(count));
  assert.equal(await page.locator('.tool-card .tool-title a[href="/manistee-river-map/"]').count(), 1);
  const month = page.locator('[data-season-month]');
  const current = await month.inputValue();
  const plan = page.locator('[data-edition-calendar] .outing-options');
  await month.selectOption(current === '1' ? '2' : '1');
  assert.match(await plan.innerText(), /What fell/);
  await month.selectOption(current === '7' ? '8' : '7');
  assert.match(await plan.innerText(), /Beach reports/);
  assert.doesNotMatch(await plan.innerText(), /What fell/);
  assert.equal(await page.locator('[data-edition-today]').isVisible(), false);
  await page.locator('[data-season-reset]').click();
  await page.locator('[data-edition-today]').waitFor();

  await search('snow', '/michigan-snow-totals/');
  await field.press('ArrowDown');
  assert.ok(await best.evaluate(a => document.activeElement === a));
  await best.press('ArrowUp');
  assert.ok(await field.evaluate(el => document.activeElement === el));
  await search('meteor shower', '/national-tools/meteor-shower/');
  await search('XC ski', '/michigan-cross-country-skiing/');
  await search('White Christmas', '/white-christmas-michigan/');
  await search('Bay City ships', '/saginaw-river-ship-watch/');
  await search('snow depth', '/michigan-snow-depth/');
  await search('Saginaw Bay ice', '/michigan-ice/regions/saginaw-bay.html#bay-report');
  await search('next storm', '/snow-storm-timeline/');
  await search('snow', '/michigan-snow-totals/');
  await topic.selectOption('ships');
  assert.equal(await best.count(), 0);
  await page.getByRole('button', { name: /hidden by a filter/ }).click();
  assert.equal(await best.getAttribute('href'), '/michigan-snow-totals/');
  await field.fill('zzxxqwe');
  assert.match(await page.locator('.hub-search-status').innerText(), /No tools/);
  await page.locator('#clear-filters').click();
  await topic.selectOption('season');
  assert.ok(await page.locator('[data-tool-id="michigan-adventure-finder"]').isVisible());
  await topic.selectOption('garden');
  assert.equal(await page.locator('#road-tolls-group').isVisible(), false);
  assert.ok(await page.locator('#activity-routes a[href="/michigan-gardening/"]').isVisible());
  await topic.selectOption('trails');
  assert.deepEqual((await page.locator('.tool-card:visible').evaluateAll(nodes =>
    nodes.map(c => c.dataset.toolId))).sort(), ['michigan-ski-hills', 'snowmobile', 'xc-planning']);
  await page.locator('#clear-filters').click();
  await page.locator('.browse-index').click();
  await page.locator('#expand-groups').click();
  assert.equal(await page.locator('.tool-card:visible').count(), count);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.locator('.cluster-nav a[href="#nature-tools"]').click();
  await page.locator('.to-search').click();
  assert.ok(await field.evaluate(el => el === document.activeElement), 'Search jump should accept typing immediately');

  const key = 'ciz:starred-tools:v1';
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify([
    'manistee-river-map', 'manistee-field-map', 'saved-on-another-page'
  ])), key);
  await page.goto(base + "/tools/#trip-planners");
  await page.reload(); // A fragment-only navigation can keep the existing document.
  assert.ok(await page.locator('#trip-planners-group details').evaluate(d => d.open));
  assert.equal(await page.locator('[data-stars-list] a').count(), 1);
  await page.locator('.starred-tools__remove').click();
  assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key), ['saved-on-another-page']);
  await page.goto(base + '/tools/?topic=trails&q=xc');
  assert.equal(await best.getAttribute('href'), '/michigan-cross-country-skiing/');
  assert.equal(await topic.inputValue(), 'trails');
  await page.locator('[data-tool-id="xc-planning"] .tool-star').click();
  assert.equal(await page.locator('[data-tool-stars]').isVisible(), false);
  await page.locator('#saved-toggle').click();
  assert.equal(await page.locator('[data-stars-list] a').getAttribute('href'), '/michigan-cross-country-skiing/');
  await page.reload();
  assert.equal(await page.locator('[data-tool-id="xc-planning"] .tool-star').getAttribute('aria-pressed'), 'true');
  await page.evaluate(key => localStorage.removeItem(key), key);
  const tab = await page.context().newPage();
  try { await verifyEdition(tab, base); } finally { await tab.close(); }
};

// Reuse the homepage's public inputs, with a fixed Michigan clock and no network.
async function verifyEdition(tab, base) {
  const morning = '2026-12-17T12:58:00Z';
  const menu = { slot: '2026-12-17-morning', picks: ['holiday', 'snow', 'tomatoes', 'soo'] };
  const feeds = {
    'home-edition': menu,
    'tools-edition': { ...menu, more: ['snow-day-calculator', 'morel-report', 'snow-day-calculator', 'unknown'] },
    'michigan-snow-totals': { ok: true, generatedAt: morning, windows: { '24h': { reportCount: 3,
      largest: { measured: true, place: 'Example town', inches: 8, reportedAt: '2026-12-16T13:00:00Z' } } } },
    mackinac: { official: { available: true, title: 'Notice', level: 'closed', verification: {
      state: 'verified', checked_at: morning, fresh_until: '2026-12-17T12:59:00Z' } } }
  };
  await tab.route(base + '/api/**', route => {
    const data = feeds[new URL(route.request().url()).pathname.slice(5)];
    return data ? route.fulfill({ json: data }) : route.abort();
  });
  const advance = async date => {
    await tab.clock.setFixedTime(new Date(date));
    await tab.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  };
  const today = tab.locator('[data-edition-today]');
  const lead = today.locator('.ship-feature');
  const topic = () => lead.getAttribute('data-edition-topic');
  const enter = async () => {
    await tab.goto(base + '/tools/');
    await today.locator('img').waitFor();
    assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  };
  await tab.clock.setFixedTime(new Date(morning));
  await enter();
  assert.equal(await topic(), 'bridge');
  assert.match(await lead.innerText(), /Mackinac Bridge closed/);
  assert.deepEqual(await today.locator('.edition-more a').evaluateAll(as => as.map(a => a.getAttribute('href'))),
    ['/snow-day-calculator/']);
  await advance('2026-12-17T12:59:00Z');
  assert.equal(await topic(), 'snow');
  assert.match(await lead.innerText(), /8 inches of snow/);
  assert.match(await lead.locator('img').getAttribute('src'), /snow-totals/);
  assert.deepEqual(await lead.locator('.tool-routes a').evaluateAll(as => as.map(a => a.getAttribute('href'))),
    ['/michigan-snow-totals/', '/michigan-snow-depth/', '/snow-storm-timeline/']);
  const held = lead.locator('.tool-routes a').first();
  await held.focus();
  await advance('2026-12-17T13:00:00Z');
  assert.doesNotMatch(await today.innerText(), /8 inches|Example town|Bridge closed/);
  assert.ok(await held.evaluate(a => a === document.activeElement && a.pathname === '/michigan-snow-totals/'));
  await tab.locator('#tool-search').focus();
  await today.locator('.ship-feature[data-edition-topic="holiday"]').waitFor();
  delete feeds['tools-edition'];
  await enter();
  assert.equal(await topic(), 'holiday', 'reuse the homepage endpoint if the wider menu is down');
  delete feeds['home-edition'];
  await enter();
  assert.equal(await topic(), 'ski', 'use the Michigan clock if both menus are down');
  await advance('2027-07-06T13:00:00Z');
  assert.equal(await topic(), 'beach');
  assert.equal(await tab.locator('[data-season-month]').inputValue(), '7');
  await tab.selectOption('[data-season-month]', '1');
  await advance('2027-08-01T04:00:00Z');
  assert.equal(await tab.locator('[data-season-month]').inputValue(), '1');
  assert.equal(await today.isVisible(), false);
  await tab.locator('[data-season-reset]').click();
  assert.equal(await tab.locator('[data-season-month]').inputValue(), '8');
  await today.waitFor();
}
