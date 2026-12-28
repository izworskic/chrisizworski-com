import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

test('legacy directory additions retain the publication date, card text, images and author links through the build', t => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const cwd = mkdtempSync(join(tmpdir(), 'directory-build-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const file of ['public/tools/index.html', 'public/synced-national-tools/index.html', 'benchmarks/tool-network-registry.json']) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    copyFileSync(join(root, file), join(cwd, file));
  }
  mkdirSync(join(cwd, 'public/assets'));
  const built = () => nodes(readFileSync(join(cwd, 'public/tools/index.html'), 'utf8'));
  const run = file => execFileSync(process.execPath, [join(root, 'scripts', file)], { cwd });
  const block = read('/sitemap.xml').split('<url>').find(b => b.includes('<loc>' + collection.url + '</loc>'));
  assert.ok(block.includes('<lastmod>' + collection.dateModified + '</lastmod>'));
  for (const script of ['add-tahquamenon-to-tools.mjs', 'add-duluth-to-tools.mjs', 'reconcile-tools-directory.mjs']) {
    run(script);
    assert.equal(built().find(n => n['@id'] === collection.url).dateModified, collection.dateModified, script);
  }
  const publishedList = () => built().find(n => n['@id'] === list['@id']);
  assert.deepEqual(publishedList(), list);
  const updated = base => JSON.parse(readFileSync(join(base, 'benchmarks/tool-network-registry.json'), 'utf8')).updated;
  assert.equal(updated(cwd), updated(root));

  // Exercise an edit to an existing card with an adjacent link and replacement-string characters.
  const file = join(cwd, 'public/tools/index.html');
  const edited = readFileSync(file, 'utf8').replace(/(<div class="tool-desc">)[\s\S]*?<\/div>/,
    (_, start) => start + 'Compare <b>ports</b> &amp; ships. $&amp; &lt;/script&gt;</div><a href="/tools/">More</a>');
  writeFileSync(file, edited);
  run('reconcile-tools-directory.mjs');
  const [first] = publishedList().itemListElement;
  assert.deepEqual(first.item, { ...list.itemListElement[0].item, description: 'Compare ports & ships. $& </script>' });
});
