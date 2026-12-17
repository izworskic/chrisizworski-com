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
  await page.selectOption('[data-season-month]', '1');
  assert.match(await page.locator('.outing-options').innerText(), /What fell/);
  await page.selectOption('[data-season-month]', '7');
  assert.match(await page.locator('.outing-options').innerText(), /Beach reports/);
  assert.doesNotMatch(await page.locator('.outing-options').innerText(), /What fell/);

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
};
