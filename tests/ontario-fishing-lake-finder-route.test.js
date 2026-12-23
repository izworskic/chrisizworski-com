const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const api = fs.readFileSync(path.join(root, 'api', 'lakes.js'), 'utf8');
const sync = fs.readFileSync(path.join(root, 'scripts', 'sync-ontario-finder.mjs'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public', 'ontario-fishing-lake-finder', 'index.html'), 'utf8');

test('Ontario fishing surfaces deploy from the pinned standalone V2 release without Replit', () => {
  assert.equal(
    pkg.dependencies?.['ontario-fishing-lake-finder'],
    'github:izworskic/ontario-fishing-lake-finder#ac39319686010d5a7e3e0f1fd3422cb9a664aba9'
  );
  assert.match(pkg.scripts?.['build:site'] || '', /sync-ontario-finder\.mjs/);
  assert.match(api, /ontario-fishing-lake-finder\/api\/lakes/);
  assert.match(sync, /Ontario Hydro Network/);
  assert.match(sync, /Remote Trout Lake Finder/);
  assert.match(sync, /remote-trout-lake-finder/);
  assert.match(sync, /Ontario trout intelligence · V2/);
  assert.match(sync, /No hidden top-candidate sampling\./);
  assert.match(sync, /Why isn't my lake here\?/);
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/ontario-fishing-lake-finder\/">/);
  assert.match(html, /aria-label="Browse Ontario lake areas"/);
  assert.match(html, /if\(zoom<9\)/);
  assert.match(html, /Lakes in this map area/);
  assert.doesNotMatch(html, /syncChips\(\);loadMap\(\);search\(\);/, 'initial load must not count the entire OHN province');
  assert.doesNotMatch(api + sync + html, /replit\.app/i);
});

test('Remote Trout Lake Finder keeps the site search snippet and its own canonical URL', () => {
  const remote = fs.readFileSync(path.join(root, 'public', 'remote-trout-lake-finder', 'index.html'), 'utf8');
  const title = remote.match(/<title>([^<]+)<\/title>/i)?.[1];
  const description = remote.match(/<meta name="description" content="([^"]+)">/i)?.[1];
  assert.ok(title && title.length <= 60 && sync.includes(title));
  assert.ok(description && description.length <= 158 && sync.includes(description));
  assert.ok(remote.includes('<link rel="canonical" href="https://chrisizworski.com/remote-trout-lake-finder/">'));
  assert.ok(remote.includes('Ontario trout intelligence · V2'));
  assert.doesNotMatch(remote, /<meta[^>]+noindex/i);
});
