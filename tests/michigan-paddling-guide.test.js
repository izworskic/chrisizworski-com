const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const publicRoot = path.resolve(__dirname, '../public');
const guide = fs.readFileSync(path.join(publicRoot, 'michigan-paddling/index.html'), 'utf8');
const graph = JSON.parse(guide.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
const canonical = 'https://chrisizworski.com/michigan-paddling/';

test('paddling guide keeps the canonical, creator and visible answers in sync', () => {
  assert.ok(guide.includes('rel="canonical" href="' + canonical + '"'));
  const page = graph.find(node => node['@type'] === 'WebPage');
  assert.equal(page.url, canonical);
  assert.equal(page.author['@id'], 'https://chrisizworski.com/#person');
  const questions = graph.find(node => node['@type'] === 'FAQPage').mainEntity;
  const visible = [...guide.matchAll(/<summary>([^<]+)<\/summary>\s*<p>([^<]+)<\/p>/g)];
  assert.equal(questions.length, 7);
  assert.deepEqual(visible.map(([, q, a]) => [q, a]), questions.map(q => [q.name, q.acceptedAnswer.text]));
});

test('each trip is reachable without script and hands named endpoints to the planner', () => {
  const keystone = 'dnr:07d31072-1ec3-48b8-887e-ab2836e6e2ac';
  const stephans = 'dnr:1c95757e-c31a-4dad-8df7-d3da92b1afc8';
  const whitePine = 'osm:node:2925524521';
  const mcMasters = 'dnr:9c40ce58-ae5a-4b41-a78b-a9166ae45e79';
  const ccc = 'dnr:3be2ada7-f621-4f59-a9e9-c61889320fd6';
  const westSharon = 'dnr:f90d5df9-778c-4b39-9a52-81212c9386b1';
  const expected = {
    'short-float': [[keystone, stephans]],
    'day-trip': [[ccc, westSharon]],
    overnight: [[stephans, whitePine], [whitePine, mcMasters]],
  };
  for (const [id, legs] of Object.entries(expected)) {
    assert.ok(guide.includes('href="#' + id + '"'));
    const article = guide.split('<article id="' + id + '">')[1].split('</article>')[0];
    const actual = [...article.matchAll(/class="go" href="([^"]+)"/g)].map(([, href]) => {
      const url = new URL(href.replaceAll('&amp;', '&'), canonical);
      assert.equal(url.pathname, '/michigan-paddling-map/');
      return [url.searchParams.get('site'), url.searchParams.get('to')];
    });
    assert.deepEqual(actual, legs);
    const map = article.match(/<img src="([^"]+\.svg)"[^>]+alt="([^"]+)"/);
    assert.ok(fs.existsSync(path.join(publicRoot, map[1])));
    if (id === 'overnight') assert.match(article, /first-come[^<]+no vehicle access/);
  }
});

test('river directory and referenced local destinations survive a missing script', () => {
  const directory = guide.split('<ul class="directory">')[1].split('</ul>')[0];
  const rivers = [...directory.matchAll(/<li[^>]*>\s*<h3>([^<]+)<span>[^]*?<\/li>/g)];
  assert.equal(new Set(rivers.map(([, name]) => name.trim())).size, 15);
  for (const [row] of rivers) assert.match(row, /<a href="/);
  for (const [, href] of guide.matchAll(/<a [^>]*href="([^"]+)"/g)) {
    if (href.startsWith('#')) assert.ok(guide.includes('id="' + href.slice(1) + '"'), href);
    if (href.startsWith('/')) {
      const url = new URL(href, canonical);
      assert.ok(fs.existsSync(path.join(publicRoot, url.pathname, 'index.html')), href);
    }
  }
});
