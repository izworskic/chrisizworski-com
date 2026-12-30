import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectVisibleHtml } from '../lib/creator-attribution.mjs';

const site = 'https://chrisizworski.com';
const person = site + '/#person';
const profile = site + '/chris-izworski/';
const tools = site + '/tools/';
const works = site + '/chris-izworski-works/';
const publications = site + '/chris-izworski-publications/';
const hubs = [tools, works, publications];
const read = path => readFileSync('public/' + path, 'utf8');
const locations = path => [...read(path).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const portfolio = locations('sitemap-reputation.xml');

function* objects(value) {
  if (!value || typeof value !== 'object') return;
  if (!Array.isArray(value)) yield value;
  for (const child of Object.values(value)) yield* objects(child);
}

function source(url) {
  const html = read(new URL(url).pathname.slice(1) + 'index.html');
  const blocks = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const nodes = [...objects(blocks.map(m => JSON.parse(m[1])))];
  const links = new Set(inspectVisibleHtml(html).anchors.filter(a => a.href)
    .map(a => new URL(a.href, url).href));
  const destinations = new Set([...links].map(href => href.split('#')[0]));
  return { html, nodes, links, destinations };
}

const pages = new Map([...new Set([...portfolio, ...hubs])].map(url => [url, source(url)]));

test('the personal sitemap keeps its routes, a defined creator and two-step paths through the directories', () => {
  const main = new Set(locations('sitemap.xml'));
  assert.ok(read('robots.txt').includes('Sitemap: ' + site + '/sitemap-reputation.xml'));
  for (const url of [site + '/', profile, works, publications, site + '/chris-izworski-photos/']) {
    assert.ok(portfolio.includes(url), url);
  }
  for (const [url, page] of pages) {
    assert.ok(main.has(url), url);
    assert.ok(page.nodes.some(n => n['@type'] === 'Person' && n['@id'] === person &&
      n.name === 'Chris Izworski'), 'Missing creator definition on ' + url);
    assert.ok(page.html.includes('rel="canonical" href="' + url + '"'), 'Canonical on ' + url);
    assert.doesNotMatch(page.html, /<meta\b(?=[^>]*name=["'](?:robots|googlebot)["'])(?=[^>]*content=["'][^"']*\b(?:noindex|none)\b)[^>]*>/i, url);
  }
  // Only count actual links between these pages, never JSON-LD or a sitemap listing.
  for (const start of hubs) {
    const first = pages.get(start).destinations;
    const reached = new Set([start, ...first]);
    for (const hop of first) {
      for (const end of pages.get(hop)?.destinations || []) reached.add(end);
    }
    assert.deepEqual(portfolio.filter(url => !reached.has(url)), [], 'Beyond two links from ' + start);
  }
});

test('each directory connects readers to the other two and identifies the same creator and website', () => {
  assert.ok(pages.get(profile).nodes.some(n => n['@type'] === 'ProfilePage' &&
    n['@id'] === profile && n.mainEntity?.['@id'] === person));
  for (const url of hubs) {
    const { html, nodes, links } = pages.get(url);
    const page = nodes.find(n => n['@id'] === url && n.url === url);
    assert.equal(page?.author?.['@id'], person, url);
    assert.equal(page.publisher?.['@id'], person, url);
    assert.equal(page.isPartOf?.['@id'], site + '/#website', url);
    assert.ok(nodes.some(n => n['@id'] === person && n.mainEntityOfPage?.['@id'] === profile), url);
    assert.ok(html.includes('rel="author" href="' + profile + '"'), url);
    const list = nodes.find(n => n['@type'] === 'ItemList' && n['@id'] === page.mainEntity?.['@id']);
    assert.ok(list?.itemListElement?.length, 'No linked list on ' + url);
    assert.equal(list.numberOfItems, list.itemListElement.length);
    for (const other of hubs.filter(h => h !== url)) {
      const link = page.relatedLink.find(href => href.split('#')[0] === other);
      assert.ok(link && links.has(link), url + ' needs a visible link to ' + other);
      const fragment = new URL(link).hash.slice(1);
      if (fragment) assert.ok(pages.get(other).html.includes('id="' + fragment + '"'), link);
    }
  }
});

test('the directory preserves verified destination IDs, including pages that are distinct from their apps', () => {
  const list = pages.get(tools).nodes.find(n => n['@id'] === tools + '#toollist' && n.itemListElement);
  const items = new Map(list.itemListElement.map(({item}) => [item.url, item]));
  for (const [url, item] of items) {
    assert.ok([item.author, item.creator, item.publisher].some(n => n?.['@id'] === person), url);
  }
  // These values come from the owning sites. A URL alone is not evidence of an app ID.
  const phenology = 'https://phenology.chrisizworski.com/';
  const trout = 'https://michigantroutreport.com/';
  const ids = new Map([
    [site + '/isle-royale-ferry/', '#webpage'],
    [site + '/living-garden/', '#app'],
    [site + '/white-christmas-michigan/', '#page'],
    ['https://michiganoutdoorsnow.chrisizworski.com/', '#outdoor-planner'],
    ['https://tcwine.chrisizworski.com/', '#app'],
    ['https://picturedrocks.chrisizworski.com/', '#app'],
    ['https://weekend.chrisizworski.com/', ''],
    [phenology + 'frosty-mornings', '#page'],
    [phenology + 'wisconsin-bloom-tracker', '#app'],
  ]);
  for (const guide of ['mayfly-hatches', 'michigan-mayfly-hatches', 'great-lakes-mayflies']) {
    ids.set(trout + guide + '.html', '#page');
  }
  for (const slug of ['lake-smoke', 'firefly-tracker', 'hummingbird-tracker', 'michigan-trillium',
    'frog-chorus', 'woodcock-sky-dance', 'salamander-migration', 'bloom-tracker']) {
    ids.set(phenology + slug, '#webpage');
  }
  for (const [url, suffix] of ids) assert.equal(items.get(url)?.['@id'], url + suffix, url);
  for (const url of ['https://ausable.chrisizworski.com/', trout + 'salmon-run/', site + '/tahquamenon-falls/', phenology,
    'https://morel.chrisizworski.com/', 'https://whitetail.chrisizworski.com/', 'https://saginawbay.chrisizworski.com/']) {
    assert.equal(items.get(url)?.mainEntityOfPage?.['@id'], url + '#webpage', url);
    assert.notEqual(items.get(url)['@id'], url + '#webpage', 'App and page must stay distinct');
  }
  const birding = 'https://michiganbirdingreport.com/';
  assert.equal(items.get(birding)?.isPartOf?.['@id'], birding + '#website');
  for (const url of [works, publications]) {
    assert.ok(pages.get(url).nodes.some(n => n['@type'] === 'WebSite' && n['@id'] === birding + '#website'));
  }
});

function inspectOffline(t, frames, inspect, expected) {
  const browser = [process.env.CHROME_PATH, 'google-chrome', 'chromium'].filter(Boolean)
    .find(bin => spawnSync(bin, ['--version'], {timeout: 3000}).status === 0);
  if (!browser) return t.skip('Chrome unavailable');
  const dir = mkdtempSync(join(tmpdir(), 'directory-links-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const file = join(dir, 'directories.html');
  writeFileSync(file, '<!doctype html><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; frame-src \'self\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'">' +
    '<body>' + frames + '<script>window.onload=()=>{document.body.textContent=(' +
    inspect.toString() + ')(' + expected + ')}</script>');
  const html = execFileSync(browser, ['--headless', '--disable-background-networking', '--disable-dev-shm-usage',
    '--user-data-dir=' + dir, '--dump-dom', pathToFileURL(file).href], {encoding: 'utf8', timeout: 40000,
    maxBuffer: 6 * 1024 * 1024, stdio: 'pipe'});
  assert.ok(html.includes('<body>passed</body>'), html.slice(-300));
}

test('the links between directories fit a phone and a desktop with site scripts disabled', t => {
  // Use the real HTML and local styles. The fixture never loads ads, live data or external resources.
  const frames = hubs.map(url => {
    const source = pages.get(url).html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<link rel="stylesheet" href="\/(assets\/[\w.-]+\.css)(?:\?[^"]*)?">/g,
        (_, file) => '<style>' + read(file) + '</style>');
    const attr = source.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    return [390, 1440].map(width => '<iframe width="' + width + '" height="844" data-url="' +
      url + '" srcdoc="' + attr + '"></iframe>').join('');
  }).join('');
  function checkLayout() {
    const frames = [...document.querySelectorAll('iframe')];
    const routes = new Set(frames.map(f => f.dataset.url));
    if (frames.length !== 6 || routes.size !== 3) return 'missing frame';
    for (const frame of frames) {
      const doc = frame.contentDocument;
      const width = doc.documentElement.clientWidth;
      const found = new Set([frame.dataset.url]);
      for (const link of doc.querySelectorAll('a[href]')) {
        const target = new URL(link.getAttribute('href'), frame.dataset.url).href.split('#')[0];
        if (!routes.has(target) || !link.textContent.trim()) continue;
        const rect = link.getBoundingClientRect();
        if (rect.width && rect.height && rect.left >= -1 && rect.right <= width + 1 &&
            doc.defaultView.getComputedStyle(link).visibility === 'visible') found.add(target);
      }
      if (found.size !== 3) return frame.dataset.url + ' at ' + width + ' missing ' +
        [...routes].filter(url => !found.has(url)).join(', ');
    }
    return 'passed';
  }
  inspectOffline(t, frames, checkLayout, 6);
});

// These are reader destinations, not links inferred from the JSON-LD.
const report = 'https://michigantroutreport.com/';
const water = report + 'how-to-read-michigan-trout-water/';
const fieldExamples = [
  ['/', water],
  ['/chris-izworski-source-guide/', water],
  ['/chris-izworski-news-coverage/', water],
  ['/chris-izworski/', 'https://izworskic.github.io/about/#riverbank'],
  ['/chris-izworski-save-our-shoreline/', 'https://izworskic.github.io/saginaw-bay/notebook/#write'],
  ['/heirloom-tomatoes-michigan/', 'https://freighterviewfarms.com/about/#tomato-notes'],
  ['/chris-izworski-photos/', 'https://michiganbirdingreport.com/chris-izworski#waterline'],
  ['/chris-izworski-trout-fishing/', report + 'chris-izworski/#two-gauges'],
];

test('readers can reach the field examples directly, including from the original photographs', () => {
  for (const [path, target] of fieldExamples) {
    const url = site + path;
    const page = pages.get(url) || source(url);
    assert.ok(page.links.has(target), path + ' needs a reader link to ' + target);
    assert.ok(page.html.includes('rel="canonical" href="' + url + '"'), url);
    assert.ok(page.nodes.some(n => n['@id'] === person && n.name === 'Chris Izworski'), path);
    const date = page.html.match(/"dateModified":\s*"([0-9-]+)"/)?.[1];
    const block = read('sitemap.xml').split('<url>').find(s => s.includes('<loc>' + url + '</loc>'));
    assert.ok(date && block?.includes('<lastmod>' + date + '</lastmod>'), path);
  }
  for (const [slug, id, suffix] of [['chris-izworski-photos', 'frame-127', '#waterline'],
                                    ['heirloom-tomatoes-michigan', 'ribbed-tomato', '#tomato-notes']]) {
    const fig = read(slug + '/index.html').split('id="' + id + '"')[1]?.split('</figure>')[0];
    assert.ok(fig?.includes('<img ') && fig.includes('<figcaption>') && fig.includes(suffix + '"'), id);
  }
});

test('guide references stay current in the source lists and the reader pages', () => {
  const old = report + 'chris-izworski-michigan-trout-field-notes';
  for (const {html} of pages.values()) assert.ok(!html.includes(old), 'retired trout guide address');
  for (const file of ['sources.json', 'llms.txt']) {
    const body = read(file);
    assert.ok(!body.includes(old) && body.includes(water), file);
  }
  const item = [...objects(JSON.parse(read('sources.json')))].find(n => n.url === report && n.field_notes_url);
  assert.equal(item?.field_notes_url, water + '#au-sable');
  assert.equal(item?.authored_guide_url, water);
});

// Use the same offline Chromium harness for the field examples. Keep the real
// CSS, text, image dimensions and breakpoints. Never contact remote sites.
test('field links are readable without JavaScript at phone and desktop widths', t => {
  const frames = fieldExamples.map(([path, target]) => {
    const content = read(path.substring(1) + 'index.html')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<link rel="stylesheet" href="\/(assets\/[\w./-]+\.css)(?:\?[^"]*)?"[^>]*>/g,
        (_, file) => '<style>' + read(file) + '</style>');
    const attr = content.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    return [390, 1440].map(width => '<iframe width="' + width + '" height="844" data-url="' +
      target + '" srcdoc="' + attr + '"></iframe>').join('');
  }).join('');
  function inspectLinks(expected) {
    const all = [...document.querySelectorAll('iframe')];
    if (all.length !== expected) return 'missing frames';
    for (const frame of all) {
      const doc = frame.contentDocument;
      const link = [...doc.querySelectorAll('a[href]')].find(a =>
        a.getAttribute('href') === frame.dataset.url && a.textContent.trim());
      const width = doc.documentElement.clientWidth;
      const rects = link && [...link.getClientRects()].filter(r => r.width && r.height);
      if (!rects?.length || rects.some(r => r.left < -1 || r.right > width + 1) ||
          doc.defaultView.getComputedStyle(link).visibility !== 'visible') {
        return doc.title + ' at ' + width + ' missing or clipped link ' + frame.dataset.url;
      }
    }
    return 'passed';
  }
  inspectOffline(t, frames, inspectLinks, fieldExamples.length * 2);
});
