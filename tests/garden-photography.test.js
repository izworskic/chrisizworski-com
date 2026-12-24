import test from 'node:test';
import { artCredit, checkArt, studies } from '../scripts/garden-art-credits.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = path => readFileSync(new URL('../public' + path, import.meta.url), 'utf8');
const page = path => read(path + 'index.html');
const site = 'https://chrisizworski.com';
const path = '/chris-izworski-photos/';
const album = page(path);
const images = read('/image-sitemap.xml');
const nodes = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => { const data = JSON.parse(m[1]); return data['@graph'] || [data]; });
const chapters = nodes(album).find(node => node['@type'] === 'ImageGallery').hasPart;
const entries = chapters.flatMap(part => part.image);
const person = site + '/#person';

test('photo journal has stable, crawlable collections and direct links from creator pages', () => {
  for (const name of ['tomatoes', 'flowers', 'seed-saving', 'garden', 'saginaw-bay']) {
    const collection = chapters.find(p => p.url === site + path + '#' + name);
    assert.ok(collection && collection.image.length >= 3 && collection.description.length >= 80, name);
    assert.ok(album.includes('href="#' + name + '"') && album.includes('<section id="' + name + '"'));
  }
  for (const route of ['/', '/chris-izworski/', '/chris-izworski-works/', '/chris-izworski-freighter-view-farms/', path]) {
    const html = page(route);
    assert.ok(html.includes('<link rel="canonical" href="' + site + route + '"'), route);
    assert.ok(nodes(html).some(n => n['@type'] === 'Person' && n['@id'] === person && n.name === 'Chris Izworski'));
    assert.doesNotMatch(html, /<meta name="robots"[^>]*(?:noindex|noimageindex|nofollow)/i);
    if (route !== path) assert.ok(html.split('<body')[1].includes('href="' + path + '"'), route);
    for (const map of ['/sitemap.xml', '/sitemap-reputation.xml']) {
      const date = html.match(/"dateModified":\s*"([0-9-]+)"/)[1];
      const block = read(map).split('<url>').find(b => b.includes('<loc>' + site + route + '</loc>'));
      assert.ok(block?.split('</url>')[0].includes('<lastmod>' + date + '</lastmod>'), map + route);
    }
  }
  assert.ok(album.includes('href="https://freighterviewfarms.com/photography/"'));
});

test('one frame per distinct file, with visible, specific captions and machine-readable credits', () => {
  const frames = [...album.matchAll(/<figure id="(frame-\d+)"[^>]*>([\s\S]*?)<\/figure>/g)];
  assert.ok(frames.length >= 158);
  assert.equal(entries.length, frames.length);
  const captions = new Set(), hashes = new Set(), addresses = new Set();
  for (const [, id, html] of frames) {
    const [, src, alt, width, height] = html.match(/<img src="([^"]+)" alt="([^"]+)" width="(\d+)" height="(\d+)"/);
    assert.ok(html.includes('<a class="original" href="' + src + '"'));
    const item = entries.find(e => e.url === site + path + '#' + id);
    assert.equal(item.contentUrl, site + src);
    if (studies.some(([num]) => id === 'frame-' + num)) {
      assert.equal(item.contributor['@id'], person);
      assert.equal(item.creator, undefined);
      assert.equal(item.creditText, artCredit(id.slice(6)));
      assert.ok(html.includes('<small class="art-credit">' + item.creditText + '</small>'));
      assert.doesNotMatch(alt, /Chris Izworski/);
    } else {
      assert.equal(item.creator['@id'], person);
      assert.ok(!html.includes('class="art-credit"'));
      assert.doesNotMatch(item.creditText, /AI-generated|AI-assisted/);
    }
    assert.ok(item.creditText.includes('Chris Izworski'));
    assert.equal(item.name, alt.replaceAll('&amp;', '&').replaceAll('&quot;', '"'));
    assert.deepEqual([item.width, item.height], [+width, +height]);
    assert.ok(item.caption.length > 20 && html.includes('<figcaption>' + item.caption.replaceAll('&', '&amp;')));
    assert.ok(!captions.has(item.caption), id);
    captions.add(item.caption);
    const bytes = url => readFileSync(new URL('../public' + url, import.meta.url));
    const data = bytes(src);
    const digest = createHash('sha256').update(data).digest('hex');
    assert.ok(!hashes.has(digest), id);
    hashes.add(digest);
    addresses.add(item.contentUrl);
    if (item.sameAs) {
      assert.equal(new URL(item.sameAs).origin, site);
      const alias = new URL(item.sameAs).pathname;
      assert.ok(html.includes('href="' + alias + '"') && bytes(alias).equals(data));
      addresses.add(item.sameAs);
    }
  }
  const block = images.split('<url>').find(b => b.includes('<loc>' + site + path + '</loc>'));
  const listed = [...block.split('</url>')[0].matchAll(/<image:loc>(.+?)<\/image:loc>/g)].map(m => m[1]);
  assert.ok(addresses.size >= 164);
  assert.equal(listed.length, addresses.size);
  assert.deepEqual(new Set(listed), addresses);
});

test('homepage and profile use a real published garden portrait consistently', () => {
  for (const route of ['/', '/chris-izworski/']) {
    const html = page(route);
    const graph = nodes(html);
    const author = graph.find(n => n['@id'] === person);
    const primary = Array.isArray(author.image) ? author.image[0] : author.image;
    const portrait = graph.find(n => n['@id'] === primary['@id']);
    const src = new URL(portrait.contentUrl).pathname;
    assert.ok(entries.some(entry => entry.contentUrl === portrait.contentUrl && entry.about?.['@id'] === person));
    assert.ok(html.includes('<img src="' + src + '"'));
    for (const property of ['property="og:image"', 'name="twitter:image"'])
      assert.ok(html.includes(property + ' content="' + site + src + '"'));
    const block = images.split('<url>').find(b => b.includes('<loc>' + site + route + '</loc>'));
    for (const [, photo] of html.matchAll(/<img src="(\/assets\/garden\/[^"]+)"/g))
      assert.ok(block.split('</url>')[0].includes('<image:loc>' + site + photo + '</image:loc>'));
  }
});

test('the illustration chapter, original files, alternate emblem and related profiles agree', () => {
  const chapter = chapters.find(c => c.url === site + path + '#studies');
  assert.deepEqual(chapter.image.map(item => item.url.split('#frame-').at(-1)), studies.map(s => s[0]));
  assert.equal(checkArt(entries), 8);
  const gallery = 'https://phenology.chrisizworski.com/illustrations';
  for (const route of [path, '/chris-izworski/', '/chris-izworski-author/', '/chris-izworski-publications/']) {
    assert.ok(page(route).split('<body')[1].includes('href="' + gallery + '"'), route);
  }
  const version = createHash('sha256').update(read('/assets/farm-photography.js')).digest('hex').slice(0, 12);
  assert.ok(album.includes('src="/assets/farm-photography.js?v=' + version + '"'), 'Refresh the viewer URL after script changes');
  assert.ok(read('/assets/farm-photography.js').includes("querySelector('.art-credit')"));
});
