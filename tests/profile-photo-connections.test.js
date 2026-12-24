const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const origin = 'https://chrisizworski.com';
const personId = origin + '/#person';
const read = path => readFileSync('public' + path, 'utf8');
const nodes = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => { const graph = JSON.parse(m[1]); return graph['@graph'] || [graph]; });
const sitemap = read('/image-sitemap.xml');
const gallery = nodes(read('/outdoor-photo-journal/index.html')).find(x => x['@type'] === 'ImageGallery');
const portrait = nodes(read('/chris-izworski-911/index.html')).find(x => x.contentUrl === origin + '/assets/portraits/chris-izworski.webp');
const original = slug => gallery.image.find(i => i.url.endsWith('#' + slug));

function checkPhoto(route, photo) {
  const html = read(route + 'index.html');
  const image = nodes(html).find(x => x['@id'] === photo['@id'] && x['@type'] === 'ImageObject');
  assert.deepEqual(image, photo);
  assert.equal(image.about['@id'], personId);
  assert.ok(html.includes('src="' + new URL(image.contentUrl).pathname + '"'));
  const tag = [...html.matchAll(/<img\b[^>]*>/g)].map(m => m[0]).find(t => t.includes('src="' + new URL(image.contentUrl).pathname + '"'));
  assert.ok(tag.includes('width="' + image.width + '"') && tag.includes('height="' + image.height + '"'));
  assert.match(tag, /loading="lazy"/);
  assert.match(tag, /alt="Chris Izworski/);
  assert.ok(readFileSync('public' + new URL(image.contentUrl).pathname).length > 0);
  const entries = sitemap.split('<url>').filter(b => b.includes('<loc>' + origin + route + '</loc>'));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].split('</url>')[0].split('<image:loc>' + image.contentUrl + '</image:loc>').length, 2);
  return nodes(html);
}
test('profile connects three authentic visible images to the canonical Person without changing the existing primary', () => {
  const route = '/chris-izworski/';
  const graph = checkPhoto(route, portrait);
  checkPhoto(route, original('wooden-paddle'));
  const person = graph.find(n => n['@type'] === 'Person' && n.image);
  assert.equal(person['@id'], personId);
  assert.deepEqual(person.image.map(i => i['@id']), [origin + '/#primaryimage', portrait['@id'], original('wooden-paddle')['@id']]);
  const profile = graph.find(n => n['@type'] === 'ProfilePage');
  assert.equal(profile.mainEntity['@id'], personId);
  assert.equal(profile.primaryImageOfPage['@id'], origin + '/#primaryimage');
});
test('relevant tool and author pages add distinct photos, not new previews or invented photo credits', () => {
  for (const [route, slug, type, key] of [
    ['/chris-izworski-trout-rivers/', 'trout-below-rapids', 'Article', 'associatedMedia'],
    ['/michigan-paddling-map/', 'canoe-packs', 'WebPage', 'image'],
    ['/michigan-gardening/', 'raised-bed-radishes', 'CollectionPage', 'image']
  ]) {
    const photo = original(slug);
    const graph = checkPhoto(route, photo);
    assert.equal(graph.find(n => n['@type'] === type)[key]['@id'], photo['@id']);
    assert.equal(photo.creator, undefined);
  }
});
