const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const root = 'https://chrisizworski.com';
const person = root + '/#person';
const profile = root + '/chris-izworski/';
const read = file => readFileSync('public/' + file, 'utf8');
const sitemaps = ['sitemap.xml', 'sitemap-reputation.xml'].map(file => read(file).split('<url>'));
const imageMap = read('image-sitemap.xml').split('<url>');

function inspect(suffix) {
  const dir = 'chris-izworski' + (suffix ? '-' + suffix : '') + '/';
  const page = root + '/' + dir;
  const html = read(dir + 'index.html');
  const body = html.slice(html.indexOf('<body'));
  const graph = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap(match => { const doc = JSON.parse(match[1]); return doc['@graph'] || [doc]; });
  const resolve = id => Object.assign({}, ...graph.filter(n => n['@id'] === id));
  assert.equal(resolve(person)['@type'], 'Person');
  assert.ok(html.includes('rel="canonical" href="' + page + '"'));
  for (const sitemap of sitemaps) {
    const entries = sitemap.filter(block => block.includes('<loc>' + page + '</loc>'));
    assert.equal(entries.length, 1, page);
    const stamp = graph.find(node => node.dateModified)?.dateModified;
    assert.ok(stamp && entries[0].includes('<lastmod>' + stamp + '</lastmod>'), page);
  }
  const maps = imageMap.filter(block => block.includes('<loc>' + page + '</loc>'));
  assert.equal(maps.length, 1);
  return { page: resolve(page), artist: resolve(person), resolve, html, body,
    images: maps[0].split('</url>')[0], graph };
}

for (const [suffix, portrait, original] of [
  ['trout-fishing', 'trout-streams', '/assets/outdoor-journal/chris-izworski-riverbank-catch.webp'],
  ['save-our-shoreline', 'great-lakes', '/chris-izworski-photos/#image-127']
]) {
  test(suffix + ' keeps the original scene separate from the on-water portrait', () => {
    const {page, artist, resolve, html, body, images} = inspect(suffix);
    const path = '/assets/search/chris-izworski-' + portrait + '.jpg';
    const id = root + path;
    assert.equal(artist.image['@id'], id);
    assert.equal(page.associatedMedia['@id'], id);
    assert.equal(page.primaryImageOfPage['@id'], root + original);
    assert.equal(page.about['@id'], person);
    const headshot = resolve(id);
    assert.ok(body.includes('href="' + path + '"'));
    assert.equal(headshot.about['@id'], person);
    assert.equal(headshot.creator, undefined);
    assert.equal(headshot.encodingFormat, 'image/jpeg');
    assert.equal(readFileSync('public' + path).subarray(0, 3).toString('hex'), 'ffd8ff');
    assert.ok(body.includes('src="' + path + '" width="1200" height="630" alt="' + headshot.name + '"'));
    assert.ok(html.includes('rel="author" href="' + profile + '"'));
    for (const photo of [headshot, resolve(root + original)]) {
      assert.equal(photo['@type'], 'ImageObject');
      assert.equal(images.split('<image:loc>' + photo.contentUrl + '</image:loc>').length, 2);
      assert.equal(body.split('src="' + new URL(photo.contentUrl).pathname + '"').length, 2);
    }
    if (suffix === 'trout-fishing') {
      assert.ok(html.includes('property="og:image:alt" content="' + headshot.name + '"'));
      assert.ok(body.includes('id="river-gauge"'));
    }
  });
}

test('Bay City article and WebPage use the photographer and original gallery record', () => {
  const {page, graph, resolve, images, body} = inspect('bay-city');
  const id = root + '/chris-izworski-photos/#image-102';
  const journal = inspect('photos').graph.find(n => n['@type'] === 'ImageGallery');
  const original = journal.hasPart.flatMap(c => c.image).find(n => n['@id'] === id);
  const { sameAs, ...asset } = resolve(original.contentUrl);
  assert.equal(sameAs, id);
  assert.deepEqual(asset, {...original, '@id': original.contentUrl});
  assert.equal(original.creator['@id'], person);
  assert.equal(page.primaryImageOfPage['@id'], original.contentUrl);
  assert.equal(graph.find(n => n['@type'] === 'Article').image['@id'], original.contentUrl);
  assert.ok(body.includes('href="/chris-izworski-photos/#frame-102"'));
  assert.ok(images.includes('<image:loc>' + original.contentUrl + '</image:loc>'));
});

test('the biography and career record cite visible sources without claiming them as profiles', () => {
  const bio = inspect('');
  const career = inspect('911');
  assert.equal(bio.page.mainEntity['@id'], person);
  assert.equal(career.artist.mainEntityOfPage['@id'], profile);
  assert.ok(bio.body.includes('href="/chris-izworski-911/#county-records"'));
  assert.ok(career.body.includes('id="county-records"'));
  for (const {page, body, artist} of [bio, career]) {
    const urls = page.citation.map(r => r.url);
    assert.equal(new Set(urls).size, urls.length);
    for (const key of ['2022-ecc-award-winners', 'webinar-78131', '/911committee/emerging-technology']) {
      assert.ok(urls.some(url => url.includes(key)), key);
    }
    for (const url of urls) {
      assert.ok(body.includes('href="' + url + '"'), url);
      assert.ok(!(artist.sameAs || []).includes(url));
    }
  }
  const report = career.page.citation.find(n => n.url.includes('2026-Annual-Report')).url;
  for (const page of [14, 18]) assert.ok(career.body.includes('href="' + report + '#page=' + page + '"'));
  assert.match(career.body, /Bay County 911 Central Dispatch from 2013 to 2022/);
  assert.match(career.body, /Saginaw County 911 from 2022 to 2025/);
  assert.match(career.body, /joined Prepared in December 2025/);
});
