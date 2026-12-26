const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

const origin = 'https://chrisizworski.com';
const read = file => readFileSync('public/' + file, 'utf8');
const page = slug => read(slug + '/index.html');
const nodes = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => { const obj = JSON.parse(m[1]); return obj['@graph'] || [obj]; });
const committees = ['timeline','citations','chris-izworski-public-records','case-studies'];
const projects = [...committees,'ai','projects','chris-izworski-gpt-trainer-case-study','chris-izworski-news-coverage'];
const guides = [...projects,'chris-izworski-michigan-911-committee','chris-izworski-prepared911','press','media','chris-izworski-wsgw','chris-izworski-bridge-michigan'];

test('career pages point to the membership update and distinguish the two subcommittees', () => {
  for (const slug of [...committees, 'chris-izworski-michigan-911-committee']) {
    const html = page(slug).split('<body')[1];
    assert.match(html, /href="https:\/\/www\.michigan\.gov\/[^"]+Minutes-121323\.pdf#page=3"/, slug);
    assert.match(html, /Certification/, slug);
    assert.match(html, /Legislative Action/, slug);
    assert.doesNotMatch(html, /Local Advisory/, slug);
  }
});

test('the staff case study and the non-emergency phone project use different sources', () => {
  for (const slug of projects) {
    const html = page(slug).split('<body')[1];
    assert.match(html, /GPT-Trainer/i, slug);
    assert.match(html, /staff/i, slug);
    assert.match(html, /Aurelian/, slug);
    assert.match(html, /href="https:\/\/www\.michigan\.gov\/[^"]+Minutes-111224\.pdf#page=3"/, slug);
  }
  assert.match(page('chris-izworski-gpt-trainer-case-study'), /gpt-trainer\.com\/use-cases\/saginaw-911/);
});

test('staffing article, reprint, phone announcement and launch keep distinct dates', () => {
  const story = page('chris-izworski-bridge-michigan');
  assert.match(story, /September 2, 2022/);
  assert.match(story, /September 7, 2022/);
  const radio = page('chris-izworski-wsgw');
  assert.match(radio, /August 21, 2024/);
  assert.match(radio, /August 27/);
  assert.doesNotMatch(read('index.html'), /WSGW<\/a>.{0,50}launch-day/i);
});

test('career guides retain the canonical person and match their sitemap dates', () => {
  const maps = ['sitemap.xml','sitemap-reputation.xml'].map(file => read(file).split('<url>').slice(1));
  for (const slug of guides) {
    const url = origin + '/' + slug + '/';
    const html = page(slug);
    assert.ok(html.includes('rel="canonical" href="' + url + '"'), slug);
    const graph = nodes(html);
    assert.ok(JSON.stringify(graph).includes(origin + '/#person'), slug);
    const modified = graph.find(n => n.dateModified)?.dateModified;
    assert.ok(modified, slug);
    for (const map of slug === 'ai' ? maps.slice(0,1) : maps) {
      const rows = map.filter(row => row.includes('<loc>' + url + '</loc>'));
      assert.equal(rows.length, 1, slug);
      assert.ok(rows[0].includes('<lastmod>' + modified.slice(0,10) + '</lastmod>'), slug);
    }
  }
});

test('the visible timeline has a matching preview, image record and sitemap entry', () => {
  const html = page('timeline');
  const asset = '/assets/search/chris-izworski-michigan-911-timeline.png';
  const url = origin + asset;
  assert.ok(html.includes('<img src="' + asset + '" width="1200" height="630"'));
  for (const key of ['og:image','twitter:image']) assert.ok(html.includes(key + '" content="' + url + '"'));
  const graph = nodes(html);
  const image = graph.find(n => n['@type'] === 'ImageObject' && n.contentUrl === url);
  assert.ok(image && image['@id']);
  assert.ok(graph.some(n => n.primaryImageOfPage?.['@id'] === image['@id']));
  const row = read('image-sitemap.xml').split('<url>').find(s => s.includes('<loc>' + origin + '/timeline/</loc>'));
  assert.equal(row.split('<image:loc>' + url + '</image:loc>').length, 2);
});

test('profile links identify staff training separately from phone service', () => {
  const pages = ['about','press','media','speaking','case-studies','timeline','citations',
    'chris-izworski','chris-izworski-ai-911','chris-izworski-public-records'];
  for (const html of [read('index.html'), ...pages.map(page)]) {
    assert.doesNotMatch(html, /Vendor case study context for the Saginaw County 911 AI deployment/);
    assert.match(html, /gpt-trainer-case-study\/[^<]*<\/a>[^<]+staff/i);
  }
});
