const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stripTypeScriptTypes } = require('node:module');

async function canonicalResponse(t) {
  const source = stripTypeScriptTypes(fs.readFileSync('middleware.ts', 'utf8'));
  const middleware = (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default;
  const preview = fs.readFileSync('public/labs/pictured-rocks-planner/index.html', 'utf8');
  t.mock.method(globalThis, 'fetch', async () => new Response(preview, {headers: {'content-type': 'text/html'}}));
  const response = await middleware(new Request('https://picturedrocks.chrisizworski.com/'));
  assert.equal(response.status, 200);
  return {html: await response.text(), headers: response.headers};
}

function assertIndexableRobots(html) {
  const values = [...html.matchAll(/<meta name="robots" content="([^"]+)"/gi)];
  assert.equal(values.length, 1, 'canonical document must have exactly one robots directive');
  const directives = new Set(values[0][1].split(',').map(value => value.trim()));
  for (const required of ['index', 'follow', 'max-image-preview:large']) assert.ok(directives.has(required), required);
  for (const forbidden of ['noindex', 'nofollow']) assert.ok(!directives.has(forbidden), forbidden);
}

// Check the active Vercel configuration, then exercise the actual host guard.
// Accept literal families and exact alternatives, never a catch-all matcher.
async function assertMainSiteFamily(slug) {
  const source = stripTypeScriptTypes(fs.readFileSync('middleware.ts', 'utf8'));
  const mod = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  const covered = mod.config.matcher.some(pattern => {
    if (pattern === '/' + slug + '/:path*') return true;
    const group = /^\/\(([a-z0-9|-]+)\)\/:path\*$/.exec(pattern);
    return group && group[1].split('|').includes(slug);
  });
  assert.ok(covered, 'missing route family for ' + slug);
  for (const tail of ['', '/', '/child/example?via=site%2Fcheck&k=1&k=2']) {
    const path = '/' + slug + tail;
    const result = await mod.default(new Request('https://picturedrocks.chrisizworski.com' + path));
    assert.equal(result?.status, 308, path);
    assert.equal(result.headers.get('location'), 'https://chrisizworski.com' + path);
    const primary = await mod.default(new Request('https://chrisizworski.com' + path));
    if (slug === 'great-lakes-freighter-tracking' && (tail === '' || tail === '/')) {
      assert.equal(primary.headers.get('x-middleware-rewrite'), 'https://chrisizworski.com/api/freighter-page');
      assert.equal(primary.headers.get('location'), null);
    } else {
      assert.equal(primary, undefined, path);
    }
  }
}

module.exports = {canonicalResponse, assertIndexableRobots, assertMainSiteFamily};
