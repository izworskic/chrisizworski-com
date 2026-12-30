const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { applyToolImage } = require('../lib/tool-images.js');
const catalog = require('../config/tool-images.json');
const origin = 'https://chrisizworski.com';
const author = origin + '/#person';
const profile = origin + '/chris-izworski/';
const read = path => readFileSync(path, 'utf8');
const page = slug => read('public/' + slug + '/index.html');
const nodes = html => [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
  .flatMap(m => { const doc = JSON.parse(m[1]); return doc['@graph'] || doc; });

test('reviewed tool credits and author references survive static image publication', () => {
  const reviewed = catalog.filter(p => p.linkToolCredit || p.identifyToolAuthor);
  assert.ok(reviewed.length >= 23);
  for (const p of reviewed) {
    assert.notEqual(p.file, 'shell');
    const source = read(p.file);
    const html = applyToolImage(source, [p]);
    assert.equal(applyToolImage(html, [p]), html, p.id);
    if (p.linkToolCredit) {
      const body = html.split('</head>')[1].replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
      assert.ok(body.includes('href="' + profile + '"') || body.includes('href="/chris-izworski/"'), p.id);
    }
    if (p.identifyToolAuthor) {
      const graph = nodes(html);
      assert.ok(graph.some(n => n['@id'] === author && n['@type'] === 'Person' && n.name === 'Chris Izworski'), p.id);
      assert.ok(graph.some(n => n['@type'] === 'WebPage' && n.author?.['@id'] === author), p.id);
    }
  }
});

test('reviewed image markup respects other contributors and indexing restrictions', () => {
  const spec = catalog.find(p => p.linkToolCredit && p.identifyToolAuthor);
  const by = {'@type':'Person', name:'Another writer'};
  const doc = {'@type':'WebPage', url:spec.canonical, author:by};
  const html = '<head><title>Example</title><meta name="description" content="Story">' +
    '<link rel="canonical" href="' + spec.canonical + '"><script type="application/ld+json">' +
    JSON.stringify(doc) + '</script></head><body></body>';
  assert.deepEqual(nodes(applyToolImage(html, [spec]))[0].author, by);
  for (const policy of ['noindex', 'noimageindex', 'nofollow']) {
    const blocked = html.replace('<head>', '<head><meta name="robots" content="' + policy + '">');
    assert.equal(applyToolImage(blocked, [spec]), blocked);
  }
});

test('each shared JPEG card identifies its actual media type and file signature', () => {
  for (const slug of ['chris-izworski-trout-fishing',
    'chris-izworski-save-our-shoreline', 'great-lakes-birding']) {
    const html = page(slug);
    const image = new URL(html.match(/property="og:image" content="([^"]+)"/)[1]);
    assert.equal(image.origin, origin);
    assert.equal(readFileSync('public' + image.pathname).subarray(0, 3).toString('hex'), 'ffd8ff', slug);
    assert.match(html, /property="og:image:type" content="image\/jpeg"/);
  }
});

test('riverbank image is visible, credited and linked to the right page and person', () => {
  const id = origin + '/assets/outdoor-journal/chris-izworski-riverbank-catch.webp';
  for (const slug of ['chris-izworski-trout-fishing', 'chris-izworski-trout-rivers']) {
    const html = page(slug);
    const graph = nodes(html);
    const image = graph.find(n => n.contentUrl === id);
    assert.equal(image.about['@id'], author);
    assert.equal(image.creditText, 'Chris Izworski collection');
    assert.ok(html.includes('src="' + new URL(id).pathname + '"'));
    assert.ok(graph.some(n => (n.primaryImageOfPage || n.image)?.['@id'] === id));
  }
});

test('garden shelf and ski bylines go to pages, and career dates cite the county record', () => {
  assert.match(read('public/index.html'), /href="\/michigan-gardening\/"[^>]*data-placement="home-shelf-garden"/);
  for (const text of [page('michigan-ski-hills'), read('scripts/generate-michigan-ski-pages.mjs')]) {
    assert.ok(text.includes('rel="author" href="' + profile + '"'));
    assert.ok(!text.includes('rel="author" href="' + author + '"'));
  }
  for (const slug of ['chris-izworski-biography','timeline']) {
    assert.match(page(slug), /January 24, 2013/);
    assert.ok(page(slug).includes('href="https://www.baycountymi.gov/Documents/Departments/Board%20of%20Commissioners/Board%20Meeting%20Results/Agenda%20and%20Minutes/2013/Agenda/02-12-13%20Results.pdf#page=24"'), slug);
  }
});

test('shoreline profile uses the original Saginaw Bay scene and credit everywhere', () => {
  const slug = 'chris-izworski-save-our-shoreline';
  const html = page(slug);
  const graph = nodes(html);
  const profilePage = graph.find(n => n['@id'] === origin + '/' + slug + '/');
  const photo = graph.find(n => n['@type'] === 'ImageObject');
  const journal = page('chris-izworski-photos');
  const original = nodes(journal).flatMap(n => n.hasPart || []).flatMap(section => section.image || [])
    .find(n => n['@id'] === origin + '/chris-izworski-photos/#image-127');
  assert.ok(original);
  assert.deepEqual(photo, original);
  assert.equal(profilePage.primaryImageOfPage['@id'], photo['@id']);
  assert.equal(photo.creator['@id'], author);
  assert.equal(photo.creditText, 'Chris Izworski · Freighter View Farms');
  const figure = html.match(/<figure class="bay-photo">([\s\S]*?)<\/figure>/)[1];
  assert.ok(figure.includes('src="' + new URL(photo.contentUrl).pathname + '"'));
  assert.ok(figure.includes('width="1280" height="853"'));
  assert.ok(figure.includes('/chris-izworski-photos/#frame-127'));
  assert.match(figure, /Photograph by .*Chris Izworski/);
  for (const key of ['og:image', 'twitter:image', 'thumbnail', 'image']) {
    assert.ok(html.includes('"' + key + '" content="' + photo.contentUrl + '"'), key);
  }
  const map = read('public/image-sitemap.xml').split('<url>').find(x => x.includes('<loc>' + profilePage.url + '</loc>'));
  assert.ok(map.split('</url>')[0].includes('<image:loc>' + photo.contentUrl + '</image:loc>'));
  assert.doesNotMatch(html, /noimageindex|noindex|nofollow/);
});
