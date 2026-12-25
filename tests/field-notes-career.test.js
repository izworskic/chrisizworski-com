const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const root = 'https://chrisizworski.com';
const person = root + '/#person';
const read = p => readFileSync('public/' + p, 'utf8');
const graph = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph'];

function entry(map, url) {
  const blocks = read(map).split('<url>').filter(block => block.includes('<loc>' + url + '</loc>'));
  assert.equal(blocks.length, 1, url);
  return blocks[0].split('</url>')[0];
}

function inspect(slug, type) {
  const url = root + '/' + slug + '/';
  const html = read(slug + '/index.html');
  const body = html.slice(html.indexOf('<body'));
  const nodes = graph(html);
  assert.equal(html.match(/<meta name="robots"[^>]*>/g)?.length, 1);
  assert.ok(html.includes('<meta name="robots" content="max-image-preview:large">'));
  const page = nodes.find(n => n['@type'] === type && n.url === url);
  assert.ok(html.includes('rel="canonical" href="' + url + '"'));
  assert.ok(entry('sitemap.xml', url).includes('<lastmod>' + page.dateModified + '</lastmod>'));
  const imageId = (page.primaryImageOfPage || page.image)['@id'];
  const image = nodes.find(n => n['@type'] === 'ImageObject' && n['@id'] === imageId);
  const path = new URL(image.contentUrl).pathname;
  const tag = [...body.matchAll(/<img\b[^>]+>/g)].map(m => m[0]).find(t => t.includes('src="' + path + '"'));
  assert.ok(tag && /alt="[^"]+"/.test(tag), slug);
  for (const dim of ['width', 'height']) {
    assert.ok(tag.includes(dim + '="' + image[dim] + '"'));
    assert.ok(html.includes('property="og:image:' + dim + '" content="' + image[dim] + '"'));
  }
  for (const meta of ['og:image', 'og:image:secure_url', 'twitter:image', 'thumbnail', 'image']) {
    assert.ok(html.includes('="' + meta + '" content="' + image.contentUrl + '"'), meta);
  }
  assert.ok(entry('image-sitemap.xml', url).includes('<image:loc>' + image.contentUrl + '</image:loc>'));
  return { page, image, body, path };
}

test('the blog reuses the credited garden journal photograph and links to its frame', () => {
  const { page, image, body } = inspect('blog', 'Blog');
  const album = graph(read('chris-izworski-photos/index.html')).find(n => n['@type'] === 'ImageGallery');
  const frame = album.hasPart.flatMap(group => group.image).find(n => n.url === root + '/chris-izworski-photos/#frame-021');
  assert.deepEqual(image, frame);
  assert.equal(image.creator['@id'], person);
  assert.equal(page.author['@id'], person);
  assert.ok(body.includes('href="/chris-izworski-photos/#frame-021"'));
  assert.ok(body.includes('href="/heirloom-tomatoes-michigan/#field-note"'));
});

test('county map, visible citations, state award, international nomination and call review agree', () => {
  const { page, image, body, path } = inspect('michigan-911-executive-director', 'WebPage');
  assert.equal(page.about['@id'], person);
  assert.equal(image.about['@id'], person);
  assert.equal(image.creator, undefined);
  assert.equal(image['@id'], page.url + '#county-map');
  assert.deepEqual(image.spatialCoverage.map(c => c.name), ['Bay County, Michigan', 'Saginaw County, Michigan']);
  assert.ok(body.includes('href="/assets/search/chris-izworski-michigan-911-timeline.png"'));
  assert.ok(body.includes('id="county-map"'));
  assert.ok(body.includes('alt="' + image.description.slice(0, -1) + '"'));
  const source = readFileSync('docs/artwork/michigan-911-counties.svg', 'utf8');
  assert.doesNotMatch(source, /<text\b|fips-26000-/);
  for (const county of ['26017', '26145']) {
    assert.ok(source.includes('id="fips-' + county + '-0"'));
    assert.ok(source.includes('xlink:href="#fips-' + county + '-0"'));
  }
  const png = readFileSync('public' + path);
  assert.ok(png.includes('Copyright 2013-2019 Michael Bostock'));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [image.width, image.height]);
  for (const source of page.citation) assert.ok(body.includes('href="' + source.url + '"'));
  assert.match(body, /miapco\.org\/past-award-winners[^<]+<\/a>[^<]+2021 Director award recipient/);
  assert.match(body, /apcointl\.org\/membership\/awards-recognition[^<]+<\/a>[^<]+2022 nominees/);
  assert.ok(read('chris-izworski-911/index.html').includes('id="county-records"'));
  const bio = read('chris-izworski-biography/index.html');
  for (const text of [body, bio]) {
    assert.ok(text.includes('/chris-izworski-911/#county-records'));
    assert.match(text, /WCMU Public Radio<\/a>[^<]+dispatcher reviewed the report and decided/);
    assert.match(text, /joined Prepared in December 2025/);
  }
});
