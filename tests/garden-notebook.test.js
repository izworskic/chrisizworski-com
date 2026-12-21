const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', 'public');
const read = file => readFileSync(path.join(root, file), 'utf8');
const hub = read('michigan-gardening/index.html');

// Follow the same local catalogue a visitor sees. External publications have their own designs.
const guides = new Set([...hub.matchAll(/<article class="guide-card[^"]*">([\s\S]*?)<\/article>/g)]
  .map(m => m[1].match(/<h3><a href="\/(.+?)\/"/)?.[1]).filter(Boolean));

test('the gardening catalogue keeps one notebook and a direct way to plan a bed', () => {
  assert.ok(guides.size >= 21, 'expected the full local garden catalogue');
  for (const route of ['michigan-gardening', ...guides]) {
    const html = read(route + '/index.html');
    assert.equal((html.match(/<h1\b/g) || []).length, 1, route);
    assert.match(html, /<link rel="stylesheet" href="\/assets\/garden-tools\/garden-notebook\.css[?"]/);
    const links = html.match(/<div class="gn-links">([\s\S]*?)<\/div>/)?.[1] || '';
    assert.match(links, /href="\/living-garden\/"/, route);
    for (const [, target] of links.matchAll(/href="([^"]+)"/g)) {
      const [to, id] = target.split('#');
      if (to === '/living-garden/') continue; // deployed by the planner repository
      const page = to ? read(to + 'index.html') : html;
      if (id) assert.ok(page.includes('id="' + id + '"'), route + ' → ' + target);
    }
    const photo = html.match(/<img class="(?:gn-photo|sp-photo)"[^>]*src="([^"]+)"/)?.[1];
    assert.ok(photo && existsSync(path.join(root, photo)), 'local cover photo for ' + route);
  }
});

test('season stages keep text labels alongside the drawings', () => {
  const buttons = [...hub.matchAll(/<button type="button" data-step="(\w+)">([^<]+)<\/button>/g)];
  assert.deepEqual(buttons.map(m => m[1]), ['seeds', 'plant', 'tend', 'harvest']);
  assert.ok(buttons.every(m => m[2].trim()));
  const css = read('assets/garden-tools/garden-notebook.css');
  assert.match(css, /notebook-stages\.svg/);
  assert.ok(existsSync(path.join(root, 'assets/garden-tools/notebook-stages.svg')));
  assert.doesNotMatch(css, /@import|https?:\/\//);
});
