import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const site = 'https://chrisizworski.com';
const path = '/outdoor-photo-journal/';
const file = p => readFileSync(new URL('../public' + p, import.meta.url));
const read = p => file(p).toString('utf8');
const page = read(path + 'index.html');
const gallery = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(node => node['@type'] === 'ImageGallery');
const imageMap = read('/image-sitemap.xml');
const block = (xml, url) => xml.split('<url>').find(s => s.includes('<loc>' + site + url + '</loc>'))?.split('</url>')[0];

test('outdoor photographs have plain links, accurate credits, matching previews and a single file address per frame', () => {
  const records = gallery.image;
  const ids = new Set(records.map(p => p.contentUrl));
  assert.equal(ids.size, 23);
  assert.deepEqual(gallery.hasPart.map(section => section.image.length), [6, 7, 5, 4]);
  assert.equal(records.length, ids.size);
  assert.equal(page.match(/<figure /g).length, records.length);
  assert.ok(page.includes('rel="canonical" href="' + site + path + '"'));
  assert.ok(page.includes('max-image-preview:large'));
  assert.ok(page.includes('property="og:image" content="' + gallery.primaryImageOfPage['@id'] + '"'));
  assert.ok(page.includes('name="twitter:image" content="' + gallery.primaryImageOfPage['@id'] + '"'));
  assert.deepEqual(new Set([gallery.primaryImageOfPage, ...gallery.hasPart.flatMap(s => s.image)].map(i => i['@id'])), ids);
  const entries = [...block(imageMap, path).matchAll(/<image:loc>(.+?)<\/image:loc>/g)].map(m => m[1]);
  assert.equal(entries.length, ids.size);
  assert.deepEqual(new Set(entries), ids);
  const hashes = new Set();
  for (const image of records) {
    const src = new URL(image.contentUrl).pathname;
    assert.equal(image.contentUrl, site + src);
    assert.equal(image.about['@id'], site + '/#person');
    assert.equal(image.creditText, 'Chris Izworski collection');
    assert.ok(page.includes('id="' + image.url.split('#')[1] + '"'));
    const figure = page.split('id="' + image.url.split('#')[1] + '"')[1].split('</figure>')[0];
    assert.ok(figure.includes('class="original" href="' + src + '"><img src="' + src + '" width="' + image.width + '" height="' + image.height + '" alt="' + image.name + '"'));
    assert.ok(figure.includes('<figcaption>' + image.caption));
    const bytes = file(src);
    hashes.add(createHash('sha256').update(bytes).digest('hex'));
    if (src.startsWith('/assets/outdoor-journal/')) {
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
      for (let i = 12; i < bytes.length;) {
        const chunk = bytes.toString('ascii', i, i + 4);
        assert.ok(['VP8 ', 'VP8L', 'VP8X', 'ALPH'].includes(chunk), src + ' unexpected metadata or animation');
        const n = bytes.readUInt32LE(i + 4);
        i += 8 + n + (n % 2);
      }
    } else {
      assert.ok(read('/chris-izworski-photos/index.html').split('id="frame-156"')[1].split('</figure>')[0].includes(src));
    }
  }
  assert.equal(hashes.size, records.length);
  assert.doesNotMatch(page, /photos\.google\.com|googleusercontent\.com|GPSLatitude|GPSLongitude|PXL_\d/);
});

test('the water chapter includes the lakeside catch and the visible totals match the gallery', () => {
  const water = gallery.hasPart.find(section => section.url.endsWith('#water'));
  const lake = gallery.image.find(image => image.url.endsWith('#lakeside-catch'));
  assert.ok(lake && water.image.some(image => image['@id'] === lake.contentUrl));
  assert.deepEqual([lake.width, lake.height], [1536, 1152]);
  const chapter = page.split('id="water"')[1].split('</section>')[0];
  assert.ok(chapter.includes('id="lakeside-catch"'));
  assert.ok(chapter.includes(water.image.length + ' photographs</p>'));
  assert.ok(page.includes(gallery.image.length + ' photographs across four chapters'));
  assert.ok(gallery.description.includes(gallery.image.length + ' photographs'));
  for (const name of ['description', 'og:description', 'twitter:description']) {
    assert.ok(page.includes('"' + name + '" content="' + gallery.description + '"'), name);
  }
});

test('journal links, linked photographs and dates stay in sync', () => {
  for (const route of [path, '/chris-izworski-author/', '/chris-izworski-photos/', '/chris-izworski-trout-rivers/', '/michigan-paddling/', '/michigan-trout-streams/', '/chris-izworski-freighter-view-farms/']) {
    const html = read(route + 'index.html');
    if (route !== path) assert.ok(html.includes('href="' + path));
    for (const [, id] of html.matchAll(/href="\/outdoor-photo-journal\/#([^"]+)"/g)) assert.ok(page.includes('id="' + id + '"'));
    for (const [, src] of html.matchAll(/<img [^>]*src="(\/assets\/outdoor-journal\/[^"]+)"/g))
      assert.ok(block(imageMap, route).includes('<image:loc>' + site + src + '</image:loc>'));
    for (const map of ['/sitemap.xml', '/sitemap-reputation.xml']) {
      if (map.includes('reputation') && route === '/michigan-paddling/') continue;
      const date = html.match(/"dateModified":\s*"([0-9-]+)"/)[1];
      assert.ok(block(read(map),route).includes('<lastmod>' + date + '</lastmod>'), route);
    }
  }
});

test('five related pages display six distinct photographs from the journal at the same addresses', () => {
  const addresses = new Set();
  for (const slug of ['michigan-paddling', 'chris-izworski-trout-rivers', 'chris-izworski-author', 'michigan-trout-streams', 'chris-izworski-freighter-view-farms']) {
    const html = read('/' + slug + '/index.html');
    const graph = JSON.parse(html.split('<script type="application/ld+json">')[1].split('</script>')[0])['@graph'];
    const photos = graph.filter(obj => obj['@type'] === 'ImageObject' && obj.contentUrl?.startsWith(site + '/assets/outdoor-journal/'));
    assert.equal(photos.length, slug === 'chris-izworski-trout-rivers' ? 2 : 1, slug);
    for (const photo of photos) {
      assert.deepEqual(photo, gallery.image.find(obj => obj.contentUrl === photo.contentUrl));
      const src = new URL(photo.contentUrl).pathname;
      const tag = [...html.matchAll(/<img\b[^>]*>/g)].map(m => m[0])
        .find(t => t.includes('src="' + src + '"'));
      assert.ok(tag, slug + ' ' + src);
      const lead = (slug === 'chris-izworski-trout-rivers' && photo.url.endsWith('#riverbank-catch')) ||
        (slug === 'michigan-trout-streams' && photo.url.endsWith('#trout-below-rapids'));
      for (const attr of ['width="' + photo.width + '"', 'height="' + photo.height + '"',
                          lead ? 'fetchpriority="high"' : 'loading="lazy"'])
        assert.ok(tag.includes(attr), slug + ' ' + attr);
      if (lead) assert.doesNotMatch(tag, /loading="lazy"/);
      const altName = photo.name.startsWith('Chris ') && !photo.name.startsWith('Chris Izworski ') ? photo.name.replace('Chris ', 'Chris Izworski ') : photo.name;
      assert.ok(tag.includes('alt="' + photo.name + '"') || tag.includes('alt="' + altName + '"'), slug + ' alt');
      assert.ok(html.includes('href="' + photo.url.slice(site.length) + '"'), slug);
      addresses.add(src);
    }
    if (slug === 'chris-izworski-trout-rivers') {
      assert.deepEqual(photos.map(photo => photo.url.split('#').at(-1)).sort(),
        ['canoe-catch', 'riverbank-catch']);
    }
  }
  assert.equal(addresses.size, 6);
});

test('the two fishing guides share the actual lead frame with the journal and preview services', () => {
  for (const [route, frame] of [
    ['/chris-izworski-trout-rivers/', 'riverbank-catch'],
    ['/michigan-trout-streams/', 'trout-below-rapids']
  ]) {
    const html = read(route + 'index.html');
    const photo = gallery.image.find(item => item.url.endsWith('#' + frame));
    const src = new URL(photo.contentUrl).pathname;
    const graph = JSON.parse(html.split('<script type="application/ld+json">')[1].split('</script>')[0])['@graph'];
    const guide = graph.find(n => n['@type'] === 'WebPage' && n.url === site + route);
    assert.equal(guide.primaryImageOfPage['@id'], photo.contentUrl);
    assert.equal(guide.author['@id'], site + '/#person');
    assert.equal(guide.publisher['@id'], site + '/#person');
    const images = [...html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map(m => site + m[1]);
    assert.equal(images[0], photo.contentUrl);
    const listed = [...block(imageMap, route).matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map(m => m[1]);
    assert.deepEqual(listed, images);
    assert.ok(html.includes('href="' + src + '"'));
    assert.ok(html.includes('max-image-preview:large'));
    const tags = [...html.matchAll(/<meta (?:name|property|itemprop)="([^"]+)" content="([^"]*)"/g)];
    for (const [key, value] of Object.entries({
      'og:image': photo.contentUrl, 'og:image:secure_url': photo.contentUrl,
      'twitter:image': photo.contentUrl, thumbnail: photo.contentUrl, image: photo.contentUrl,
      'og:image:alt': photo.name, 'twitter:image:alt': photo.name, 'og:image:type': photo.encodingFormat,
      'og:image:width': photo.width, 'og:image:height': photo.height
    })) {
      assert.deepEqual(tags.filter(m => m[1] === key).map(m => m[2]), [String(value)], route + key);
    }
    assert.match(html, /href="https:\/\/www\.michigan\.gov\/dnr\/things-to-do\/fishing\/fishing-regulations"/);
    assert.doesNotMatch(html, /June 12 opener|2026 opener weekend|michigan-trout-report\.vercel\.app/);
  }
});

test('journal notes link each photograph to its guide without replacing the viewer caption or credit', () => {
  const guides = {
    'wooden-paddle': '/michigan-paddling/#field-photographs',
    'catfish-from-a-boat': '/great-lakes-fish/#catfish-tail',
    'waterfall-overlook': '/upper-peninsula-waterfalls/#field-photographs',
    'forest-trail': '/michigan-destinations/#field-photographs',
    'guitar-at-camp': '/lake-superior-provincial-park/#field-photographs',
    'colonial-michilimackinac': 'https://www.mackinacparks.com/attraction/colonial-michilimackinac/'
  };
  for (const [id, href] of Object.entries(guides)) {
    const photo = gallery.image.find(p => p.url.endsWith('#' + id));
    const figure = page.split('id="' + id + '"')[1].split('</figure>')[0];
    const caption = figure.split('<figcaption>')[1].split('</figcaption>')[0];
    assert.ok(caption.startsWith(photo.caption + '<span class="art-credit" hidden>' + photo.creditText + '</span>'), id);
    const link = caption.match(/<span class="photo-note">[^<]*<a href="([^"]+)">([^<]+)<\/a>/);
    assert.equal(link?.[1], href, id);
    assert.ok(link[2].trim().length > 0, id);
  }
});
