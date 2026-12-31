const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const origin = 'https://chrisizworski.com';
const page = (route, title, head = '') =>
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' + title + '\n' +
  '<link rel="canonical" href="' + origin + route + '">\n' +
  '<meta property="og:title" content="Soo Locks Schedule Today">\n' + head +
  '</head><body><main><h1>Soo Locks Schedule Today</h1><svg><title>Lock chart</title></svg></main></body></html>';
const titleText = html => /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(html.slice(0, html.indexOf('</head>')))[1];

test('a tool title without the byline gains it once and nothing else changes', async () => {
  const {creditTitle} = await import('../scripts/complete-creator-titles.mjs');
  const src = page('/soo-locks/', '<title>Soo Locks Schedule Today: Ships &amp; Map </title>');
  const out = creditTitle(src);
  assert.equal(titleText(out), 'Soo Locks Schedule Today: Ships &amp; Map | Chris Izworski', 'the written title is kept, entities included');
  assert.equal(out.replace(' | Chris Izworski', ''), src.replace('Map </title>', 'Map</title>'), 'only the title text differs');
  assert.ok(out.includes('<meta property="og:title" content="Soo Locks Schedule Today">'), 'the social title is the author\'s');
  assert.ok(out.includes('<h1>Soo Locks Schedule Today</h1>'), 'the heading stays query first');
  assert.ok(out.includes('<svg><title>Lock chart</title></svg>'), 'a chart title in the body is not a page title');
  assert.equal(creditTitle(out), out, 'a second run changes nothing');
});

test('titles that already name him, drafts and pages without a title are left alone', async () => {
  const {creditTitle} = await import('../scripts/complete-creator-titles.mjs');
  for (const title of [
    '<title>Great Lakes Buoys Live | Chris Izworski</title>',
    '<title>Chris Izworski’s Michigan Trout Report</title>',
    '<title>Tools by CHRIS IZWORSKI</title>',
    '<title>  </title>',
    '',
  ]) {
    const src = page('/tool/', title);
    assert.equal(creditTitle(src), src, title || 'no title');
  }
  const draft = page('/lab/', '<title>Pilot Map</title>', '<meta name="robots" content="noindex,follow">\n');
  assert.equal(creditTitle(draft), draft, 'a noindex draft keeps its title');
  const commented = page('/tool/', '<!-- <title>Old Name</title> --><title>Ice Report</title>');
  assert.ok(creditTitle(commented).includes('<!-- <title>Old Name</title> --><title>Ice Report | Chris Izworski</title>'),
    'a title inside a comment is skipped');
});

test('the build names the maker on every page published here and reports the tools hosted elsewhere', async () => {
  const {publishTitles} = await import('../scripts/complete-creator-titles.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creator-titles-'));
  const write = (rel, html) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), {recursive: true});
    fs.writeFileSync(path.join(dir, rel), html);
  };
  write('soo-locks/index.html', page('/soo-locks/', '<title>Soo Locks Schedule Today</title>'));
  write('great-lakes-buoys/index.html', page('/great-lakes-buoys/', '<title>Great Lakes Buoys Live | Chris Izworski</title>'));
  write('michigan-ice/ice-safety.html', page('/michigan-ice/ice-safety.html', '<title>Ice Safety by Thickness</title>'));
  // An alternate address of another page is not this tool's own page.
  write('old-locks/index.html', page('/soo-locks/', '<title>Soo Locks Schedule Today</title>'));
  // A page under a tool is covered whether or not the Tools feed lists it.
  write('soo-locks/plan-your-visit/index.html', page('/soo-locks/plan-your-visit/', '<title>Plan a Soo Locks Visit</title>'));
  // A draft kept out of search keeps its title.
  write('lab/index.html', page('/lab/', '<title>Pilot Map</title>', '<meta name="robots" content="noindex,follow">\n'));
  // A page kept in another folder of this site and served at its public address by an exact rewrite.
  write('synced-national-tools/rockies/index.html', page('/national-tools/rockies/', '<title>Rockies Outdoor Conditions</title>'));
  const rewrites = [
    {source: '/national-tools/rockies', destination: '/synced-national-tools/rockies/index.html'},
    {source: '/national-tools/rockies/', destination: '/synced-national-tools/rockies/index.html'},
    {source: '/national-tools/aurora/', destination: '/api/public-tool-shell?tool=aurora'},
    {source: '/national-tools/:path*', destination: '/synced-national-tools/rockies/index.html'},
    {source: '/national-tools/elk-rut/', destination: 'https://example.vercel.app/elk-rut/index.html'},
  ];
  const rows = ['/soo-locks/', '/great-lakes-buoys/', '/michigan-ice/ice-safety.html', '/old-locks/', '/national-tools/elk-rut/',
    '/national-tools/rockies/', '/national-tools/aurora/']
    .map(p => ({url: origin + p})).concat([{url: 'https://garden.chrisizworski.com/'}, {url: origin + '/soo-locks'}]);
  assert.throws(() => publishTitles({publicDir: dir, rows, rewrites, check: true}), /do not name Chris Izworski in the title: .*\/soo-locks\//);
  const {changed, elsewhere} = publishTitles({publicDir: dir, rows, rewrites});
  assert.deepEqual(changed, ['/michigan-ice/ice-safety.html', '/soo-locks/', '/soo-locks/plan-your-visit/', '/national-tools/rockies/']);
  assert.deepEqual(elsewhere, ['/national-tools/elk-rut/', '/national-tools/aurora/'], 'a tool served by another app is counted, not guessed at');
  assert.equal(titleText(fs.readFileSync(path.join(dir, 'synced-national-tools/rockies/index.html'), 'utf8')), 'Rockies Outdoor Conditions | Chris Izworski');
  const read = rel => titleText(fs.readFileSync(path.join(dir, rel), 'utf8'));
  assert.equal(read('soo-locks/index.html'), 'Soo Locks Schedule Today | Chris Izworski');
  assert.equal(read('michigan-ice/ice-safety.html'), 'Ice Safety by Thickness | Chris Izworski');
  assert.equal(read('old-locks/index.html'), 'Soo Locks Schedule Today');
  assert.equal(read('soo-locks/plan-your-visit/index.html'), 'Plan a Soo Locks Visit | Chris Izworski');
  assert.equal(read('lab/index.html'), 'Pilot Map');
  assert.deepEqual(publishTitles({publicDir: dir, rows, rewrites, check: true}).changed, [], 'the built pages pass the release check');
  fs.rmSync(dir, {recursive: true, force: true});
});

test('a tool hosted by its own app is published with the maker in its title', async t => {
  const handler = require('../api/public-tool-shell');
  const sources = require('../lib/public-tool-sources');
  const canonical = origin + '/national-tools/aurora/';
  const original = '<html><head><title>Northern Lights Tonight Near Me: Local Aurora Forecast</title><link rel="canonical" href="' + canonical +
    '"></head><body><main><h1>Northern Lights Tonight</h1><p>Owner content</p></main></body></html>';
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, sources.aurora);
    return new Response(original, {headers: {'content-type': 'text/html'}});
  });
  const res = {headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, status(s) { this.code = s; return this; }, send(body) { this.body = body; return this; }};
  await handler({method: 'GET', query: {tool: 'aurora'}, url: '/national-tools/aurora/'}, res);
  assert.equal(res.code, 200);
  assert.ok(res.body.includes('<title>Northern Lights Tonight Near Me: Local Aurora Forecast | Chris Izworski</title>'));
  assert.ok(res.body.includes('<h1>Northern Lights Tonight</h1>') && res.body.includes('<p>Owner content</p>'), 'the owner\'s page is otherwise as sent');
});

test('the build and the release check both run the step, and the rule is written down', () => {
  const root = path.resolve(__dirname, '..');
  const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts;
  const build = scripts['build:site'].split(' && ');
  const at = build.indexOf('node scripts/complete-creator-titles.mjs');
  assert.ok(at > build.indexOf('node scripts/complete-page-previews.mjs'), 'titles are completed after every generator and the preview step');
  assert.ok(scripts['verify:built'].split(' && ').includes('node scripts/complete-creator-titles.mjs --check'));
  const rules = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
  assert.ok(rules.includes('scripts/complete-creator-titles.mjs'), 'AGENTS.md section 3 explains why a published title can pass 60 characters');
});

test('page credit preserves other authors, image rights, indexing and the body', async () => {
  const {completeSearchTags} = await import('../lib/creator-metadata.mjs');
  const details = '<meta name="author" content="Guest writer">' +
    '<meta name="robots" content="noindex,follow"><meta property="og:image:alt" content="Photo by a guest">' +
    '<script>const text = \'<meta name="description" content="Not the page">\'</script>';
  const src = page('/privacy/', '<title>Privacy &amp; cookies</title>',
    details + '<meta content="How the site uses cookies." name="description">');
  const out = completeSearchTags(src);
  assert.equal(out, src.replace('cookies</title>', 'cookies | Chris Izworski</title>')
    .replace('<meta content="How the site uses cookies." name="description">', '<meta name="description" content="How the site uses cookies. By Chris Izworski.">'));
  assert.equal(completeSearchTags(out), out);
  const bare = page('/photo/', '<title>A &amp; B "views"</title>', details);
  assert.ok(completeSearchTags(bare).includes('content="A &amp; B &quot;views&quot; | Chris Izworski"'));
  const moved = bare.replace('</head>', '<meta http-equiv="refresh" content="0; url=/"></head>');
  assert.equal(completeSearchTags(moved), moved);
});
