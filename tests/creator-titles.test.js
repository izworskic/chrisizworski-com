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

test('the build names the maker on every tool page published here and reports the rest', async () => {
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
  // A page that is not in the Tools feed is outside this rule.
  write('privacy/index.html', page('/privacy/', '<title>Privacy</title>'));
  const rows = ['/soo-locks/', '/great-lakes-buoys/', '/michigan-ice/ice-safety.html', '/old-locks/', '/national-tools/elk-rut/']
    .map(p => ({url: origin + p})).concat([{url: 'https://garden.chrisizworski.com/'}, {url: origin + '/soo-locks'}]);
  assert.throws(() => publishTitles({publicDir: dir, rows, check: true}), /do not name Chris Izworski in the title: \/soo-locks\//);
  const {changed, elsewhere} = publishTitles({publicDir: dir, rows});
  assert.deepEqual(changed, ['/soo-locks/', '/michigan-ice/ice-safety.html']);
  assert.deepEqual(elsewhere, ['/national-tools/elk-rut/'], 'a tool served by another app is counted, not guessed at');
  const read = rel => titleText(fs.readFileSync(path.join(dir, rel), 'utf8'));
  assert.equal(read('soo-locks/index.html'), 'Soo Locks Schedule Today | Chris Izworski');
  assert.equal(read('michigan-ice/ice-safety.html'), 'Ice Safety by Thickness | Chris Izworski');
  assert.equal(read('old-locks/index.html'), 'Soo Locks Schedule Today');
  assert.equal(read('privacy/index.html'), 'Privacy');
  assert.deepEqual(publishTitles({publicDir: dir, rows, check: true}).changed, [], 'the built pages pass the release check');
  fs.rmSync(dir, {recursive: true, force: true});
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
