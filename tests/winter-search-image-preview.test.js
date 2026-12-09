'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = p => fs.readFileSync(p, 'utf8');
const root = 'https://chrisizworski.com';
const routes = {
  'michigan-ice': ['/assets/search/michigan-ice-cover-historical-2025-02-21.jpg', 1280, 720, /historical.*2025/i],
  'frozen-lighthouses-michigan': ['/assets/frozen-lighthouse-photos/st-joseph-winter-1280.webp', 1280, 851, /St\. Joseph.*2021/i],
};

for (const [slug, [asset, width, height, alt]] of Object.entries(routes)) {
  test(slug + ' exposes one dated, representative large preview on its canonical', () => {
    const head = read('public/' + slug + '/index.html').split('</head>')[0];
    const values = prop => [...head.matchAll(new RegExp('<meta property="' + prop + '" content="([^"]+)"', 'g'))].map(m => m[1]);
    assert.equal((head.match(/name="robots"/g) || []).length, 1);
    assert.match(head, /<meta name="robots" content="max-image-preview:large">/);
    assert.match(head, new RegExp('rel="canonical" href="' + root + '/' + slug + '/"'));
    assert.deepEqual(values('og:image'), [root + asset]);
    assert.deepEqual(values('og:image:type'), [asset.endsWith('.webp') ? 'image/webp' : 'image/jpeg']);
    assert.deepEqual(values('og:image:width'), [String(width)]);
    assert.deepEqual(values('og:image:height'), [String(height)]);
    assert.match(values('og:image:alt')[0], alt);
    assert.ok(fs.statSync('public' + asset).size < 250 * 1024);
  });
}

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
