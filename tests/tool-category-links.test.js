import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {categoryLinks, linkCategory} from '../scripts/tool-category-links.mjs';

const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');
const tools = read('tools/index.html');
const garden = read('michigan-gardening/index.html');
const groups = categoryLinks(tools, garden);
const site = 'https://chrisizworski.com';

test('directory restores the creator link above the finder and keeps a real destination', () => {
  const heading = tools.slice(tools.indexOf('class="directory-title"'), tools.indexOf('id="finder"'));
  assert.match(heading, /Built by <a href="\/chris-izworski\/#michigan-tools" rel="author">Chris Izworski<\/a> in Bay City/);
  assert.match(read('chris-izworski/index.html'), /id="michigan-tools"/);
});

test('tool cards lead back to their own category, preferring the specialist gardening section', () => {
  const pages = JSON.parse(readFileSync(new URL('../config/tool-images.json',import.meta.url)));
  const categories = new Set();
  const matched = pages.filter(p => groups.has(p.canonical));
  assert.ok(matched.length >= 148);
  for (const p of matched) {
    const group = groups.get(p.canonical);
    const [path, id] = group.href.split('#');
    const source = path === '/tools/' ? tools : garden;
    assert.equal(source.split('id="' + id + '"').length, 2, p.id);
    const block = source.split('aria-labelledby="' + id + '">').at(-1).split('</section>')[0];
    assert.ok(block.includes('href="' + new URL(p.canonical).pathname + '"') ||
      block.includes('href="' + p.canonical + '"'), p.id);
    categories.add(id);
  }
  assert.equal(categories.size, 10);
  assert.equal(groups.get(site + '/saginaw-river-ship-watch/').href, '/tools/#great-lakes-tools');
  assert.equal(groups.get(site + '/seed-finder/').href, '/michigan-gardening/#cat-seeds');
  assert.equal(groups.get(site + '/zone-6a-planting-calendar/').href, '/michigan-gardening/#cat-timing');
  assert.equal(groups.has('https://freighterviewfarms.com/'), false);
});

test('preserve captions, visible links and untouched pages across repeated builds', () => {
  const category = {href:'/tools/#outdoors-tools', label:'Fishing & hunting'};
  const pic = '<figure data-tool-picture><figcaption>Original credit</figcaption></figure>';
  const html = '<body>' + pic + '<footer>Sources</footer></body>';
  const linked = linkCategory(html, category);
  assert.ok(linked.includes(pic + '<p data-tool-category-link'));
  assert.ok(linked.includes('>Browse Fishing &amp; hunting</a>'));
  assert.equal(linkCategory(linked, category), linked);
  assert.equal(linkCategory(html, undefined), html);
  const again = '<body><footer><a href="' + site + category.href + '">More</a></footer></body>';
  assert.equal(linkCategory(again, category), again);
  for (const wrapper of ['template','script','noscript']) {
    assert.ok(linkCategory('<body><' + wrapper + '>' + again + '</' + wrapper + '></body>', category)
      .includes('data-tool-category-link'));
  }
});

test('client startup preserves the byline, category and source links', () => {
  for (const file of ['lake-superior-circle-tour','manistee-river-coverage-ui']) {
    assert.doesNotMatch(read('assets/' + file + '.js'), /footer\.textContent\s*=/);
  }
});

test('writing page shows each article link and the credited seed table photograph', () => {
  const html = read('chris-izworski-author/index.html');
  const graph = text => JSON.parse(text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const items = graph(html).find(x => x['@type'] === 'ItemList').itemListElement;
  for (const {item} of items.filter(e => e.item['@type'] === 'Article')) {
    assert.ok(html.includes('href="' + item.url + '"'), item.name);
    assert.equal(item.author['@id'],site + '/#person');
  }
  const photo = graph(html).find(x => x.url?.endsWith('#frame-162'));
  assert.equal(photo.creator['@id'],site + '/#person');
  assert.ok(html.includes('src="' + new URL(photo.contentUrl).pathname + '"'));
  const entry = read('image-sitemap.xml').split('<loc>' + site + '/chris-izworski-author/</loc>')[1].split('</url>')[0];
  assert.ok(entry.includes('<image:loc>' + photo.contentUrl + '</image:loc>'));
  assert.ok(html.includes('href="/chris-izworski-photos/#frame-162"'));
});
