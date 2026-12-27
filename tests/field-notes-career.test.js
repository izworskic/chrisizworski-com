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

test('the county record and pre-rollout call totals have distinct, visible sources', () => {
  const career = 'chris-izworski-911';
  const volume = 'michigan-911-executive-director';
  const sources = [
    [career, 'https://www.saginawcountymi.gov/media/b3vkmhgm/compiled-2024-minutes.pdf#page=177'],
    [volume, 'https://cms6.revize.com/revize/frankenmuth/document_center/government/2023%20City%20Council%20agenda_minutes/February%207%20Regular%20Meeting.pdf#page=130']
  ];
  for (const [slug, url] of sources) {
    const html = read(slug + '/index.html');
    const page = graph(html).find(n => n.url === root + '/' + slug + '/' && n.dateModified);
    assert.ok(page.citation.some(c => c.url === url));
    assert.ok(html.split('<body')[1].includes('href="' + url + '"'));
    for (const map of slug === career ? ['sitemap.xml', 'sitemap-reputation.xml'] : ['sitemap.xml']) {
      assert.ok(entry(map, page.url).includes('<lastmod>' + page.dateModified + '</lastmod>'));
    }
  }
  const role = read(career + '/index.html');
  assert.ok(role.includes('href="/' + volume + '/#call-volume"'));
  assert.match(role, /8-20-7.*\$6,450,605.*fiscal year 2025/);
  const report = read(volume + '/index.html').split('id="call-volume">')[1].split('<h2')[0];
  assert.match(report, /scope="col">2021[\s\S]*scope="col">2022/);
  const values = [...report.matchAll(/<td>([\d,]+)<\/td>/g)].map(m => Number(m[1].replaceAll(',', '')));
  assert.deepEqual(values, [135369, 128787, 152441, 154537, 287810, 283324]);
  const [a, b, c, d, x, y] = values;
  assert.equal(a + c, x);
  assert.equal(b + d, y);
  for (const change of [x - y, d - c, a - b]) assert.ok(report.includes(change.toLocaleString('en-US')));
  assert.ok(report.includes((100 * d / y).toFixed(1) + '%'));
  assert.match(report, /Both years predate/);
});
