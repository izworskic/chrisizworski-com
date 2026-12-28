// Local HTML only. Use Chrome on the Linux runner. No server, accounts or network requests.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, writeFileSync, mkdtempSync, rmSync } = require('node:fs');
const { spawnSync, execFileSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const pages = ['chris-izworski', 'chris-izworski-trout-fishing', 'chris-izworski-bay-city',
  'chris-izworski-save-our-shoreline', 'chris-izworski-911', 'chris-izworski-biography',
  'blog', 'michigan-911-executive-director', 'timeline', 'chris-izworski-trout-rivers', 'michigan-trout-streams'];
const widths = [320, 390, 768, 1363];

function fixture(slug) {
  const html = readFileSync('public/' + slug + '/index.html', 'utf8');
  const csp = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'">';
  const local = html.replace('<head>', '<head>' + csp)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    // Keep the biography's actual responsive grid in the offline fixture.
    .replace('<link rel="stylesheet" href="/assets/author-notes.css">',
      () => '<style>' + readFileSync('public/assets/author-notes.css', 'utf8') + '</style>')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/loading="lazy"/g, 'loading="eager"')
    .replace(/src="(\/assets\/[a-z0-9/-]+\.(jpg|webp|png))"/gi, (_, path, ext) => {
      const bytes = readFileSync('public' + path);
      return 'src="data:image/' + (ext === 'jpg' ? 'jpeg' : ext) + ';base64,' + bytes.toString('base64') + '"';
    });
  return local.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

test('profiles and field notes fit four screen widths and load their images', t => {
  const chrome = [process.env.CHROME_PATH, 'google-chrome', 'chromium'].filter(Boolean)
    .find(cmd => spawnSync(cmd, ['--version'], { timeout: 3000 }).status === 0);
  if (!chrome) return t.skip('Chrome unavailable in this checkout');
  const dir = mkdtempSync(join(tmpdir(), 'profile-layout-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const file = join(dir, 'layout.html');
  const frames = pages.map(slug => {
    const page = fixture(slug);
    return widths.map(width => '<iframe sandbox="allow-same-origin" width="' + width +
      '" height="844" title="profile' + slug + '-' + width + '" srcdoc="' + page + '"></iframe>').join('');
  }).join('');
  writeFileSync(file, '<!doctype html><meta charset="utf-8"><body>' + frames + '<script>' +
    'window.onload = ' + function measure() {
      const failures = [];
      const frames = document.querySelectorAll('iframe');
      for (const frame of frames) {
        const doc = frame.contentDocument;
        const root = doc.documentElement;
        if (!doc.querySelector('h1') || root.scrollWidth > root.clientWidth + 1) failures.push(frame.title + ' width');
        if (!doc.images.length) failures.push(frame.title + ' empty');
        for (const img of doc.images) {
          const box = img.getBoundingClientRect();
          if (!img.naturalWidth || !img.alt.trim() || box.width < 1 || box.x < -1 || box.right > root.clientWidth + 1)
            failures.push(frame.title + ' ' + img.alt);
        }
      }
      document.body.textContent = failures.length ? failures.join(', ') : 'passed ' + frames.length;
    }.toString() + '</script>');
  const result = execFileSync(chrome, ['--headless', '--disable-background-networking', '--disable-dev-shm-usage',
    '--user-data-dir=' + dir, '--dump-dom', pathToFileURL(file).href], {encoding:'utf8', timeout: 45000, stdio:'pipe'});
  const outcome = result.match(/<body>([^<]*)<\/body>/)?.[1];
  assert.equal(outcome, 'passed ' + (widths.length * pages.length));
});
