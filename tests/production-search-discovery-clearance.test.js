import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('heirloom tomato preview declares JPEG for its verified gardening JPEG', async () => {
  const html = await readFile(new URL('../public/heirloom-tomatoes-michigan/index.html', import.meta.url), 'utf8');
  const image = html.match(/<meta property="og:image" content="([^"]+)">/);
  const type = html.match(/<meta property="og:image:type" content="([^"]+)">/);
  assert.ok(image, 'missing Open Graph image');
  assert.ok(type, 'missing Open Graph image MIME');
  assert.equal(new URL(image[1]).pathname, '/assets/search/chris-izworski-gardening.jpg');
  assert.equal(type[1], 'image/jpeg');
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
