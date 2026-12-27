import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('heirloom tomato preview declares the owner-authored Visual Discovery JPEG', async () => {
  const html = await readFile(new URL('../public/heirloom-tomatoes-michigan/index.html', import.meta.url), 'utf8');
  const image = html.match(/<meta property="og:image" content="([^"]+)">/);
  const type = html.match(/<meta property="og:image:type" content="([^"]+)">/);
  assert.ok(image, 'missing Open Graph image');
  assert.ok(type, 'missing Open Graph image MIME');
  assert.equal(new URL(image[1]).pathname, '/assets/visual-discovery/heirloom-tomatoes-michigan-social.jpg');
  assert.equal(type[1], 'image/jpeg');
  assert.equal(html.match(/<meta property="og:image:width" content="([^"]+)">/)?.[1], '1200');
  assert.equal(html.match(/<meta property="og:image:height" content="([^"]+)">/)?.[1], '630');
});

import { auditProduction, inspectPage } from '../scripts/production-search-discovery-clearance.mjs';
const origin = 'https://chrisizworski.com';
const url = origin + '/example/';
const html = '<html><head><link rel="canonical" href="' + url + '"></head></html>';
const response = (body, status = 200, headers = {}) => new Response(body, {status, headers:{'content-type':'text/html', ...headers}});
test('live check separates redirects, unavailable pages, noindex headers and canonical mismatches', () => {
  assert.deepEqual(inspectPage(url,response(html),html).problems,[]);
  assert.deepEqual(inspectPage(url,response('',301,{location:origin+'/other/'}),'').problems,['REDIRECT']);
  assert.deepEqual(inspectPage(url,response('',404),'').problems,['HTTP_STATUS']);
  assert.deepEqual(inspectPage(url,response(html,200,{'x-robots-tag':'googlebot: noindex'}),html).problems,['NOINDEX']);
  const duplicate = html.replace('</head>', '<link rel="canonical" href="'+url+'"></head>');
  assert.deepEqual(inspectPage(url,response(duplicate),duplicate).problems,['CANONICAL_MISMATCH']);
  const meta = html.replace('</head>', '<meta content="noindex, follow" name="googlebot"></head>');
  assert.deepEqual(inspectPage(url,response(meta),meta).problems,['NOINDEX']);
  assert.deepEqual(inspectPage(url,response(html,200,{'content-type':'application/json'}),html).problems,['NOT_HTML']);
  const commented = html.replace('</head>', '<!-- <meta name="robots" content="noindex"> --></head>');
  assert.deepEqual(inspectPage(url,response(commented),commented).problems,[]);
});
test('production audit follows submitted root maps, dedupes probes and fails closed on missing pages', async () => {
  const requests = [];
  const map = origin + '/sitemap.xml';
  const imageMap = origin + '/image-sitemap.xml';
  const xml = body => response(body,200,{'content-type':'application/xml'});
  const urls = '<urlset><url><loc>'+url+'</loc></url></urlset>';
  const result = await auditProduction(async (u, opts) => {
    assert.equal(opts.redirect,'manual');
    requests.push(u);
    if(u===origin+'/robots.txt') return response('Sitemap: '+map+'\nSitemap: https://picturedrocks.chrisizworski.com/sitemap.xml');
    if(u===origin+'/sitemap-index.xml') return xml('<sitemapindex><sitemap><loc>'+map+'</loc></sitemap><sitemap><loc>'+imageMap+'</loc></sitemap></sitemapindex>');
    if(u===map) return xml(urls);
    if(u===imageMap) return xml(urls.replace('</url>','<image:image><image:loc>'+origin+'/asset.jpg</image:loc></image:image></url>'));
    if(u===url) return response('not found',404);
    return response('<head><link rel="canonical" href="'+u+'"></head>');
  });
  assert.equal(result.uniqueRootPages,1);
  assert.equal(requests.filter(x=>x===url).length,1);
  assert.equal(result.submittedProblems.length,1);
  assert.equal(result.submittedProblems[0].submittedIn.length,2);
  assert.equal(result.clearance,'BLOCKED');
  assert.equal(result.googleIndexing,'NOT_VERIFIED');
  assert.equal(requests.some(x=>x.includes('picturedrocks') || x.endsWith('asset.jpg')),false);
});

test('directory coverage catches tools missing from all page sitemaps and respects host boundaries', async () => {
  const paths = ['/tools/', '/national-tools/', '/melvin-price/', '/listed/'];
  const report = await auditProduction(async u => {
    if (u === origin + '/robots.txt') return response('');
    if (u === origin + '/sitemap-index.xml') return response('<sitemapindex><sitemap><loc>' + origin + '/sitemap.xml</loc></sitemap></sitemapindex>');
    if (u === origin + '/sitemap.xml') return response('<urlset>' + paths.map(p => '<url><loc>' + origin + p + '</loc></url>').join('') + '</urlset>');
    const cards = u === origin + '/tools/'
      ? '<div class="tool-title"><a href="/listed/">One</a></div><div class="tool-title"><a href="/missing/">Two</a></div>'
      : '<a class="primary-action" href="/national-tools/melvin-price-live/">Locks</a><a class="primary-action" href="https://example.org/">Other</a>';
    return response('<head><link rel="canonical" href="' + u + '"></head>' + cards);
  });
  assert.equal(report.directoryTools, 3);
  assert.deepEqual(report.issues, [{ url: origin + '/missing/', problem:'TOOL_MISSING_FROM_SITEMAPS' }]);
  assert.equal(report.bingIndexing, 'NOT_VERIFIED');
  assert.equal(report.clearance, 'BLOCKED');
});

const gardenPreviewCases = [
  ['/blog/', '../public/blog/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-fresh-harvested-tomatoes.jpg', 'image/jpeg', [1280, 963]],
  ['/chris-izworski-freighter-view-farms/', '../public/chris-izworski-freighter-view-farms/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-backyard-garden-flowers-summer-saginaw-bay.jpg', 'image/jpeg', [1280, 963]],
  ['/companion-planting-zone-6a/', '../public/companion-planting-zone-6a/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-bees-pollinating-flowers-in-the-garden.jpg', 'image/jpeg'],
  ['/heirloom-seed-saving-guide/', '../public/heirloom-seed-saving-guide/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-seed-saving-garden-3.jpg', 'image/jpeg'],
  ['/heirloom-melons-michigan/', '../public/heirloom-melons-michigan/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-botanical-art-watermelon-illustration-garden.jpg', 'image/jpeg'],
  ['/heirloom-peppers-michigan/', '../public/heirloom-peppers-michigan/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-shishito-peppers-harvested-from-the-garden.jpg', 'image/jpeg'],
  ['/heirloom-tomatoes-michigan/', '../public/heirloom-tomatoes-michigan/index.html', 'https://chrisizworski.com/assets/visual-discovery/heirloom-tomatoes-michigan-social.jpg', 'image/jpeg', [1200, 630]],
  ['/heirloom-vs-hybrid-seeds/', '../public/heirloom-vs-hybrid-seeds/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-seed-saving-garden-6.jpg', 'image/jpeg'],
  ['/herbs-michigan/', '../public/herbs-michigan/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-fresh-basil-growing-in-the-garden-saginaw.jpg', 'image/jpeg'],
  ['/michigan-frost-dates/', '../public/michigan-frost-dates/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-seeds-sprouting-garden-bay-city-michigan.jpg', 'image/jpeg'],
  ['/michigan-gardening/', '../public/michigan-gardening/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-garden-3.jpg', 'image/jpeg'],
  ['/michigan-last-spring-freeze/', '../public/michigan-last-spring-freeze/index.html', 'https://chrisizworski.com/assets/garden-notebook/seedlings.webp', 'image/webp'],
  ['/michigan-native-plants/', '../public/michigan-native-plants/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-yellow-garden-blooms-close-up.jpg', 'image/jpeg'],
  ['/michigan-seed-libraries/', '../public/michigan-seed-libraries/index.html', 'https://chrisizworski.com/assets/garden-notebook/seed-packets.webp', 'image/webp'],
  ['/seed-starting-guide/', '../public/seed-starting-guide/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-vegetable-seedlings-under-grow-lights-bay-city.jpg', 'image/jpeg'],
  ['/tools/', '../public/tools/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-heirloom-seed-garden-august-2024-bay-city.jpg', 'image/jpeg', [1280, 848]],
  ['/when-to-plant-tomatoes-michigan/', '../public/when-to-plant-tomatoes-michigan/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-garden-scene.jpg', 'image/jpeg'],
  ['/zone-6a-planting-calendar/', '../public/zone-6a-planting-calendar/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-zone-6a-garden-october-2024-bay-city.jpg', 'image/jpeg'],
  ['/chris-izworski-photos/', '../public/chris-izworski-photos/index.html', 'https://chrisizworski.com/assets/garden/chris-izworski-tomato-tomato-food-produce-natural-foods-green.jpg', 'image/jpeg', [1280, 853]],
];

test('19 page previews use distinct topic-specific images and match the image sitemap', async () => {
  const sitemap = await readFile(new URL('../public/image-sitemap.xml', import.meta.url), 'utf8');
  const seen = new Set();
  for (const [route, file, expectedImage, expectedType, expectedDimensions] of gardenPreviewCases) {
    const html = await readFile(new URL(file, import.meta.url), 'utf8');
    const image = html.match(/<meta property="og:image" content="([^"]+)">/);
    const type = html.match(/<meta property="og:image:type" content="([^"]+)">/);
    const alt = html.match(/<meta property="og:image:alt" content="([^"]+)">/);
    const twitter = html.match(/<meta name="twitter:image" content="([^"]+)">/);
    assert.equal(image?.[1], expectedImage, route + ' Open Graph image');
    assert.equal(twitter?.[1], expectedImage, route + ' Twitter image');
    assert.equal(type?.[1], expectedType, route + ' image MIME');
    assert.ok(alt?.[1] && !/gardening and Freighter View Farms preview image/i.test(alt[1]), route + ' descriptive image alt');
    if (expectedDimensions) {
      assert.equal(html.match(/<meta property="og:image:width" content="([^"]+)">/)?.[1], String(expectedDimensions[0]), route + ' verified image width');
      assert.equal(html.match(/<meta property="og:image:height" content="([^"]+)">/)?.[1], String(expectedDimensions[1]), route + ' verified image height');
    } else {
      assert.ok(!/<meta property="og:image:(?:width|height)"/.test(html), route + ' must not publish unverified image dimensions');
    }
    assert.ok(!seen.has(expectedImage), route + ' image must be unique within this page cohort');
    seen.add(expectedImage);
    const block = sitemap.split(/(?=<url>)/).find(part => part.includes('<loc>https://chrisizworski.com' + route + '</loc>'));
    assert.ok(block && block.includes('<image:loc>' + expectedImage + '</image:loc>'), route + ' image sitemap parity');
    await readFile(new URL('../public/' + expectedImage.replace('https://chrisizworski.com/', ''), import.meta.url));
  }
  assert.equal(seen.size, 19);
  const generic = [...sitemap.matchAll(/<image:loc>https:\/\/chrisizworski\.com\/assets\/search\/chris-izworski-gardening\.jpg<\/image:loc>/g)];
  assert.equal(generic.length, 0, 'the generic gardening image must not appear in the image sitemap');
});
