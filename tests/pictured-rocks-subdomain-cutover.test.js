const {canonicalResponse, assertIndexableRobots} = require('./helpers/pictured-rocks-response.cjs');
'use strict';

const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { stripTypeScriptTypes } = require('node:module');

const middleware = fs.readFileSync('middleware.ts', 'utf8');
const preview = fs.readFileSync('public/labs/pictured-rocks-planner/index.html', 'utf8');

async function loadMiddlewareModule() {
  const source = stripTypeScriptTypes(middleware);
  return import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
}

async function loadMiddleware() { return (await loadMiddlewareModule()).default; }

test('canonical Pictured Rocks hostname is the only host promoted by middleware', () => {
  assert.match(middleware, /PICTURED_ROCKS_HOST\s*=\s*'picturedrocks\.chrisizworski\.com'/);
  assert.match(middleware, /host\s*===\s*PICTURED_ROCKS_HOST/);
  assert.match(middleware, /url\.pathname\s*===\s*'\/'/);
  assert.match(middleware, /url\.pathname\s*===\s*'\/index\.html'/);
});

test('existing routing middleware includes root paths without dropping prior routes', () => {
  assert.match(middleware, /matcher:\s*\[/);
  assert.match(middleware, /['"]\/['"]/);
  assert.match(middleware, /['"]\/index\.html['"]/);
  assert.match(middleware, /national-tools\/grand-coulee/);
  assert.match(middleware, /national-tools\/platte-crane-live/);
  assert.match(middleware, /national-tools\/fort-madison-live/);
  assert.match(middleware, /national-tools\/niagara-rainbow/);
});

test('canonical shell serves the tested lab planner rather than a second implementation', () => {
  assert.match(middleware, /PICTURED_ROCKS_SOURCE\s*=\s*'\/labs\/pictured-rocks-planner\/'/);
  assert.match(middleware, /new URL\(PICTURED_ROCKS_SOURCE, request\.url\)/);
  assert.match(middleware, /servePicturedRocksCanonical\(request\)/);
});

test('lab preview remains noindex while canonical shell promotes only its response', async t => {
  assert.match(preview, /<meta name="robots" content="noindex,nofollow">/);
  assert.match(preview, /<link rel="canonical" href="https:\/\/picturedrocks\.chrisizworski\.com\/">/);
  assert.match(middleware, /noindexPattern/);
  assertIndexableRobots((await canonicalResponse(t)).html);
  assert.match(middleware, /X-Robots-Tag', 'index, follow, max-image-preview:large'/);
});

test('main-site flagship routes redirect off the Pictured Rocks hostname', async () => {
  const handler = await loadMiddleware();
  const response = await handler(new Request('https://picturedrocks.chrisizworski.com/mackinac-bridge-live/?source=test'));
  assert.equal(response.status, 308);
  assert.equal(response.headers.get('location'), 'https://chrisizworski.com/mackinac-bridge-live/?source=test');
});

test('duplicate toll URL redirects only on the Pictured Rocks host and preserves query', async () => {
  const mod = await loadMiddlewareModule();
  const alias = 'https://picturedrocks.chrisizworski.com';
  const owner = 'https://chrisizworski.com';
  const canonical = '/mackinac-bridge-tolls/';
  for (const path of ['/mackinac-bridge-tolls', canonical, canonical + 'index.html']) {
    assert.ok(mod.config.matcher.includes(path), path + ' must invoke middleware in production');
    for (const query of ['', '?source=legacy&check=a%2Fb']) {
      const response = await mod.default(new Request(alias + path + query));
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('location'), owner + canonical + query);
      assert.equal(await mod.default(new Request(owner + path + query)), undefined);
    }
    assert.equal(await mod.default(new Request('https://other.chrisizworski.com' + path)), undefined);
  }
  assert.equal(await mod.default(new Request(alias + canonical + 'other')), undefined);
});

test('Michigan White Christmas duplicate redirects only on the Pictured Rocks host', async () => {
  const mod = await loadMiddlewareModule();
  const alias = 'https://picturedrocks.chrisizworski.com';
  const owner = 'https://chrisizworski.com';
  const canonical = '/white-christmas-michigan/';
  for (const path of ['/white-christmas-michigan', canonical, canonical + 'index.html']) {
    assert.ok(mod.config.matcher.includes(path), path + ' must invoke middleware in production');
    for (const query of ['', '?source=legacy&check=a%2Fb']) {
      const response = await mod.default(new Request(alias + path + query));
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('location'), owner + canonical + query);
      assert.equal(await mod.default(new Request(owner + path + query)), undefined);
      assert.equal(await mod.default(new Request('https://other.chrisizworski.com' + path + query)), undefined);
    }
  }
  for (const path of [canonical + 'other', '/michigan-white-christmas-escapes/']) {
    assert.equal(await mod.default(new Request(alias + path)), undefined);
  }
  for (const path of ['/national-tools/white-christmas/?q=48706', '/national-tools/white-christmas/forecast/']) {
    const response = await mod.default(new Request(alias + path));
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), owner + path);
    assert.equal(await mod.default(new Request(owner + path)), undefined);
  }
});

test('seven confirmed winter pilot aliases redirect on Pictured Rocks and preserve query', async () => {
  const mod = await loadMiddlewareModule();
  const alias = 'https://picturedrocks.chrisizworski.com';
  const owner = 'https://chrisizworski.com';
  const cases = [
    ['/snowmobile/regions/keweenaw-copper-country.html', '/snowmobile/regions/keweenaw-copper-country.html'],
    ['/michigan-ski-hills', '/michigan-ski-hills/'],
    ['/michigan-ski-hills/', '/michigan-ski-hills/'],
    ['/michigan-ski-hills/index.html', '/michigan-ski-hills/'],
    ['/michigan-winter-weekends', '/michigan-winter-weekends/'],
    ['/michigan-winter-weekends/', '/michigan-winter-weekends/'],
    ['/michigan-winter-weekends/index.html', '/michigan-winter-weekends/'],
  ];
  for (const [path, canonical] of cases) {
    assert.ok(mod.config.matcher.includes(path), path + ' must invoke middleware in production');
    for (const query of ['', '?town=a%2Fb&source=legacy']) {
      const response = await mod.default(new Request(alias + path + query));
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('location'), owner + canonical + query);
      assert.equal(await mod.default(new Request(owner + path + query)), undefined);
      assert.equal(await mod.default(new Request('https://other.chrisizworski.com' + path + query)), undefined);
    }
  }
  for (const path of ['/snowmobile/', '/michigan-ski-hills/nubs-nob/', '/michigan-winter-weekends/other']) {
    assert.equal(await mod.default(new Request(alias + path)), undefined);
  }
});

test('cutover fails closed if the committed preview contract disappears', () => {
  assert.match(middleware, /if \(!noindexPattern\.test\(html\)\)/);
  const failureNoindex = middleware.match(/X-Robots-Tag': 'noindex, nofollow'/g) || [];
  assert.ok(failureNoindex.length >= 2, 'upstream and exception failures must both remain noindex');
  assert.match(middleware, /status:\s*503/);
});

test('subdomain shell keeps live data and assets on the same deployment', () => {
  assert.match(preview, /href="\/assets\/pictured-rocks-planner-v3\.css(?:\?[^" ]+)?"/);
  assert.match(preview, /src="\/assets\/pictured-rocks-planner-v3\.js(?:\?[^" ]+)?"/);
  const ui = fs.readFileSync('public/assets/pictured-rocks-planner-v3.js', 'utf8');
  assert.match(ui, /fetch\('\/api\/pictured-rocks-live'/);
});

// Vercel joins the matcher sources with | and includes /index for the root.
// Upper bound for our literal routes, terminal /:path* and static groups.
// Compare with @vercel/build-utils getRegExpFromMatchers when adding syntax.
test('combined middleware route stays within Vercel’s source limit', async () => {
  const {config: {matcher}} = await loadMiddlewareModule();
  const routes = [...matcher];
  if (routes.includes('/') && !routes.includes('/index')) routes.push('/index');
  let budget = routes.length - 1;
  for (const path of routes) {
    const prefix = path.replace(/\/:path\*$/, '');
    const group = path.startsWith('/(');
    assert.ok(group || /^\/[a-z0-9./-]*$/.test(prefix), 'Review matcher syntax for ' + path);
    const escaped = prefix.replace(/[./]/g, '\\$&');
    // Anchors with optional trailing delimiter, plus parameter or group wrapper.
    budget += escaped.length + 10 + (prefix !== path ? 44 : 0) + (group ? 6 : 0);
  }
  assert.ok(budget <= 4096, 'Combined matcher could require ' + budget + ' characters');
  assert.ok(matcher.includes('/national-tools/:path*'), 'shared national subpath coverage');
});

test('profile routes on Pictured Rocks redirect only exact GET and HEAD requests', async () => {
  const mod = await loadMiddlewareModule();
  const alias = 'https://picturedrocks.chrisizworski.com';
  const owner = 'https://chrisizworski.com';
  const query = '?from=photo%2Fjournal&tag=1&tag=2';
  const groups = mod.config.matcher.filter(path => path.startsWith('/(') && path.includes('trout-fishing'));
  assert.equal(groups.length, 1);
  const matched = new RegExp('^' + groups[0] + '/?$');
  const sitemap = fs.readFileSync('public/sitemap-reputation.xml', 'utf8');
  const preexisting = new Set(['/', '/chris-izworski/', '/chris-izworski-source-guide/', '/chris-izworski-works/']);
  const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]))
    .filter(url => url.origin === owner && !preexisting.has(url.pathname)).map(url => url.pathname);
  assert.equal(new Set(paths).size, 35, 'review newly added documents before extending the redirect list');
  for (const canonical of paths) {
    assert.match(canonical, /^\/[a-z0-9-]+\/$/);
    const slug = canonical.slice(1, -1);
    const doc = fs.readFileSync('public' + canonical + 'index.html', 'utf8');
    assert.ok(doc.includes('rel="canonical" href="' + owner + canonical + '"'), canonical);
    for (const suffix of ['', '/', '/index.html']) {
      const path = '/' + slug + suffix;
      assert.ok(matched.test(path), path);
      for (const method of ['GET', 'HEAD']) {
        const response = await mod.default(new Request(alias + path + query, {method}));
        assert.equal(response?.status, 308, method + ' ' + path);
        assert.equal(response.headers.get('location'), owner + '/' + slug + '/' + query);
      }
      for (const method of ['POST','OPTIONS']) {
        assert.equal(await mod.default(new Request(alias + path, {method})), undefined);
      }
      for (const host of [owner, 'https://other.chrisizworski.com']) {
        assert.equal(await mod.default(new Request(host + path + query)), undefined);
      }
    }
    for (const suffix of ['/extra', '-other', '/indexXhtml', '/photo.jpg']) {
      const path = '/' + slug + suffix;
      assert.ok(!matched.test(path), path);
      assert.equal(await mod.default(new Request(alias + path)), undefined);
    }
  }
  for (const path of ['/api/pictured-rocks-live', '/assets/pictured-rocks-planner-v3.js', '/robots.txt',
                      '/sitemap.xml', '/chris-izworski-unlisted/', '/projects/nested/', '/press.pdf']) {
    assert.ok(!matched.test(path), path);
    assert.equal(await mod.default(new Request(alias + path)), undefined);
  }
});

test('grouping established routes preserves each national and regional path family', async () => {
  const {config: {matcher}} = await loadMiddlewareModule();
  const grouped = matcher.filter(p => p.startsWith('/(') && p.endsWith('/:path*'));
  const names = grouped.flatMap(p => p.slice(2, -8).split('|'));
  const original = [
    'northern-lights-michigan',
    'soo-locks',
    'st-lawrence-seaway',
    'eisenhower-lock',
    'fall-color',
    'mackinac-bridge-live',
    'michigan-border-wait-times',
    'niagara-border-crossing',
    'peace-bridge-wait-times',
    'rainbow-bridge-wait-times',
    'lewiston-queenston-bridge-wait-times',
    'whirlpool-rapids-bridge-crossing',
    'great-lakes-beaches',
    'great-lakes-buoys',
    'great-lakes',
    'saginaw-bay-ecology',
    'michigan-ice',
  ];
  assert.deepEqual(names.sort(), original.sort());
});
