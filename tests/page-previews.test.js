const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const origin = 'https://chrisizworski.com';
const page = (route, head, body = '<main><h1>Decision</h1><a href="/tools/">Tools</a></main>') =>
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title>\n' +
  '<link rel="canonical" href="' + origin + route + '">\n' + head + '</head><body>' + body + '</body></html>';
const count = (html, key) => (html.match(new RegExp('<meta (?:property|name)="' + key + '"', 'g')) || []).length;
const parent = {
  image: origin + '/assets/tool-images/example.jpg', width: '1200', height: '630', type: 'image/jpeg',
  alt: 'Example of the tool&#x27;s map &amp; list',
};

test('a page with one picture gets the same picture and alt text for the second tag', async () => {
  const {completePreview} = await import('../scripts/complete-page-previews.mjs');
  const image = 'https://www.nps.gov/photo.jpg?a=1&amp;b=2';
  const src = page('/guide/', '<meta property="og:image" content="' + image + '">\n<meta property="og:image:alt" content="A ridge at dusk">\n');
  const out = completePreview(src);
  assert.ok(out.includes('<meta name="twitter:image" content="' + image + '">'), 'the address is copied without a second escape');
  assert.ok(out.includes('<meta name="twitter:image:alt" content="A ridge at dusk">'));
  assert.ok(out.includes('<meta name="twitter:card" content="summary_large_image">'));
  assert.equal(count(out, 'og:image'), 1);
  assert.equal(count(out, 'twitter:image'), 1);
  assert.equal(out.slice(out.indexOf('</head>')), src.slice(src.indexOf('</head>')), 'the body is unchanged');
  assert.equal(completePreview(out), out, 'a second run changes nothing');
  // An existing small card is the page author's choice when the page already had its own picture.
  const small = page('/guide/', '<meta name="twitter:card" content="summary">\n<meta property="og:image" content="' + image + '">\n');
  assert.ok(completePreview(small).includes('<meta name="twitter:card" content="summary">'));
  assert.ok(!completePreview(small).includes('twitter:image:alt'), 'no alt text is invented');
});

test('a page without a picture uses the reviewed parent picture, size, type and alt text', async () => {
  const {completePreview} = await import('../scripts/complete-page-previews.mjs');
  const src = page('/tool/place/', '<meta name="robots" content="index,follow">\n<meta name="twitter:card" content="summary">\n');
  const out = completePreview(src, {parent});
  for (const tag of [
    '<meta property="og:image" content="' + parent.image + '">',
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="' + parent.alt + '">',
    '<meta name="twitter:image" content="' + parent.image + '">',
    '<meta name="twitter:image:alt" content="' + parent.alt + '">',
    '<meta name="twitter:card" content="summary_large_image">',
  ]) assert.ok(out.includes(tag), tag);
  assert.equal(count(out, 'twitter:card'), 1, 'the small card is replaced, not repeated');
  assert.equal(out.slice(out.indexOf('</head>')), src.slice(src.indexOf('</head>')));
  assert.equal(completePreview(out, {parent}), out);
  assert.ok(out.includes('<meta name="robots" content="index,follow">'), 'crawl directives stay as written unless the route is listed');
});

test('existing previews, drafts and markup inside scripts are left alone', async () => {
  const {completePreview, previewOf} = await import('../scripts/complete-page-previews.mjs');
  const both = page('/tool/', '<meta property="og:image" content="' + origin + '/a.jpg">\n<meta name="twitter:image" content="' + origin + '/b.jpg">\n');
  assert.equal(completePreview(both, {parent, large: false}), both);
  const draft = page('/draft/', '<meta name="robots" content="noindex,nofollow">\n');
  assert.equal(completePreview(draft, {parent, large: true}), draft);
  assert.equal(previewOf(draft), null);
  const scripted = page('/tool/place/', '<script>const s = \'<meta property="og:image" content="https://example.org/x.jpg">\';</script>\n' +
    '<!-- <meta name="twitter:image" content="https://example.org/y.jpg"> -->\n');
  const out = completePreview(scripted, {parent});
  assert.ok(out.includes('<meta property="og:image" content="' + parent.image + '">'), 'text inside a script is not a tag');
  assert.equal(completePreview('<p>fragment without a head</p>', {parent}), '<p>fragment without a head</p>');
});

test('listed routes opt in to large image previews once and keep their other directives', async () => {
  const {completePreview} = await import('../scripts/complete-page-previews.mjs');
  const picture = '<meta property="og:image" content="' + origin + '/a.jpg">\n<meta name="twitter:image" content="' + origin + '/a.jpg">\n';
  const bare = completePreview(page('/profile/', picture), {large: true});
  assert.ok(bare.includes('<meta name="robots" content="max-image-preview:large">'));
  const listed = completePreview(page('/profile/', '<meta name="robots" content="index,follow">\n' + picture), {large: true});
  assert.ok(listed.includes('<meta name="robots" content="index,follow,max-image-preview:large">'));
  assert.equal(count(listed, 'robots'), 1);
  assert.equal(completePreview(listed, {large: true}), listed);
  const standard = page('/profile/', '<meta name="robots" content="index,follow,max-image-preview:standard">\n' + picture);
  assert.equal(completePreview(standard, {large: true}), standard, 'a deliberate preview size is not overridden');
});

test('the publisher completes built pages under listed parents and reports stale output', async () => {
  const {publishPreviews} = await import('../scripts/complete-page-previews.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'page-previews-'));
  const put = (file, html) => { fs.mkdirSync(path.dirname(path.join(dir, file)), {recursive: true}); fs.writeFileSync(path.join(dir, file), html); };
  const parentHead = '<meta property="og:image" content="' + parent.image + '">\n<meta property="og:image:alt" content="A map">\n<meta name="twitter:image" content="' + parent.image + '">\n';
  try {
    put('tool/index.html', page('/tool/', parentHead));
    put('tool/place/index.html', page('/tool/place/', ''));
    put('tool/regions/bay.html', page('/tool/regions/bay.html', ''));
    put('tool/copy/index.html', page('/tool/', ''));           // an alternate of another address
    put('other/place/index.html', page('/other/place/', ''));  // no listed parent
    put('profile/index.html', page('/profile/', parentHead));
    const config = {inheritFrom: ['/tool/'], largeImagePreview: ['/profile/']};
    assert.throws(() => publishPreviews({publicDir: dir, config, check: true}), /incomplete/);
    const changed = publishPreviews({publicDir: dir, config});
    assert.deepEqual(changed, ['/profile/', '/tool/place/', '/tool/regions/bay.html']);
    assert.deepEqual(publishPreviews({publicDir: dir, config, check: true}), []);
    assert.ok(!fs.readFileSync(path.join(dir, 'tool/copy/index.html'), 'utf8').includes('og:image'));
    assert.ok(!fs.readFileSync(path.join(dir, 'other/place/index.html'), 'utf8').includes('og:image'));
    assert.throws(() => publishPreviews({publicDir: dir, config: {inheritFrom: ['/other/place/'], largeImagePreview: []}}), /picture and alt text/);
    assert.throws(() => publishPreviews({publicDir: dir, config: {inheritFrom: [], largeImagePreview: ['/missing/']}}), /not published/);
    assert.throws(() => publishPreviews({publicDir: dir, config: {inheritFrom: ['/'], largeImagePreview: []}}), /parent route/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('the reviewed lists name real pages and the build runs the step after the tool pictures', () => {
  const config = JSON.parse(fs.readFileSync('config/page-previews.json', 'utf8'));
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  for (const route of [...config.inheritFrom, ...config.largeImagePreview]) {
    const html = fs.readFileSync(path.join('public', route, 'index.html'), 'utf8');
    assert.ok(html.includes('<link rel="canonical" href="' + origin + route + '">'), route);
    assert.doesNotMatch(html, /<meta name="robots" content="[^"]*noindex/i, route);
  }
  assert.deepEqual([...config.inheritFrom].sort(), config.inheritFrom);
  assert.deepEqual([...config.largeImagePreview].sort(), config.largeImagePreview);
  assert.equal(new Set(config.largeImagePreview).size, config.largeImagePreview.length);
  const steps = pkg.scripts['build:site'].split(' && ');
  const pictures = steps.indexOf('node scripts/publish-tool-images.mjs');
  assert.equal(steps[pictures + 1], 'node scripts/complete-page-previews.mjs');
  assert.ok(pkg.scripts['verify:built'].includes('node scripts/complete-page-previews.mjs --check'));
});
