import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('heirloom tomato preview declares JPEG for its verified gardening JPEG', async () => {
  const html = await readFile(new URL('../public/heirloom-tomatoes-michigan/index.html', import.meta.url), 'utf8');
  const image = html.match(/<meta property="og:image" content="([^"]+)">/);
  const type = html.match(/<meta property="og:image:type" content="([^"]+)">/);
  assert.ok(image, 'missing Open Graph image');
  assert.ok(type, 'missing Open Graph image MIME');
  assert.equal(new URL(image[1]).pathname, '/assets/search/chris-izworski-gardening.jpg');
  assert.equal(type[1], 'image/jpeg');
});
