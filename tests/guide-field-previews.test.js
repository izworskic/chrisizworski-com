import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { originals } from '../scripts/project-guides.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const site = 'https://chrisizworski.com';
const photos = originals(read);
const pairs = JSON.parse(read('config/field-photographs.json'));
const entries = read('public/image-sitemap.xml').split('<url>').slice(1);
const page = slug => read('public/' + slug + '/index.html');
const selections = {
  'great-lakes': '102',
  'saginaw-bay-ecology': '100',
  'great-lakes-birding': '127',
  'great-lakes-fish': 'canoe-catch'
};

for (const [slug, key] of Object.entries(selections)) {
  test(slug + ' presents the same journal photograph in the guide, previews and image sitemap', () => {
    const html = page(slug);
    const path = '/' + slug + '/';
    const picture = photos.get(key);
    const meta = tag => html.split('="' + tag + '" content="')[1]?.split('"')[0];
    for (const tag of ['og:image', 'og:image:secure_url', 'twitter:image']) {
      assert.equal(meta(tag), picture.contentUrl, tag);
    }
    assert.equal(meta('og:image:type'), picture.encodingFormat);
    assert.equal(meta('og:image:width'), String(picture.width));
    assert.equal(meta('og:image:height'), String(picture.height));
    assert.ok(meta('og:image:alt'));
    assert.equal(meta('og:image:alt'), meta('twitter:image:alt'));
    const graph = [...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)]
      .flatMap(m => { const doc = JSON.parse(m[1]); return doc['@graph'] || [doc]; });
    const primary = graph.find(n => n.primaryImageOfPage)?.primaryImageOfPage;
    assert.equal(primary?.['@id'], picture['@id']);
    if (primary.contentUrl) assert.deepEqual(primary, picture);
    if (key === 'canoe-catch') {
      // The guide renderer adds this pair at build time. The paddler is the subject.
      assert.equal(pairs.find(pair => pair.path === path)?.frames[0], key);
      assert.equal(picture.creator, undefined);
    } else {
      assert.ok(html.includes('src="' + new URL(picture.contentUrl).pathname + '"'));
    }
    const matches = entries.filter(entry => entry.includes('<loc>' + site + path + '</loc>'));
    assert.equal(matches.length, 1);
    assert.equal(matches[0].split('<image:loc>' + picture.contentUrl + '</image:loc>').length, 2);
  });
}

test('the two retained JPEG previews advertise the right type', () => {
  for (const slug of ['guides', 'great-lakes-maritime-history']) {
    const html = page(slug);
    const url = html.match(/property="og:image" content="([^"]+)"/)[1];
    const image = readFileSync(new URL('../public' + new URL(url).pathname, import.meta.url));
    assert.equal(image.subarray(0, 3).toString('hex'), 'ffd8ff');
    assert.ok(html.includes('property="og:image:type" content="image/jpeg"'));
  }
});

test('the guide collection matches all seven visible section links and their author', () => {
  const html = page('guides');
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
  const directory = graph.find(n => n['@type'] === 'CollectionPage');
  const list = graph.find(n => n['@id'] === directory.mainEntity['@id']);
  const crumbs = graph.find(n => n['@id'] === directory.breadcrumb['@id']);
  assert.equal(crumbs['@type'], 'BreadcrumbList');
  assert.equal(list['@type'], 'ItemList');
  const section = html.split('<ul class="guide-notes">')[1].split('</ul>')[0];
  const links = [...section.matchAll(/<a href="\/([\w-]+)\/#([\w-]+)">([^<]+)<\/a>/g)];
  assert.equal(new Set(links.map(match => match[1])).size, 7);
  assert.equal(list.numberOfItems, links.length);
  assert.equal(list.itemListElement.length, links.length);
  links.forEach(([, slug, id, label], index) => {
    const { position, item } = list.itemListElement[index];
    const url = site + '/' + slug + '/';
    assert.equal(position, index + 1);
    assert.equal(item.name, label);
    assert.equal(item.author['@id'], site + '/#person');
    assert.equal(item.url, url + '#' + id);
    assert.equal(item['@id'], item.url);
    assert.equal(item.isPartOf.url, url);
    assert.equal(page(slug).split('id="' + id + '"').length, 2, slug);
  });
});
