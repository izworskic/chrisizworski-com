import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../public/', import.meta.url);
const site = 'https://chrisizworski.com';
const read = path => readFileSync(new URL(path, root), 'utf8');
const portrait = '/assets/portraits/chris-izworski.webp';
const image = site + portrait;
const map = read('image-sitemap.xml').split('<url>');
const bytes = readFileSync(new URL(portrait.slice(1), root));

test('the public profile portrait is a bounded local WebP', () => {
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  assert.ok(bytes.length < 220 * 1024);
  assert.ok(!bytes.includes('EXIF') && !bytes.includes('XMP '));
});

const profiles = [
  'chris-izworski-911', 'chris-izworski-prepared', 'chris-izworski-prepared911',
  'press', 'speaking', 'media', 'chris-izworski-biography', 'chris-izworski-emergency-management',
  'chris-izworski-apco', 'chris-izworski-michigan-911-committee'
];
const pagePortraits = {
  'chris-izworski-nena-the-call': '/assets/portraits/chris-izworski-navy-suit.webp',
  'chris-izworski-author': '/assets/portraits/chris-izworski-author.webp',
  'chris-izworski-biography': '/assets/portraits/chris-izworski-biography.webp',
  speaking: '/assets/portraits/chris-izworski-speaking.webp',
};
test('page portraits have distinct files and full-size links without changing the shared profile image', () => {
  const files = new Set([bytes.toString('base64')]);
  for (const [role, src] of Object.entries(pagePortraits)) {
    const data = readFileSync(new URL(src.slice(1), root));
    assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8X');
    assert.deepEqual([data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1], [1536, 1536]);
    assert.equal(data[20], 0x20, 'Only a color profile is present');
    assert.ok(data.length < 220 * 1024);
    files.add(data.toString('base64'));
    const html = read(role + '/index.html');
    assert.ok(html.includes('<a href="' + src + '"><img src="' + src + '" width="1536" height="1536"'));
    assert.ok(html.includes('<figcaption>Digital portrait of '));
    assert.ok(html.includes('property="og:image:width" content="1536"'));
    assert.ok(html.includes('property="og:image:height" content="1536"'));
    assert.ok(html.includes('content="' + site + src + '"'));
    assert.ok(!html.includes('content="' + image + '"'));
    for (const file of ['sitemap.xml', 'sitemap-reputation.xml']) {
      const block = read(file).split('<url>').find(x => x.includes('<loc>' + site + '/' + role + '/</loc>'));
      const date = html.match(/"dateModified":\s*"(\d{4}-\d{2}-\d{2})"/)[1];
      assert.ok(block.split('</url>')[0].includes('<lastmod>' + date + '</lastmod>'));
    }
  }
  assert.equal(files.size, 5);
});
for (const role of profiles) {
  test('profile image and page identity agree on ' + role, () => {
    const path = role + '/';
    const canonical = site + '/' + path;
    const html = read(path + 'index.html');
    assert.ok(html.includes('<link rel="canonical" href="' + canonical + '"'));
    const src = pagePortraits[role] || portrait;
    const size = pagePortraits[role] ? 1536 : 1024;
    const preview = site + src;
    assert.ok(html.includes('<img src="' + src + '" width="' + size + '" height="' + size + '" alt="Chris Izworski'));
    assert.doesNotMatch(html, /noimageindex|noindex|chris-izworski-public-safety\.png/i);
    for (const tag of ['property="og:image"', 'name="twitter:image"', 'name="thumbnail"']) {
      assert.ok(html.includes(tag + ' content="' + preview + '"'));
    }
    const nodes = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap(m => { const entry = JSON.parse(m[1]); return entry['@graph'] || [entry]; });
    const resolve = id => Object.assign({}, ...nodes.filter(node => node['@id'] === id));
    const person = resolve(site + '/#person');
    assert.equal(person['@type'], 'Person');
    assert.equal(person.image['@id'], image);
    assert.equal(resolve(canonical).primaryImageOfPage['@id'], preview);
    assert.equal(resolve(image).contentUrl, image);
    assert.equal(resolve(image).about['@id'], person['@id']);
    assert.equal(resolve(preview).contentUrl, preview);
    assert.equal(resolve(preview).about['@id'], person['@id']);
    assert.equal(resolve(preview).width, size);
    assert.equal(resolve(preview).height, size);
    const entries = map.filter(block => block.includes('<loc>' + canonical + '</loc>'));
    assert.equal(entries.length, 1);
    assert.ok(entries[0].split('</url>')[0].includes('<image:loc>' + preview + '</image:loc>'));
  });
}

test('speakers and case study readers can verify the roles and try the practice call', () => {
  for (const page of ['speaking', 'case-studies']) {
    const html = read(page + '/index.html');
    for (const role of ['911', 'prepared', 'prepared911']) {
      const route = '/chris-izworski-' + role + '/';
      const fragment = role === 'prepared911' ? '#handoff-exercise' : '';
      assert.ok(html.includes('href="' + route + fragment + '"'), page + ' to ' + role);
      const target = read(route.slice(1) + 'index.html');
      assert.ok(target.includes('rel="canonical" href="' + site + route + '"'));
      if (fragment) assert.ok(target.includes('id="handoff-exercise"'));
    }
  }
  const report = read('case-studies/index.html');
  assert.ok(read('speaking/index.html').includes('href="/case-studies/#saginaw-call-review"'));
  assert.ok(report.includes('id="saginaw-call-review"'));
  assert.ok(report.includes('www.wnem.com/2024/08/23/ai-answer-non-emergency-calls-saginaw-co/'));
  assert.ok(report.includes('www.wcmu.org/local-regional-news/2025-10-15/ai-chatbots-now-taking-non-emergency-calls-in-grand-traverse-county'));
  assert.ok(report.includes('www.apcointl.org/courses/lessons-learned-from-the-first-eccs-to-automate-non-emergency-calls-webinar-78131/'));
});
