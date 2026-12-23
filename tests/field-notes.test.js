import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');
const site = 'https://chrisizworski.com';
const nodes = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => { const entry = JSON.parse(m[1]); return entry['@graph'] || [entry]; });
const album = nodes(read('chris-izworski-photos/index.html')).find(n => n['@type'] === 'ImageGallery');
const entries = album.hasPart.flatMap(c => c.image);
const sitemap = read('image-sitemap.xml').split('<url>');
const examples = {
  'companion-planting-zone-6a': ['165'],
  'zone-6a-planting-calendar': ['006'],
  'seed-saving-lab': ['004'],
  'herbs-michigan': ['170'],
  'michigan-garden-pest-watch': ['171'],
  'heirloom-tomatoes-michigan': ['172'],
  'heirloom-variety-matchmaker': ['129'],
  'great-lakes-buoys': ['100'],
  'great-lakes-birding': ['127'],
  'seed-catalogs': ['054'],
  'seed-starting-guide': ['027'],
  'heirloom-seed-saving-guide': ['048'],
  'michigan-gardening': ['045', '043', '147', '044'],
};

for (const [route, frames] of Object.entries(examples)) {
  test('photo credits, source and direct image links on ' + route, () => {
    const html = read(route + '/index.html');
    const essay = frames.length > 1;
    const url = site + '/' + route + '/';
    const section = html.match(/<section id="(?:field-note|carrot-harvest)"[\s\S]*?<\/section>/g);
    assert.equal(section?.length, 1);
    const [note] = section;
    assert.ok(note.includes('href="/chris-izworski/">Chris Izworski</a>'));
    if (!essay) assert.match(note, /href="https:\/\/freighterviewfarms.com\/20\d\d\/\d\d\/\d\d\/[a-z0-9-]+\/"/);
    const story = nodes(html).find(n => n['@id'] === url + (essay ? '#carrot-harvest' : '#field-note'));
    assert.equal(story.author['@id'], site + '/#person');
    assert.equal(story.author.url, site + '/');
    assert.equal(story.image.length, frames.length);
    const blocks = sitemap.filter(b => b.includes('<loc>' + url + '</loc>'));
    assert.equal(blocks.length, 1);
    for (const [index, id] of frames.entries()) {
      const frame = entries.find(e => e.url.endsWith('#frame-' + id));
      const path = new URL(frame.contentUrl).pathname;
      assert.equal(frame.creator['@id'], story.author['@id']);
      assert.deepEqual(story.image[index], frame);
      assert.ok(note.includes('href="' + path + '"><img src="' + path + '"'));
      assert.ok(note.includes('width="' + frame.width + '" height="' + frame.height + '"'));
      assert.equal(blocks[0].split('</url>')[0].split('<image:loc>' + frame.contentUrl + '</image:loc>').length, 2);
    }
    if (route === 'great-lakes-buoys') {
      assert.ok(html.includes('station=45163') && html.includes('station=45149'));
      assert.doesNotMatch(html, /closest open-water NOAA buoy to Bay City is station 45149/);
    }
  });
}

test('the garden journal is linked from the seed jar, herb note and seed-sharing example', () => {
  const href = 'href="https://freighterviewfarms.com/2026/12/23/cilantro-to-coriander-in-the-michigan-garden/"';
  for (const [route, start, end] of [
    ['chris-izworski-photos', '<figure id="frame-170"', '</figure>'],
    ['herbs-michigan', '<section id="field-note"', '</section>'],
    ['seed-saving-lab', '<p class="science-foot" id="seed-to-share"', '</p>'],
  ]) {
    const html = read(route + '/index.html');
    const section = html.split(start)[1]?.split(end)[0];
    assert.ok(section?.includes(href), route);
    assert.equal(html.split(href).length - 1, 1, route);
  }
});
