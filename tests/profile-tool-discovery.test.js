import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspectVisibleHtml } from '../lib/creator-attribution.mjs';
import { existingEntity } from '../scripts/generate-tool-entity-graph.mjs';

const site = 'https://chrisizworski.com';
const author = { '@id': site + '/#person' };
const read = path => readFileSync(new URL('../public' + path, import.meta.url), 'utf8');
const page = path => read(path + 'index.html');
const nodes = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => { const data = JSON.parse(m[1]); return data['@graph'] || [data]; });
const profile = page('/chris-izworski/');
const directory = page('/tools/');
const graph = nodes(directory);
const collection = graph.find(n => n['@id'] === site + '/tools/');
const list = graph.find(n => n['@id'] === collection.mainEntity['@id']);

test('profile examples are readable links to authored work using the destination identities', () => {
  const works = nodes(profile).find(n => n['@type'] === 'ProfilePage').hasPart;
  const section = profile.match(/<section id="michigan-tools"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(section);
  const links = inspectVisibleHtml(section).anchors;
  for (const slug of ['tools', 'saginaw-river-ship-watch', 'great-lakes-freighter-tracking', 'soo-locks',
    'michigan-frost-dates', 'zone-6a-planting-calendar', 'michigan-paddling-map', 'northern-lights-michigan']) {
    const path = '/' + slug + '/';
    const url = site + path;
    const matches = works.filter(w => w.url === url);
    assert.equal(matches.length, 1, path);
    const [work] = matches;
    assert.ok(links.some(link => link.href === path && link.text === work.name), path);
    assert.deepEqual(work.author, author);
    assert.deepEqual({ id: work['@id'], type: work['@type'] }, existingEntity(page(path), url));
  }
  assert.deepEqual(works.find(w => w.url === collection.url).mainEntity, collection.mainEntity);
});

test('directory lists the visible title and description for every card in order', () => {
  const cards = [...directory.matchAll(/<div class="tool-title">([\s\S]*?)<\/div>\s*<div class="tool-desc">([\s\S]*?)<\/div>/g)];
  assert.ok(cards.length > 0);
  assert.equal(cards.length, list.itemListElement.length);
  for (const [i, [, title, description]] of cards.entries()) {
    const { item, position } = list.itemListElement[i];
    const [link] = inspectVisibleHtml(title).anchors;
    assert.equal(position, i + 1);
    assert.equal(item.url, new URL(link.href, site).href);
    assert.equal(item.name, link.text, item.url);
    assert.equal(item.description, inspectVisibleHtml(description).text.replaceAll('&rarr;', '→'), item.url);
    assert.deepEqual(item.author, author);
  }
});

test('ship tools keep distinct, visible photo credits and original image URLs', () => {
  const photos = nodes(page('/chris-izworski-photos/')).find(n => n['@type'] === 'ImageGallery').hasPart.flatMap(c => c.image);
  const find = slug => list.itemListElement.find(e => e.item.url === site + '/' + slug + '/').item;
  const ship = find('saginaw-river-ship-watch').image;
  const locks = find('soo-locks').image;
  assert.ok(ship && locks);
  assert.deepEqual(ship, photos.find(p => p['@id'] === ship['@id']));
  assert.deepEqual(ship.creator, author);
  assert.ok(directory.includes('href="/chris-izworski/#michigan-tools">Chris Izworski</a>'));
  assert.equal(locks['@id'], site + '/soo-locks/#primaryimage');
  assert.equal(collection.primaryImageOfPage.creator.name, 'Michelle Hill');
  assert.equal(collection.primaryImageOfPage['@id'], locks['@id']);
  const block = read('/image-sitemap.xml').split('<url>').find(b => b.includes('<loc>' + collection.url + '</loc>'));
  for (const image of [ship, collection.primaryImageOfPage]) {
    assert.ok(directory.includes('<img src="' + new URL(image.contentUrl).pathname + '"'));
    assert.ok(block.includes('<image:loc>' + image.contentUrl + '</image:loc>'));
  }
});
