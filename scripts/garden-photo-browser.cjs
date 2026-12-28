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
    const overflow = await page.evaluate(() => {
      if (document.documentElement.scrollWidth <= innerWidth + 1) return null;
      return [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1)
        .slice(0, 8).map(el => [el.tagName, el.id, el.className, Math.ceil(el.getBoundingClientRect().right)]);
    });
    assert.equal(overflow, null, route + ' horizontal overflow at ' + width + ': ' + JSON.stringify(overflow));
  };
  const capture = label => page.screenshot({ path: path.join(out, label + '-' + width + '.jpg') });
  for (const role of ['911', 'prepared', 'prepared911']) {
    await open('/chris-izworski-' + role + '/');
    const portrait = page.locator('.portrait-lead img');
    assert.equal(await portrait.count(), 1);
    const layout = await portrait.evaluate(async im => {
      await im.decode();
      const rect = im.getBoundingClientRect();
      return [im.naturalWidth, im.naturalHeight, rect.width, rect.height, rect.top];
    });
    assert.deepEqual(layout.slice(0, 2), [1024, 1024]);
    assert.ok(layout[2] >= 130 && Math.abs(layout[2] - layout[3]) <= 1 && layout[4] < 640,
      role + ' portrait size or location at ' + width + 'px ' + JSON.stringify(layout));
    await capture(role + (js ? '' : '-plain'));
    if (role === 'prepared911') {
      await page.locator('a[href="#handoff-exercise"]').click();
      await page.locator('#handoff-exercise').waitFor();
      assert.equal(new URL(page.url()).hash, '#handoff-exercise');
    }
  }
  // The same photographs should be usable at the point where readers see the story.
  const stories = [
    'press', 'speaking', 'media', 'chris-izworski-biography', 'chris-izworski-emergency-management',
    'chris-izworski-apco', 'chris-izworski-michigan-911-committee', 'heirloom-variety-matchmaker',
    'great-lakes-buoys', 'great-lakes-birding', 'seed-starting-guide', 'heirloom-seed-saving-guide',
    'michigan-gardening',
    'companion-planting-zone-6a', 'zone-6a-planting-calendar', 'seed-saving-lab',
    'herbs-michigan', 'michigan-garden-pest-watch', 'heirloom-tomatoes-michigan'
  ];
  for (const slug of stories) {
    // Initializing the bed or city must not strand gallery readers at the controls.
    const fromAlbum = ['companion-planting-zone-6a', 'zone-6a-planting-calendar'].includes(slug);
    await open('/' + slug + '/' + (fromAlbum ? '#field-note' : ''));
    if (fromAlbum) {
      const location = new URL(page.url());
      assert.equal(location.hash, '#field-note', slug);
      if (js) assert.ok(location.searchParams.get(slug === 'zone-6a-planting-calendar' ? 'city' : 'bed'), slug);
      await page.waitForFunction(() => {
        const rect = document.getElementById('field-note').getBoundingClientRect();
        return rect.top < innerHeight && rect.bottom > 0;
      }, null, { timeout: 5000 });
    }
    const section = page.locator('.author-intro, #field-note, #carrot-harvest');
    assert.equal(await section.count(), 1, slug);
    assert.ok(await section.isVisible(), slug);
    if (slug === 'great-lakes-birding' && width === 320) {
      const tables = page.locator('.bird-table[tabindex="0"][aria-label] > table');
      assert.equal(await tables.count(), 6);
      assert.ok(await tables.evaluateAll(items => items.every(table => {
        const region = table.parentElement;
        region.scrollLeft = region.scrollWidth;
        return region.scrollLeft > 0 && region.getBoundingClientRect().right <= innerWidth;
      })), 'All columns should remain reachable within the bird table');
    }
    const photos = section.locator('figure img');
    assert.equal(await photos.count(), slug === 'michigan-gardening' ? 4 : 1, slug);
    for (const photo of await photos.all()) {
      await photo.scrollIntoViewIfNeeded();
      // Scrolling queues lazy loading. Wait for the actual image request before decoding.
      const dimensions = await photo.evaluate(async im => {
        if (!im.complete) await new Promise((resolve, reject) => {
          im.addEventListener('load', resolve, { once: true });
          im.addEventListener('error', () => reject(new Error(im.src)), { once: true });
          setTimeout(() => reject(new Error('Image did not load: ' + im.src)), 10000);
        });
        await im.decode();
        const rect = im.getBoundingClientRect();
        return im.parentElement.href === im.src && im.naturalWidth === Number(im.getAttribute('width')) &&
          im.naturalHeight === Number(im.getAttribute('height')) && rect.width >= 100 &&
          rect.left >= -1 && rect.right <= innerWidth + 1 &&
          Math.abs(rect.height - rect.width * im.naturalHeight / im.naturalWidth) < 2;
      });
      assert.ok(dimensions, slug + ' photo size, link or overflow at ' + width);
    }
    if (js && (width === 390 || width === 1280)) {
      await section.screenshot({ path: path.join(out, 'story-' + slug + '-' + width + '.jpg'), animations: 'disabled' });
    }
  }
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
  for (const slug of ['flowers', 'tomatoes', 'saginaw-bay', 'garden', 'seed-saving', 'kitchen']) {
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
  // The enlarged frame needs the same credit as the thumbnail, including after navigation.
  const study = page.locator('#studies a.original').first();
  await study.press('Enter');
  const enlargement = page.locator('dialog[open] p');
  const credits = await page.locator('#studies .art-credit').allTextContents();
  assert.equal(credits.length, 7);
  for (const credit of credits) {
    assert.ok((await enlargement.innerText()).endsWith(credit), credit);
    await page.keyboard.press('ArrowRight');
  }
  // Advancing past the last study wraps back to the first photograph.
  assert.equal(await page.locator('dialog[open] img').getAttribute('src'), await links.first().getAttribute('href'));
  assert.doesNotMatch(await enlargement.innerText(), /AI-generated|AI-assisted|Art direction/);
  await page.keyboard.press('Escape');
  // A native lazy image can have no current request until it enters the viewport.
  // Scroll through the actual grid, then check each response, decode and dimensions.
  const verifyImages = async locator => {
    assert.ok(await locator.count() > 0);
    await locator.evaluateAll(async imgs => {
      const probe = document.createElement('canvas');
      probe.width = probe.height = 12;
      const ctx = probe.getContext('2d', { willReadFrequently: true });
      for (const im of imgs) {
        if (!im.complete || !im.naturalWidth) {
          im.scrollIntoView({ block: 'center', behavior: 'instant' });
          await new Promise((resolve, reject) => {
            const fail = () => reject(new Error('Failed to load ' + im.src));
            const timeout = setTimeout(fail, 10000);
            const loaded = () => { clearTimeout(timeout); resolve(); };
            im.addEventListener('load', loaded, { once: true });
            im.addEventListener('error', fail, { once: true });
            if (im.complete && im.naturalWidth) loaded();
          });
        }
        // Read the actual rendered pixels. A background decode promise can be
        // discarded as a long grid scrolls, even if the loaded image is usable.
        ctx.clearRect(0, 0, 12, 12);
        ctx.drawImage(im, 0, 0, 12, 12);
        const pixels = ctx.getImageData(0, 0, 12, 12).data;
        if (!pixels.some((v, i) => i % 4 === 3 && v > 0)) throw new Error('Empty image ' + im.src);
        if (im.naturalWidth !== Number(im.getAttribute('width')) ||
            im.naturalHeight !== Number(im.getAttribute('height'))) throw new Error('Size mismatch ' + im.src);
      }
    });
  };
  await verifyImages(page.locator('.print img'));
  for (const [route, label, selector] of [
    ['/chris-izworski/', 'bio', '.fv-portrait'], ['/', 'home', '.fv-home'],
    ['/chris-izworski-freighter-view-farms/', 'farm', '.fv-prints'],
    ['/chris-izworski-works/', 'works', '.fv-work']
  ]) {
    await open(route);
    const feature = page.locator(selector);
    await feature.scrollIntoViewIfNeeded();
    await verifyImages(feature.locator('img'));
    await feature.scrollIntoViewIfNeeded();
    await capture(label);
    await feature.locator('a').first().click();
    await page.waitForURL(url => url.pathname === album);
    await page.locator('#farm-album').waitFor();
  }
  assert.deepEqual(errors, [], 'page errors ' + JSON.stringify(errors));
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
