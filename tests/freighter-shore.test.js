import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync('public/great-lakes-freighter-tracking/index.html', 'utf8');
test('each map selection leads to a distinct, existing local watch', () => {
  const views = [...html.matchAll(/class="view-tab"[^>]*data-freighter-view="([^"]+)"/g)].map(m => m[1]);
  const links = [...html.matchAll(/<a data-shore="([^"]+)" href="(\/[-a-z]+\/)"[^>]*>/g)];
  assert.deepEqual(links.map(m => m[1]), views);
  assert.equal(new Set(links.map(m => m[2])).size, 7);
  for (const [tag, key, path] of links) {
    assert.equal(tag.includes(' hidden'), key !== 'overview');
    assert.ok(fs.existsSync('public' + path + 'index.html'), path);
    assert.ok(tag.includes('data-placement="tracker-shore"'));
  }
  assert.equal(links.find(m => m[1] === 'saginaw')[2], '/saginaw-river-ship-watch/');
});
