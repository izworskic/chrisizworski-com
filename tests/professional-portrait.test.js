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
for (const role of profiles) {
  test('profile image and page identity agree on ' + role, () => {
    const path = role + '/';
    const canonical = site + '/' + path;
    const html = read(path + 'index.html');
    assert.ok(html.includes('<link rel="canonical" href="' + canonical + '"'));
    assert.ok(html.includes('<img src="' + portrait + '" width="1024" height="1024" alt="Chris Izworski'));
    assert.doesNotMatch(html, /noimageindex|noindex|chris-izworski-public-safety\.png/i);
    for (const tag of ['property="og:image"', 'name="twitter:image"', 'name="thumbnail"']) {
      assert.ok(html.includes(tag + ' content="' + image + '"'));
    }
    const nodes = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap(m => { const entry = JSON.parse(m[1]); return entry['@graph'] || [entry]; });
    const resolve = id => Object.assign({}, ...nodes.filter(node => node['@id'] === id));
    const person = resolve(site + '/#person');
    assert.equal(person['@type'], 'Person');
    assert.equal(person.image['@id'], image);
    assert.equal(resolve(canonical).primaryImageOfPage['@id'], image);
    assert.equal(resolve(image).contentUrl, image);
    assert.equal(resolve(image).about['@id'], person['@id']);
    const entries = map.filter(block => block.includes('<loc>' + canonical + '</loc>'));
    assert.equal(entries.length, 1);
    assert.ok(entries[0].split('</url>')[0].includes('<image:loc>' + image + '</image:loc>'));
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
