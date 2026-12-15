'use strict';
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = p => fs.readFileSync(p, 'utf8');
const root = 'https://chrisizworski.com';
const routes = {
  'michigan-ice': ['/assets/visual-discovery/michigan-ice-social.jpg', 1200, 630, /Ice-covered Tawas Bay.*January 2024.*Historical NOAA photograph; not current conditions/i],
  'frozen-lighthouses-michigan': ['/assets/frozen-lighthouse-photos/st-joseph-winter-1280.webp', 1280, 851, /St\. Joseph.*2021/i],
  'soo-locks': ['/assets/visual-discovery/soo-locks-social.jpg', 1200, 630, /Historic photograph of Burns Harbor and John J\. Boland.*May 30, 2012/i],
  'michigan-snow-totals': ['/assets/visual-discovery/michigan-snow-totals-social.jpg', 1200, 630, /Heavy snow falls at night.*National Weather Service Marquette.*May 2023.*Daniel Jablonski/i],
  'heirloom-tomatoes-michigan': ['/assets/visual-discovery/heirloom-tomatoes-michigan-social.jpg', 1200, 630, /Yellow heirloom tomatoes.*Freighter View Farms.*Chris Izworski/i],
  'great-lakes-freighter-tracking': ['/assets/visual-discovery/great-lakes-freighter-tracking-social.jpg', 1200, 630, /Archival photograph.*Edgar B\. Speer.*date unknown.*no live vessel positions shown/i],
};

for (const [slug, [asset, width, height, alt]] of Object.entries(routes)) {
  test(slug + ' exposes one dated, representative large preview on its canonical', () => {
    const head = read('public/' + slug + '/index.html').split('</head>')[0];
    const values = prop => [...head.matchAll(new RegExp('<meta property="' + prop + '" content="([^"]+)"', 'g'))].map(m => m[1]);
    assert.equal((head.match(/name="robots"/g) || []).length, 1);
    if (slug === 'michigan-snow-totals') {
      assert.match(head, /<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">/);
    } else {
    assert.match(head, /<meta name="robots" content="max-image-preview:large">/);
    }
    assert.match(head, new RegExp('rel="canonical" href="' + root + '/' + slug + '/"'));
    assert.deepEqual(values('og:image'), [root + asset]);
    assert.deepEqual(values('og:image:type'), [asset.endsWith('.webp') ? 'image/webp' : 'image/jpeg']);
    assert.deepEqual(values('og:image:width'), [String(width)]);
    assert.deepEqual(values('og:image:height'), [String(height)]);
    assert.match(values('og:image:alt')[0], alt);
    assert.ok(fs.statSync('public' + asset).size < 250 * 1024);
  });
}

test('Michigan Ice binds social and Discover images, NOAA rights, creator identity and unchanged safety context', () => {
  const html = read('public/michigan-ice/index.html');
  const head = html.split('</head>')[0];
  const values = pattern => [...head.matchAll(pattern)].map(m => m[1]);
  const alt = 'Ice-covered Tawas Bay, Lake Huron, Michigan, January 2024. Historical NOAA photograph; not current conditions.';
  const social = root + '/assets/visual-discovery/michigan-ice-social.jpg';
  const discover = root + '/assets/visual-discovery/michigan-ice-discover.jpg';

  assert.deepEqual(values(/<meta name="twitter:card" content="([^"]+)"/g), ['summary_large_image']);
  assert.deepEqual(values(/<meta name="twitter:image" content="([^"]+)"/g), [social]);
  assert.deepEqual(values(/<meta name="twitter:image:alt" content="([^"]+)"/g), [alt]);
  assert.deepEqual(values(/<meta property="og:image:alt" content="([^"]+)"/g), [alt]);
  assert.deepEqual(values(/<meta property="og:image" content="([^"]+)"/g), [social]);
  assert.equal((head.match(/name="robots"/g) || []).length, 1);
  assert.match(head, /<meta name="robots" content="max-image-preview:large">/);

  const schemaText = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)][0]?.[1];
  assert.ok(schemaText, 'primary page schema exists');
  const graph = JSON.parse(schemaText)['@graph'];
  const webPage = graph.find(item => item['@type'] === 'WebPage');
  assert.equal(webPage.primaryImageOfPage['@id'], root + '/michigan-ice/#primaryimage');
  const image = graph.find(item => item['@id'] === webPage.primaryImageOfPage['@id']);
  assert.equal(image['@type'], 'ImageObject');
  assert.equal(image.url, discover);
  assert.equal(image.contentUrl, discover);
  assert.equal(image.width, 1200);
  assert.equal(image.height, 675);
  assert.equal(image.encodingFormat, 'image/jpeg');
  assert.equal(image.creator.name, 'Gabrielle Farina');
  assert.equal(image.copyrightHolder.name, 'United States Government');
  assert.match(image.creditText, /NOAA Great Lakes Environmental Research Laboratory/);
  assert.match(image.copyrightNotice, /Public domain/);
  assert.equal(image.acquireLicensePage, 'https://commons.wikimedia.org/wiki/File:Ice_cover_on_Tawas_Bay.jpg');

  const person = graph.find(item => item['@type'] === 'Person');
  assert.equal(person['@id'], 'https://chrisizworski.com/#person');
  assert.match(html, /Built by <a href="https:\/\/chrisizworski\.com\/chris-izworski\/">Chris Izworski<\/a>/);
  assert.match(html, /Gabrielle Farina \/ NOAA Great Lakes Environmental Research Laboratory/);
  assert.match(html, /Historical image; not current conditions/);
  assert.match(html, /No ice is safe ice\./);
  assert.match(html, /Everything here is context for the drive, not permission to walk out\./);
  assert.match(html, /\/michigan-ice\/ice\.js/);
  assert.match(html, /seasonal-field-desk\.css/);

  const catalog = JSON.parse(read('config/visual-discovery.json'));
  const entry = catalog.entries.find(item => item.id === 'michigan-ice');
  assert.ok(entry, 'Michigan Ice Visual Discovery catalog entry exists');
  assert.equal(entry.ownerRepository, 'izworskic/michigan-ice-report');
  for (const [role, dimensions] of [['social', [1200, 630]], ['discover', [1200, 675]]]) {
    const spec = entry.outputs[role];
    const bytes = fs.readFileSync('public' + spec.path);
    assert.deepEqual(spec.size, dimensions);
    assert.equal(bytes.length, spec.bytes, role + ' manifest byte count');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), spec.sha256, role + ' manifest SHA-256');
    assert.ok(bytes.length < 250 * 1024, role + ' remains under preview size limit');
  }
  assert.equal(entry.evidence.centralThumbnailReview.result, 'PASS');
});

test('Soo Locks binds its separate 16:9 Discover image to the accepted source manifest', () => {
  const html = read('public/soo-locks/index.html');
  const head = html.split('</head>')[0];
  const values = pattern => [...head.matchAll(pattern)].map(m => m[1]);
  const ogImages = values(/<meta property="og:image" content="([^"]+)"/g);
  const twitterImages = values(/<meta name="twitter:image" content="([^"]+)"/g);
  assert.deepEqual(ogImages, [root + '/assets/visual-discovery/soo-locks-social.jpg']);
  assert.deepEqual(twitterImages, ogImages);
  assert.deepEqual(values(/<meta name="twitter:image:alt" content="([^"]+)"/g), [
    'Historic photograph of Burns Harbor and John J. Boland waiting at the Soo Locks on May 30, 2012; USACE photo by Michelle Hill.',
  ]);
  assert.doesNotMatch(head, /og-card\.png/);

  const schemaText = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)][0]?.[1];
  assert.ok(schemaText, 'primary page schema exists');
  const graph = JSON.parse(schemaText)['@graph'];
  const webPage = graph.find(item => item['@type'] === 'WebPage');
  assert.equal(webPage.primaryImageOfPage['@id'], root + '/soo-locks/#primaryimage');
  const image = graph.find(item => item['@id'] === webPage.primaryImageOfPage['@id']);
  assert.equal(image['@type'], 'ImageObject');
  assert.equal(image.url, root + '/assets/visual-discovery/soo-locks-discover.jpg');
  assert.equal(image.contentUrl, image.url);
  assert.equal(image.width, 1200);
  assert.equal(image.height, 675);
  assert.equal(image.creator.name, 'Michelle Hill');

  const catalog = JSON.parse(read('config/visual-discovery.json'));
  const entry = catalog.entries.find(item => item.id === 'soo-locks');
  assert.ok(entry, 'Soo Locks manifest entry exists');
  for (const role of ['social', 'discover']) {
    const spec = entry.outputs[role];
    const bytes = fs.readFileSync('public' + spec.path);
    assert.equal(bytes.length, spec.bytes, role + ' manifest byte count');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), spec.sha256, role + ' manifest SHA-256');
  }
  assert.match(html, /Photograph by Michelle Hill, U\.S\. Army Corps of Engineers Detroit District/);
});


test('Michigan Snow Totals binds its separate Discover image to the source and integrity manifest', () => {
  const html = read('public/michigan-snow-totals/index.html');
  const head = html.split('</head>')[0];
  const values = pattern => [...head.matchAll(pattern)].map(m => m[1]);
  const ogImages = values(/<meta property="og:image" content="([^"]+)"/g);
  const twitterImages = values(/<meta name="twitter:image" content="([^"]+)"/g);
  assert.deepEqual(ogImages, [root + '/assets/visual-discovery/michigan-snow-totals-social.jpg']);
  assert.deepEqual(twitterImages, ogImages);
  assert.deepEqual(values(/<meta name="twitter:image:alt" content="([^"]+)"/g), [
    "Heavy snow falls at night around the National Weather Service Marquette office during the May 2023 Upper Peninsula snowstorm; photo by Daniel Jablonski.",
  ]);
  assert.deepEqual(values(/<meta property="og:image:type" content="([^"]+)"/g), ['image/jpeg']);
  assert.deepEqual(values(/<meta property="og:image:width" content="([^"]+)"/g), ['1200']);
  assert.deepEqual(values(/<meta property="og:image:height" content="([^"]+)"/g), ['630']);
  assert.doesNotMatch(head, /og-image\.png/);

  const schemaText = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)][0]?.[1];
  assert.ok(schemaText, 'primary page schema exists');
  const graph = JSON.parse(schemaText)['@graph'];
  const webPage = graph.find(item => item['@type'] === 'WebPage');
  assert.equal(webPage.primaryImageOfPage['@id'], root + '/michigan-snow-totals/#primaryimage');
  const image = graph.find(item => item['@id'] === webPage.primaryImageOfPage['@id']);
  assert.equal(image['@type'], 'ImageObject');
  assert.equal(image.url, root + '/assets/visual-discovery/michigan-snow-totals-discover.jpg');
  assert.equal(image.contentUrl, image.url);
  assert.equal(image.width, 1200);
  assert.equal(image.height, 675);
  assert.equal(image.creator.name, 'Daniel Jablonski');
  assert.equal(image.creditText, 'Photo by Daniel Jablonski, National Weather Service Marquette.');
  assert.match(image.copyrightNotice, /Public domain/);
  assert.equal(image.caption, "The National Weather Service Marquette office and a snow-covered evergreen during the May 2023 Upper Peninsula snowstorm.");
  assert.equal(image.description, "Heavy snow falls at night around the National Weather Service Marquette office during the May 2023 Upper Peninsula snowstorm; photo by Daniel Jablonski.");

  const catalog = JSON.parse(read('config/visual-discovery.json'));
  const entry = catalog.entries.find(item => item.id === 'michigan-snow-totals');
  assert.ok(entry, 'Michigan Snow Totals manifest entry exists');
  assert.equal(entry.status, 'approved-source-candidate');
  const source = fs.readFileSync('public/' + entry.source);
  assert.equal(source.length, entry.sourceBytes, 'source master manifest byte count');
  assert.equal(createHash('sha256').update(source).digest('hex'), entry.sourceSha256, 'source master manifest SHA-256');
  for (const role of ['social', 'discover']) {
    const spec = entry.outputs[role];
    const bytes = fs.readFileSync('public' + spec.path);
    assert.equal(bytes.length, spec.bytes, role + ' manifest byte count');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), spec.sha256, role + ' manifest SHA-256');
  }
});

test('Heirloom Tomatoes binds its owner-authored social image and separate Discover image to the source manifest', () => {
  const html = read('public/heirloom-tomatoes-michigan/index.html');
  const head = html.split('</head>')[0];
  const values = pattern => [...head.matchAll(pattern)].map(m => m[1]);
  const ogImages = values(/<meta property="og:image" content="([^"]+)"/g);
  const twitterImages = values(/<meta name="twitter:image" content="([^"]+)"/g);
  const alt = 'Yellow heirloom tomatoes and a green fruit ripening on the vine at Freighter View Farms in Bay City, Michigan; photo by Chris Izworski.';
  assert.deepEqual(ogImages, [root + '/assets/visual-discovery/heirloom-tomatoes-michigan-social.jpg']);
  assert.deepEqual(twitterImages, ogImages);
  assert.deepEqual(values(/<meta property="og:image:secure_url" content="([^"]+)"/g), ogImages);
  assert.deepEqual(values(/<meta property="og:image:type" content="([^"]+)"/g), ['image/jpeg']);
  assert.deepEqual(values(/<meta property="og:image:width" content="([^"]+)"/g), ['1200']);
  assert.deepEqual(values(/<meta property="og:image:height" content="([^"]+)"/g), ['630']);
  assert.deepEqual(values(/<meta property="og:image:alt" content="([^"]+)"/g), [alt]);
  assert.deepEqual(values(/<meta name="twitter:image:alt" content="([^"]+)"/g), [alt]);
  assert.deepEqual(values(/<meta name="twitter:card" content="([^"]+)"/g), ['summary_large_image']);
  assert.match(head, /<meta name="robots" content="max-image-preview:large">/);
  assert.ok(!head.includes('chris-izworski-gardening.jpg'));
  assert.ok(!head.includes('fresh-harvested-tomatoes.jpg'));
  assert.deepEqual(values(/<meta name="thumbnail" content="([^"]+)"/g), [root + '/assets/visual-discovery/heirloom-tomatoes-michigan-social.jpg']);
  assert.deepEqual(values(/<meta itemprop="image" content="([^"]+)"/g), [root + '/assets/visual-discovery/heirloom-tomatoes-michigan-discover.jpg']);

  const scriptOpen = '<script type="application/ld+json">';
  const scriptStart = html.indexOf(scriptOpen);
  const scriptEnd = html.indexOf('</script>', scriptStart);
  assert.ok(scriptStart >= 0 && scriptEnd > scriptStart, 'primary page schema exists');
  const graph = JSON.parse(html.slice(scriptStart + scriptOpen.length, scriptEnd))['@graph'];
  const article = graph.find(item => item['@type'] === 'Article');
  const webPage = graph.find(item => item['@type'] === 'WebPage');
  const imageId = root + '/heirloom-tomatoes-michigan/#primaryimage';
  assert.equal(article.image['@id'], imageId);
  assert.equal(webPage.primaryImageOfPage['@id'], imageId);
  const image = graph.find(item => item['@id'] === imageId);
  assert.equal(image['@type'], 'ImageObject');
  assert.equal(image.url, root + '/assets/visual-discovery/heirloom-tomatoes-michigan-discover.jpg');
  assert.equal(image.contentUrl, image.url);
  assert.equal(image.encodingFormat, 'image/jpeg');
  assert.equal(image.width, 1200);
  assert.equal(image.height, 675);
  assert.equal(image.creator.name, 'Chris Izworski');
  assert.equal(image.copyrightHolder.name, 'Chris Izworski');
  assert.equal(image.creditText, 'Photo by Chris Izworski, Freighter View Farms.');
  assert.match(image.copyrightNotice, /Copyright © Chris Izworski/);
  assert.equal(image.caption, 'Yellow heirloom tomatoes ripening on the vine at Freighter View Farms in Bay City, Michigan.');
  assert.match(image.description, /yellow and green heirloom tomatoes ripening on the vine/);
  assert.equal(image.contentLocation.name, 'Freighter View Farms, Bay City, Michigan');
  assert.equal(image.representativeOfPage, true);
  assert.equal(image.name, alt, 'JSON-LD ImageObject carries the catalog alt text');
  assert.ok(!JSON.stringify(graph).includes('fresh-harvested-tomatoes.jpg'), 'old source photo must not remain in JSON-LD preview metadata');
  assert.equal(image.dateCreated, undefined, 'do not invent a capture date when the source does not document one');
  assert.equal(image.license, undefined, 'do not invent a third-party license for owner-authored photography');
  assert.ok(html.includes('Featured photograph by Chris Izworski, Freighter View Farms.'));
  assert.ok(html.includes('href="/chris-izworski-photos/"'));

  const catalog = JSON.parse(read('config/visual-discovery.json'));
  const entry = catalog.entries.find(item => item.id === 'heirloom-tomatoes-michigan');
  assert.ok(entry, 'Heirloom Tomatoes manifest entry exists');
  assert.equal(entry.status, 'approved-source-candidate');
  assert.equal(entry.source, 'assets/garden/chris-izworski-fresh-harvested-tomatoes.jpg');
  assert.deepEqual(entry.sourceDimensions, [1280, 963]);
  assert.equal(entry.sourceBytes, 160249);
  assert.match(entry.date, /NOT VERIFIED/);
  assert.match(entry.rights, /Owner-authored photograph by Chris Izworski/);
  assert.equal(entry.sourcePage, 'https://chrisizworski.com/chris-izworski-photos/');
  assert.equal(image.name, entry.alt, 'ImageObject name matches catalog alt');
  assert.equal(image.caption, entry.caption, 'ImageObject caption matches catalog');
  assert.equal(image.description, entry.description, 'ImageObject description matches catalog');
  assert.equal(image.creditText, entry.creditText, 'ImageObject credit matches catalog');
  assert.equal(image.copyrightNotice, entry.copyrightNotice, 'ImageObject rights notice matches catalog');
  assert.equal(image.copyrightHolder.name, entry.copyrightHolder, 'ImageObject copyright holder matches catalog');
  assert.equal(entry.evidence.thumbnailReview, 'pass');
  assert.deepEqual(entry.evidence.thumbnailWidths, [160, 390, 600]);
  const source = fs.readFileSync('public/' + entry.source);
  assert.equal(source.length, entry.sourceBytes, 'source master manifest byte count');
  assert.equal(createHash('sha256').update(source).digest('hex'), entry.sourceSha256, 'source master manifest SHA-256');
  for (const [role, size] of [['social', [1200, 630]], ['discover', [1200, 675]]]) {
    const spec = entry.outputs[role];
    assert.deepEqual(spec.size, size);
    const bytes = fs.readFileSync('public' + spec.path);
    assert.equal(bytes.length, spec.bytes, role + ' manifest byte count');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), spec.sha256, role + ' manifest SHA-256');
  }
});

test('preview opt-in does not reach the protected deployment, APIs or a noindex pilot', () => {
  const headers = JSON.parse(read('vercel.json')).headers;
  const robotHeaders = r => r.headers.filter(h => h.key.toLowerCase() === 'x-robots-tag').map(h => h.value);
  assert.ok(headers.some(r => r.source === '/api/(.*)' && robotHeaders(r).some(v => /noindex/.test(v))));
  assert.ok(headers.some(r => r.has?.some(h => h.type === 'host' && h.value.includes('vercel')) && robotHeaders(r).some(v => /noindex/.test(v))));
  assert.ok(headers.every(r => robotHeaders(r).every(v => !/max-image-preview:large/.test(v)) || r.source !== '/(.*)'));
  const pilot = read('public/cuyahoga-freighter-watch/index.html').split('</head>')[0];
  assert.match(pilot, /name="robots" content="noindex,follow"/);
  assert.doesNotMatch(pilot, /max-image-preview:large/);
});

test('the generated ice preview belongs only to the hub, not its child pages', () => {
  const dir = 'public/michigan-ice';
  const children = fs.readdirSync(dir, { recursive: true })
    .filter(p => p.endsWith('.html') && p !== 'index.html');
  assert.ok(children.length > 0);
  for (const file of children) {
    const head = read(dir + '/' + file).split('</head>')[0];
    assert.doesNotMatch(head, /max-image-preview:large|michigan-ice-cover-historical-2025-02-21/);
  }
});
