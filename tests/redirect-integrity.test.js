const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const exactRedirects = config.redirects.filter(rule => !/[:({]/.test(rule.source));
const registry = JSON.parse(fs.readFileSync(path.join(root, 'benchmarks/tool-network-registry.json'), 'utf8'));

test('retired page aliases resolve identically with and without the directory slash', () => {
  for (const rule of exactRedirects) {
    const base = rule.source.replace(/\/$/, '');
    // File aliases have no directory-slash form; directory aliases must retain both.
    const variants = /\.html$/.test(base) ? [rule] : [base, base + '/'].map(source => exactRedirects.find(item => item.source === source));
    assert.ok(variants.every(Boolean), `${base} must preserve both public URL forms`);
    for (const variant of variants) {
      assert.equal(variant.destination, rule.destination, base);
      if (/^\/about(?:\/|\.html|$)/.test(base)) assert.equal(variant.statusCode, 301, base);
      else assert.equal(variant.permanent, !base.startsWith('/mackinac-island'), base);
    }
  }
});

test('retired page aliases go directly to canonical content instead of another alias or missing file', () => {
  for (const rule of exactRedirects) {
    const destination = new URL(rule.destination, 'https://chrisizworski.com');
    if (destination.hostname !== 'chrisizworski.com') {
      assert.ok(registry.tools.some(tool => new URL(tool.canonical).href === destination.href),
        `${rule.source} external replacement must be a registered canonical tool`);
      continue;
    }
    // A host-scoped redirect may legally change the host without changing the path.
    assert.ok(!exactRedirects.some(item => item.source === destination.pathname &&
      (item.has || []).filter(c => c.type === 'host').every(c => new RegExp(c.value).test(destination.hostname))),
      `${rule.source} must not add a redirect chain`);
    const rewrite = config.rewrites.find(item => item.source === destination.pathname);
    const backing = rewrite?.destination || destination.pathname + 'index.html';
    assert.ok(backing.startsWith('/') && backing.endsWith('.html'), `${rule.source} backing HTML`);
    const html = fs.readFileSync(path.join(root, 'public', backing.slice(1)), 'utf8');
    const canonical = html.match(/<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)/i)?.[1];
    assert.equal(canonical, destination.href, `${rule.source} must target the page's declared canonical`);
    assert.ok(!/<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=["'][^"']*noindex/i.test(html),
      `${rule.source} replacement must remain indexable`);
  }
});

test('Pictured Rocks host redirects only its duplicate Mackinac toll URLs to the indexed original', () => {
  const alias = 'picturedrocks.chrisizworski.com';
  const canonicalHost = 'chrisizworski.com';
  const canonicalPath = '/mackinac-bridge-tolls/';
  const canonical = 'https://' + canonicalHost + canonicalPath;
  const sources = [canonicalPath.slice(0, -1), canonicalPath, canonicalPath + 'index.html'];
  const rules = config.redirects.filter(rule => rule.destination === canonical || sources.includes(rule.source));
  assert.deepEqual(rules.map(rule => rule.source).sort(), [...sources].sort());
  for (const rule of rules) {
    assert.equal(rule.destination, canonical);
    assert.equal(rule.permanent, true);
    assert.deepEqual(rule.has, [{ type: 'host', value: '^picturedrocks\\.chrisizworski\\.com$' }]);
    const host = new RegExp(rule.has[0].value);
    assert.ok(host.test(alias));
    for (const other of [canonicalHost, 'www.' + canonicalHost, 'www.' + alias, alias + '.example', 'picturedrocksxchrisizworskixcom']) {
      assert.equal(host.test(other), false, other);
    }
  }
  assert.ok(rules.every(rule => !rule.source.startsWith('/mackinac-bridge-live')));
  const sitemap = fs.readFileSync(path.join(root, 'public', 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('<loc>' + canonical + '</loc>'));
  const html = fs.readFileSync(path.join(root, 'public', 'mackinac-bridge-tolls', 'index.html'), 'utf8');
  assert.ok(html.includes('<link rel="canonical" href="' + canonical + '">'));
});
