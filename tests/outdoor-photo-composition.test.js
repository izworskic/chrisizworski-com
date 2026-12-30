import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { originals, plan, render } from '../scripts/project-guides.mjs';

const site = 'https://chrisizworski.com';
const person = site + '/#person';
const guide = '/outdoor-photo-composition/';
const read = path => readFileSync(path, 'utf8');
const markup = path => read('public' + path + 'index.html');
const graph = html => [...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)]
  .flatMap(m => { const data = JSON.parse(m[1]); return data['@graph'] || [data]; });
const guideHTML = markup(guide);
const journal = originals(read);
const records = graph(guideHTML);
const listing = path => {
  const rows = read('public/image-sitemap.xml').split('<url>').filter(b => b.includes('<loc>' + site + path + '</loc>'));
  assert.equal(rows.length, 1, path);
  return [...rows[0].split('</url>')[0].matchAll(/<image:loc>([^<]+)</g)].map(m => m[1]);
};

test('the framing guide keeps one real file per example and both views need no script', () => {
  const article = records.find(n => n['@type'] === 'Article');
  const page = records.find(n => n['@type'] === 'WebPage');
  assert.equal(article.author['@id'], person);
  assert.ok(records.some(n => n['@type'] === 'Person' && n['@id'] === person));
  assert.equal(page.mainEntity['@id'], article['@id']);
  assert.equal(page.url, site + guide);
  assert.ok(guideHTML.includes('rel="canonical" href="' + page.url + '"'));
  assert.match(guideHTML, /max-image-preview:large/);
  assert.doesNotMatch(guideHTML, /noindex|noimageindex|nofollow/);
  const figs = [...guideHTML.matchAll(/<figure id="([^"]+)"[^>]*>([^]*?)<\/figure>/g)];
  assert.equal(figs.length, 12);
  const ordered = figs.map(([_, key, figure], i) => {
    const pic = journal.get(key);
    assert.equal(pic.about['@id'], person);
    assert.deepEqual(records.find(n => n['@id'] === pic['@id']), pic);
    const src = new URL(pic.contentUrl).pathname;
    assert.ok(figure.includes('href="' + src + '"'));
    assert.ok(figure.includes('href="' + pic.url.slice(site.length) + '"'));
    assert.equal(figure.match(/<img /g)?.length, 1);
    assert.ok(figure.includes('src="' + src + '"'));
    assert.ok(figure.includes('width="' + pic.width + '" height="' + pic.height + '"'));
    assert.ok(figure.includes(i ? 'loading="lazy"' : 'loading="eager" fetchpriority="high"'));
    const radios = [...figure.matchAll(/type="radio" name="([^"]+)" id="([^"]+)"([^>]*)>/g)];
    assert.equal(radios.length, 2);
    assert.ok(radios.every(r => r[1] === 'view-' + (i + 1) && figure.includes('for="' + r[2] + '"')));
    assert.match(radios[0][3], / checked/);
    assert.doesNotMatch(radios[1][3], / checked/);
    return pic.contentUrl;
  });
  assert.equal(new Set(ordered).size, figs.length);
  assert.deepEqual(ordered, listing(guide));
  assert.deepEqual(article.image.map(p => p['@id']), ordered);
  assert.equal(page.primaryImageOfPage['@id'], ordered[0]);
  for (const key of ['og:image','twitter:image','thumbnail'])
    assert.ok(guideHTML.includes('"' + key + '" content="' + ordered[0] + '"'));
  assert.ok(read('public/sitemap.xml').includes('<loc>' + page.url + '</loc>\n    <lastmod>' + page.dateModified + '</lastmod>'));
});

test('new editorial photographs point to the exact archive entries, matching images and large preview permissions', () => {
  const pages = ['chris-izworski-trout-rivers','chris-izworski-author','chris-izworski-publications','chris-izworski-bay-city',
    'chris-izworski-biography','chris-izworski-save-our-shoreline','chris-izworski-trout-fishing',
    'chris-izworski-freighter-view-farms','projects'];
  const seen = new Set();
  for (const slug of pages) {
    const path = '/' + slug + '/';
    const html = markup(path);
    const images = listing(path);
    const blocks = [...html.matchAll(/<figure class="journal-print[^"]*" id="([^"]+)">([^]*?)<\/figure>/g)];
    assert.ok(blocks.length, path);
    assert.equal(html.match(/<meta name="robots"[^>]*>/g)?.length, 1);
    assert.match(html, /max-image-preview:large/);
    for (const [, id, body] of blocks) {
      const record = graph(html).find(n => n['@id'] === site + path + '#' + id);
      assert.equal(record.isPartOf.url, site + path);
      const photo = record.image;
      const key = new URL(photo.url).hash.slice(1).replace(/^frame-/, '');
      assert.deepEqual(photo, journal.get(key));
      assert.equal(photo.about['@id'], person);
      assert.ok(body.includes(photo.creditText));
      const file = new URL(photo.contentUrl).pathname;
      assert.ok(body.includes('src="' + file + '"') && body.includes('href="' + file + '"'));
      assert.ok(body.includes('href="' + photo.url.slice(site.length) + '"'));
      assert.equal(images.filter(src => src === photo.contentUrl).length, 1);
      assert.equal(html.split('src="' + file + '"').length, 2);
      assert.ok(!seen.has(file), file);
      seen.add(file);
    }
  }
  assert.equal(seen.size, 10);
});

test('each comparison link sits with the corresponding original and resolves to its photograph', () => {
  const pairs = JSON.parse(read('config/field-photographs.json')).filter(p => p.comparison);
  const build = rows => plan([], rows, new Map(), journal, file => readFileSync(file));
  assert.equal(pairs.length, 9);
  const { pages } = build(pairs);
  const chapters = [{ id:'garden-season', title:'Garden', topic:'Garden', body:'', tools:[] }];
  for (const [path, entry] of pages) {
    const { frame, label } = entry.pair.comparison;
    const html = render(markup(path), path, entry, chapters, read);
    const link = '<a href="' + guide + '#' + frame + '">' + label + '</a>';
    const src = 'src="' + new URL(journal.get(frame).contentUrl).pathname + '"';
    const figure = html.split('<figure>').find(t => t.split('</figure>')[0].includes(link));
    assert.ok(figure?.split('</figure>')[0].includes(src), path);
    const target = guideHTML.split('<figure id="' + frame + '"')[1]?.split('</figure>')[0];
    assert.ok(target?.includes(src), frame);
  }
  assert.throws(() => build([{...pairs[0], comparison:{frame:'wrong-frame',label:'Other'}}]), /check photograph comparison/);
  for (const path of ['/outdoor-photo-journal/', '/chris-izworski-photos/', '/guides/', '/chris-izworski-trout-rivers/'])
    assert.ok(markup(path).includes('href="' + guide), path);
});
