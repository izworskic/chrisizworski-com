import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const site = 'https://chrisizworski.com';
const read = path => readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');
const biography = site + '/chris-izworski/';
const person = site + '/#person';
const editions = ['daily.michigantroutreport.com', 'daily.michiganbirdingreport.com', 'gazette.chrisizworski.com'];
const routes = ['author', 'publications', 'bay-city', 'ai-911', 'nena-the-call'];
const pages = {};
for (const route of routes) {
  const slug = 'chris-izworski-' + route + '/';
  const url = site + '/' + slug;
  const html = read(slug + 'index.html');
  const nodes = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  pages[route] = {html, nodes};
  test('creator, visible photograph and preview agree on ' + route, () => {
    assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
    assert.ok(html.includes('<link rel="author" href="' + biography + '">'));
    const creator = nodes.find(e => e['@id'] === person);
    assert.equal(creator['@type'], 'Person');
    for (const link of creator.sameAs) {
      assert.ok(!editions.includes(new URL(link).hostname) || link === 'https://gazette.chrisizworski.com/chris-izworski');
      assert.ok(new URL(link).pathname !== '/');
    }
    const image = nodes.find(e => e['@type'] === 'ImageObject');
    const src = new URL(image.contentUrl);
    assert.equal(src.origin, site);
    assert.ok(readFileSync(new URL('../public' + src.pathname, import.meta.url)).length > 1000);
    assert.ok(html.includes('<img src="' + src.pathname + '" width="' + image.width + '" height="' + image.height + '"'));
    assert.ok(html.includes('property="og:image" content="' + image.contentUrl + '"'));
    assert.ok(html.includes('name="twitter:image" content="' + image.contentUrl + '"'));
    const page = nodes.find(e => e.url === url || e.mainEntityOfPage === url);
    assert.equal((page.primaryImageOfPage || page.image)['@id'], image.contentUrl);
    const portrait = src.pathname.includes('/portraits/');
    assert.equal((portrait ? image.about : image.creator)['@id'], person);
    assert.equal(portrait ? creator.image['@id'] : creator.image, site + '/assets/portraits/chris-izworski.webp');
    for (const file of ['image-sitemap.xml', 'sitemap.xml', 'sitemap-reputation.xml']) {
      const blocks = read(file).split('<url>').filter(x => x.includes('<loc>' + url + '</loc>'));
      assert.equal(blocks.length, 1);
      assert.ok(blocks[0].includes(file.startsWith('image') ? '<image:loc>' + image.contentUrl + '</image:loc>' : '<lastmod>' + page.dateModified + '</lastmod>'));
    }
  });
}
test('editions link to their publisher archives and distinguish observers', () => {
  for (const {html, nodes} of [pages.author, pages.publications]) {
    const list = nodes.find(e => e['@type'] === 'ItemList') || nodes.find(e => e['@type'] === 'CollectionPage').mainEntity;
    for (const host of editions) {
      const base = 'https://' + host + '/';
      const record = list.itemListElement.find(e => e.item.url === base);
      assert.equal(record.item.publisher['@id'], person);
      assert.ok(html.includes('href="' + base + 'chris-izworski"'));
    }
  }
  assert.match(pages.publications.html, /eBird contributor/);
});
test('professional references separate the article citation, launch and webinar', () => {
  for (const key of ['ai-911', 'nena-the-call']) {
    const {html} = pages[key];
    assert.ok(html.includes('https://www.apcointl.org/courses/lessons-learned-from-the-first-eccs-to-automate-non-emergency-calls-webinar-78131/'));
    assert.ok(html.includes('https://www.wnem.com/2024/08/23/ai-answer-non-emergency-calls-saginaw-co/'));
  }
  const article = pages['nena-the-call'].nodes.find(e => e['@type'] === 'WebPage').mainEntity;
  assert.equal(article.author['@id'], person);
  assert.equal(article.isPartOf.issueNumber, '51');
  assert.ok(pages.author.html.includes(article.name));
});

test('issue 51 points to the signed feature, with its publication month and printed pagination', () => {
  const issue = 'https://www.thecall-digital.com/nenq/0125_issue_51';
  const link = issue + '/MobilePagedArticle.action?articleId=2054315';
  const note = pages['nena-the-call'];
  const article = note.nodes.find(n => n['@type'] === 'WebPage').mainEntity;
  const credits = pages.author.nodes.find(n => n['@type'] === 'ItemList').itemListElement;
  assert.deepEqual(credits.find(e => e.item.url === link)?.item, article);
  assert.equal(article.url, link);
  assert.equal(article.datePublished, '2025-04');
  assert.equal(article.isPartOf.url, issue);
  assert.equal(article.pagination, '8–11');
  assert.ok(note.html.includes('href="' + issue + '"'));
  assert.match(note.html, /April 2025, pages 8–11/);
  assert.doesNotMatch(note.html, /does not link directly/);
  assert.match(read('timeline/index.html'), /Apr 2025<\/div>\s*<div class="t-title"><strong>NENA/);
  for (const page of ['', 'media/', 'press/', 'timeline/', 'projects/', 'citations/', 'case-studies/',
    'chris-izworski-news-coverage/', 'chris-izworski-nena-the-call/', 'chris-izworski-author/']) {
    const body = read(page + 'index.html').split(/<body[^>]*>/)[1];
    assert.ok(body.includes('href="' + link + '"'), page + ' needs a visible publisher link');
    assert.doesNotMatch(body, /strongest third-party validations|highest-profile editorial placement/);
  }
});

// Use the runner's Chrome, without a server, external requests or new dependencies.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const browser = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/lib/chromium/chromium'].filter(Boolean).find(p => existsSync(p));
test('visible profile images and headings fit at 320, 390, 768 and 1366 px', {skip: !browser && 'No local Chrome'}, () => {
  const dir = mkdtempSync(join(tmpdir(), 'publication-layout-'));
  try {
    let frames = '';
    for (const key of routes) {
      const markup = pages[key].html.replace(/<link [^>]*>/g, '').replace(/<script[\s\S]*?<\/script>/g, '')
        .replace(/<img src="([^"]+)"/g, (_, src) => {
          const bytes = readFileSync(new URL('../public' + src, import.meta.url));
          return '<img src="data:image/' + (src.endsWith('.jpg') ? 'jpeg' : 'webp') + ';base64,' + bytes.toString('base64') + '"';
        });
      const escaped = markup.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
      for (const width of [320, 390, 768, 1366]) {
        frames += '<iframe title="' + key + width + '" width="' + width + '" height="844" srcdoc="' + escaped + '"></iframe>';
      }
    }
    const file = join(dir,'layout.html');
    writeFileSync(file, '<!doctype html><meta charset="utf-8"><body>' + frames + `<script>
      onload = () => {
        const results = Array.from(document.querySelectorAll('iframe'), f => {
          const doc = f.contentDocument, image = doc.images[0];
          return [f.title, doc.documentElement.scrollWidth <= Number(f.width) && doc.querySelectorAll('h1').length === 1 &&
            image && image.naturalWidth === Number(image.getAttribute('width')) &&
            image.naturalHeight === Number(image.getAttribute('height')) && image.getBoundingClientRect().width > 50];
        });
        document.body.textContent = JSON.stringify(results);
      };
    </script>`);
    const output = execFileSync(browser, ['--headless','--disable-gpu','--disable-background-networking','--no-first-run',
      '--user-data-dir=' + dir, '--dump-dom', pathToFileURL(file).href], {encoding:'utf8', timeout:30000, maxBuffer:8000000});
    const results = JSON.parse(output.match(/<body>(\[.*\])<\/body>/)?.[1] || '[]');
    assert.equal(results.length, routes.length * 4);
    assert.deepEqual(results.filter(([,ok]) => !ok), []);
  } finally {
    rmSync(dir,{recursive:true, force:true});
  }
});
