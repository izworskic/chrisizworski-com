const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const read = file => readFileSync(file, 'utf8');
const build = async (html, route = '/') => (await import('../lib/site-navigation.mjs')).addSiteNavigation(html, route);
const page = content => '<html><head></head><body>' + content + '<main id="main">Forecast</main></body></html>';

test('one shared navigation, stable first row, original destinations and page content', async () => {
  for (const path of ['', 'tools', 'guides', 'michigan-snow-totals', 'soo-locks', 'great-lakes-freighter-tracking',
    'michigan-ski-hills', 'northern-lights-michigan', 'milwaukee-freighter-watch', 'great-lakes-beaches', 'freighters', 'welland-canal', 'saginaw-river-ship-watch']) {
    const route = path ? '/' + path + '/' : '/';
    const before = read('public' + route + 'index.html').replaceAll('href="/about/"', 'href="/chris-izworski/"');
    const after = await build(before, route);
    assert.equal(after.match(/id="ci-nav"/g)?.length, 1, route);
    assert.equal(await build(after, route), after, route);
    assert.match(after, /id="ci-nav"[^]*?Chris Izworski[^]*?>Tools<\/a>[^]*?>Guides<\/a>[^]*?<summary>Menu/);
    assert.equal(after.slice(after.indexOf('<main')), before.slice(before.indexOf('<main')), route);
    for (const [, href] of before.matchAll(/<a\b[^>]*?\shref="([^"]+)"/gi)) assert.ok(after.includes('href="' + href + '"'), route + href);
    if (path === 'tools') assert.match(after, /href="\/tools\/"[^>]*aria-current="page"/);
    if (!path) assert.match(after, /data-track-tool="all-tools" data-placement="home-nav"/);
  }
});

test('the built homepage exposes the six section links once each outside the menu', async () => {
  const html = await build(read('public/index.html'));
  const header = html.match(/<header id="ci-nav"[^]*?<\/header>/)[0];
  const visible = header.replace(/<details>[^]*?<\/details>/, '');
  const sitemap = read('public/sitemap.xml');
  for (const [route, label] of [
    ['/tools/', 'Tools'], ['/guides/', 'Guides'], ['/start-here/', 'Start Here'],
    ['/chris-izworski/', 'About Chris'], ['/chris-izworski-photos/', 'Photos'], ['/timeline/', 'Timeline']
  ]) {
    assert.equal(header.split('href="' + route + '"').length - 1, 1, route);
    assert.ok(visible.match(/<a\b[^>]*>[^<]*<\/a>/g).some(a =>
      a.includes('href="' + route + '"') && a.endsWith('>' + label + '</a>')), label);
    const target = read('public' + route + 'index.html');
    const url = 'https://chrisizworski.com' + route;
    assert.ok(target.includes('<link rel="canonical" href="' + url + '"'), route);
    assert.doesNotMatch(target, /<meta[^>]*name="(?:robots|googlebot)"[^>]*noindex/i);
    assert.ok(sitemap.includes('<loc>' + url + '</loc>'), route);
  }
  const directory = await build(read('public/tools/index.html'), '/tools/');
  const menu = directory.match(/<details><summary>Menu[^]*?<\/details>/)[0];
  assert.ok(menu.includes('href="/start-here/"') && menu.includes('href="/chris-izworski/"'));
});

test('new pages can opt in with local shortcuts, keeping keyboard skip order', async () => {
  const skip = '<a class="skip" href="#main">Skip</a>';
  const link = '<a href="#lake" data-track-tool="lake">Lake map</a>';
  const html = await build(page(skip + '<header data-site-navigation>' + link + '</header>'));
  assert.ok(html.indexOf(skip) < html.indexOf('id="ci-nav"'));
  assert.ok(html.includes(link));
  assert.ok(html.includes('<details>'));
});

test('leave garden shortcuts, custom controls, embeds and mirrored products alone', async () => {
  const brand = '<a href="/">Chris Izworski</a>';
  for (const html of [page('<header>' + brand + '<button>Find me</button></header>'),
    page('<header>' + brand + '<h1>Title</h1></header>'), page('<main><header>' + brand + '</header></main>'),
    page('<script>const sample = `<header>' + brand + '</header>`</script>'),
    page('<header>' + brand + '<span id="status"></span></header>'),
    read('public/michigan-gardening/index.html'), read('public/seed-starting-guide/index.html')]) {
    assert.equal(await build(html), html);
  }
  const simple = page('<header class="mast">' + brand + '</header>');
  for (const path of ['/synced-national-tools/foo/', '/national-tools/foo/', '/isle-royale/']) {
    assert.equal(await build(simple, path), simple);
  }
});

test('homepage groups the profile links separately and preserves all six shortcuts when built', async () => {
  const html = read('public/index.html');
  const sections = html.match(/<nav class="hm-primary-nav"[^>]*>([^]*?)<\/nav>\s*<nav class="hm-primary-nav hm-profile-nav"[^>]*>([^]*?)<\/nav>/);
  assert.ok(sections);
  const paths = nav => [...nav.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(paths(sections[1]), ['/', '/tools/', '/national-tools/', '/michigan-gardening/', '/guides/']);
  assert.deepEqual(paths(sections[2]), ['/start-here/', '/chris-izworski/', '/chris-izworski-photos/', '/timeline/', '/press/', '/media/', '/citations/']);
  const singleRow = html.replace(sections[0], '<nav class="hm-primary-nav">' + sections[1] + sections[2] + '</nav>');
  assert.equal(await build(html), await build(singleRow));
  const interactive = html.replace(sections[2], sections[2] + '<button>More</button>');
  assert.equal(await build(interactive), interactive);
  assert.equal(await build(html, '/tools/'), html);
});
