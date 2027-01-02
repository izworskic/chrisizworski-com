const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const host = 'https://chrisizworski.com';
const directory = JSON.parse(readFileSync('public/sources.json','utf8'));
const read = path => readFileSync('public/' + (path ? path + '/' : '') + 'index.html','utf8');
const body = path => read(path).split(/<body\b/i)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
function* nodes(value) {
  if (!value || typeof value !== 'object') return;
  if (!Array.isArray(value)) yield value;
  for (const child of Object.values(value)) yield* nodes(child);
}
function records(path) {
  return [...read(path).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap(m => [...nodes(JSON.parse(m[1]))]);
}

test('The short and full names share the same person on pages that show both', () => {
  assert.equal(directory.entity.alternate_name, 'Christopher Izworski');
  const pages = ['', 'chris-izworski', 'media', 'citations', 'timeline',
    ...['911','apco','biography','emergency-management','mlive','news-coverage',
      'public-records','save-our-shoreline','source-guide'].map(s => 'chris-izworski-' + s)];
  for (const page of pages) {
    const html = body(page).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
    assert.match(html, /\bChristopher Izworski\b/, page);
    const id = host + '/#person';
    const people = records(page).filter(p => p['@type'] === 'Person' && p['@id'] === id);
    assert.ok(people.some(p => p.name === 'Chris Izworski' &&
      [p.alternateName].flat().includes(directory.entity.alternate_name)), page);
    assert.ok(people.every(p => !p.name || p.name === 'Chris Izworski'), page);
    const canonical = read(page).match(/<link rel="canonical" href="([^"]+)"/g);
    assert.equal(canonical?.length, 1, page);
    assert.ok(canonical[0].endsWith('"' + host + '/' + (page ? page + '/' : '') + '"'), page);
  }
});

test('The evidence opens directly and stays separate from identity accounts', () => {
  const cases = [
    ['', 'board-of-directors'], ['', 'emerging-technology'],
    ['chris-izworski', 'Nov-Dec-Newsletter-2021.pdf#page=4'],
    ['chris-izworski', 'Hazard%20Mitigation%20Plan'],
    ['chris-izworski-biography', 'emerging-technology'],
    ['chris-izworski-trout-fishing', 'flood_waters_causing_road_clos'],
    ['chris-izworski-911', 'bay_midland_and_tuscola_county.html'],
    ['chris-izworski-author', 'a-river-will-tell-you'],
    ['chris-izworski-author', 'the-bird-that-made']
  ];
  for (const [page, part] of cases) {
    const matches = directory.external_sources.filter(s => s.url.includes(part));
    assert.equal(matches.length, 1, part);
    const { url } = matches[0];
    assert.equal(body(page).split('href="' + url + '"').length, 2, page + ': ' + part);
    assert.ok(!directory.entity.same_as.includes(url));
    for (const p of records(page)) {
      assert.ok(![p.sameAs].flat().includes(url));
    }
  }
  const career = body('chris-izworski');
  assert.match(career, /2021 Director award/);
  assert.match(career, /2022 list[\s\S]{0,70}nominees/);
});

test('A reader can jump straight to each field note from the biography', () => {
  for (const [slug, id] of [['trout-fishing','mio-rising'],
    ['save-our-shoreline','essexville'],['freighter-view-farms','monte-gusto']]) {
    const target = 'chris-izworski-' + slug;
    assert.ok(body('chris-izworski-biography').includes('href="/' + target + '/#' + id + '"'));
    assert.equal(body(target).split('id="' + id + '"').length, 2);
  }
});
