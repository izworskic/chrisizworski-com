// Test only the branch files, without third-party services, ads or tracking.
const { chromium } = require('playwright');
const { mkdirSync, existsSync, statSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../public');
const out = path.resolve('artifacts/garden-photos');
const origin = 'https://chrisizworski.com';
const album = '/chris-izworski-photos/';
mkdirSync(out, { recursive: true });

async function verify(browser, width, js = true) {
  const page = await browser.newPage({ viewport: { width, height: 850 }, javaScriptEnabled: js });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = path.join(root, url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
    if (url.origin !== origin || !file.startsWith(root + path.sep) ||
        !existsSync(file) || !statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ path: file });
  });
  const open = async route => {
    await page.goto(origin + route);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      route + ' horizontal overflow at ' + width);
  };
  const capture = label => page.screenshot({ path: path.join(out, label + '-' + width + '.jpg') });
  await open(album);
  await page.locator('.cover img').evaluate(im => im.decode());
  await capture(js ? 'cover' : 'plain');
  const links = page.locator('a.original');
  assert.ok(await links.count() >= 158);
  if (!js) {
    const href = await links.first().getAttribute('href');
    await links.first().click();
    await page.waitForURL(origin + href);
    await page.locator('img').evaluate(im => im.decode());
    await page.close();
    return;
  }
  for (const slug of ['flowers', 'tomatoes', 'saginaw-bay', 'garden', 'seed-saving']) {
    await page.locator('#collections a[href="#' + slug + '"]').click();
    assert.equal(new URL(page.url()).hash, '#' + slug);
    const first = page.locator('#' + slug + ' .original').first();
    await first.focus();
    await page.keyboard.press('Enter');
    const photo = page.locator('dialog[open] img');
    await photo.evaluate(im => im.decode());
    const src = await first.getAttribute('href');
    assert.equal(await photo.getAttribute('src'), src);
    if (slug === 'flowers') await capture('viewer');
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await photo.getAttribute('src'), src);
    await page.getByRole('button', { name: /Previous/ }).click();
    assert.equal(await photo.getAttribute('src'), src);
    await page.keyboard.press('Escape');
    assert.ok(await first.evaluate(a => a === document.activeElement));
  }
  await page.locator('.print img').evaluateAll(async imgs => {
    for (let start = 0; start < imgs.length; start += 8) {
      await Promise.all(imgs.slice(start, start + 8).map(async im => {
        im.loading = 'eager';
        await im.decode();
        if (im.naturalWidth !== Number(im.getAttribute('width')) ||
            im.naturalHeight !== Number(im.getAttribute('height'))) throw new Error(im.src);
      }));
    }
  });
  for (const [route, label, selector] of [
    ['/chris-izworski/', 'bio', '.fv-portrait'], ['/', 'home', '.fv-home'],
    ['/chris-izworski-freighter-view-farms/', 'farm', '.fv-prints'],
    ['/chris-izworski-works/', 'works', '.fv-work']
  ]) {
    await open(route);
    const feature = page.locator(selector);
    await feature.scrollIntoViewIfNeeded();
    await feature.locator('img').evaluateAll(ims => Promise.all(ims.map(im => im.decode())));
    await capture(label);
    await feature.locator('a').first().click();
    await page.waitForURL(url => url.pathname === album);
    await page.locator('#farm-album').waitFor();
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Passed original images, viewer, navigation and layout at ' + width);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [390, 1280, 320, 768, 360]) await verify(browser, width);
    await verify(browser, 390, false);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
