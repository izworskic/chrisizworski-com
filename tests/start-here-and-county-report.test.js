const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');
const { execFileSync, spawnSync } = require('node:child_process');
const read = path => readFileSync('public/' + path, 'utf8');
const page = slug => read(slug + '/index.html');
const finder = page('start-here');
const report = page('michigan-911-executive-director');
const graph = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];

test('the guide has ordinary links and the credited original bay photograph', () => {
  const entries = [...finder.matchAll(/<li data-terms="[^"]*"><a href="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(entries).size, 29);
  assert.ok(entries.includes('https://izworskic.github.io/911/michigan-calls/'));
  assert.ok(entries.includes('/heirloom-variety-matchmaker/'));
  assert.ok(entries.includes('/michigan-911-executive-director/#calls-by-month'));
  assert.ok(entries.includes('https://michiganbirdingreport.com/chris-izworski-michigan-birding-field-notes#count'));
  for (const href of entries.filter(url => url.startsWith('/'))) {
    const [slug, hash] = href.slice(1).split('#');
    assert.ok(existsSync('public/' + slug + 'index.html'), href);
    if (hash) assert.ok(read(slug + 'index.html').includes('id="' + hash + '"'), href);
  }
  const ref = graph(page('chris-izworski-photos')).find(n => n['@type'] === 'ImageGallery')
    .hasPart.flatMap(group => group.image).find(image => image.url.endsWith('#frame-103'));
  const photo = graph(finder).find(n => n['@type'] === 'ImageObject');
  assert.deepEqual(photo, ref);
  assert.equal(photo.creator['@id'], 'https://chrisizworski.com/#person');
  assert.equal(graph(finder).find(n => n['@type'] === 'WebPage').primaryImageOfPage['@id'], photo['@id']);
  assert.ok(finder.includes('<img src="' + new URL(photo.contentUrl).pathname + '"'));
  assert.ok(finder.includes('property="og:image" content="' + photo.contentUrl + '"'));
  const record = read('image-sitemap.xml').split('<url>').find(row => row.includes('/start-here/</loc>'));
  assert.ok(record.includes('<image:loc>' + photo.contentUrl + '</image:loc>'));
});

test('the 24 monthly rows reconcile by line and month with the published report on page 130', () => {
  const months = [...report.matchAll(/<tr><th scope="row">([A-Z][a-z]{2}) (202[12])<\/th>(.+?)<\/tr>/g)];
  assert.equal(months.length, 24);
  const sums = [[135369,152441,287810],[128787,154537,283324]];
  const rows = months.map(([, name, year, cells], i) => {
    assert.equal(year, i < 12 ? '2021' : '2022');
    assert.equal(name, 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[i % 12]);
    const values = [...cells.matchAll(/<td>([\d,]+)<\/td>/g)].map(m => Number(m[1].replaceAll(',', '')));
    assert.equal(values.length, 3);
    assert.equal(values[0] + values[1], values[2]);
    return values;
  });
  for (const [i, annual] of sums.entries()) {
    const year = rows.slice(12*i,12*i+12);
    assert.deepEqual(annual.map((_,col) => year.reduce((sum,row) => sum+row[col],0)), annual);
  }
  assert.deepEqual(rows[17], [11751,14540,26291]);
  assert.deepEqual(rows[18], [12082,13755,25837]);
  assert.match(report,/February%207%20Regular%20Meeting.pdf#page=130/);
});

test('local controls filter, recover and change the busiest month with the unit', t => {
  const chrome = [process.env.CHROME_PATH, 'google-chrome', 'chromium'].filter(Boolean)
    .find(bin => spawnSync(bin, ['--version'], {timeout:3000}).status===0);
  if (!chrome) return t.skip('No local Chrome');
  const dir = mkdtempSync(join(tmpdir(),'saginaw-months-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const fixture = join(dir,'index.html');
  const result = function() {
    const find = document.getElementById('find-words');
    find.value = '9-1-1 call volume';
    find.dispatchEvent(new Event('input'));
    const visible = () => [...document.querySelectorAll('#guide-results li:not([hidden])')];
    if (visible().length !== 1 || !visible()[0].querySelector('a').href.endsWith('#calls-by-month')) return 'route';
    find.value = 'absent';
    find.dispatchEvent(new Event('input'));
    if (visible().length) return 'empty';
    document.getElementById('clear-guide').click();
    if (visible().length !== 29) return 'reset';
    const plot = document.getElementById('monthly-plot');
    if (plot.hidden || document.getElementById('call-2022').textContent !== '26,291') return 'combined';
    const select = (id,value) => {
      const node=document.getElementById(id);
      node.value=value;
      node.dispatchEvent(new Event('change'));
    };
    select('call-line','1');
    if (document.getElementById('call-2022').textContent !== '12,082') return '911';
    select('call-unit','day');
    if (document.getElementById('call-2022').textContent !== '391.7') return 'days';
    document.getElementById('peak-2021').click();
    if (document.getElementById('call-2022').textContent !== '389.7') return 'compare';
    return 'passed';
  };
  const body = html => html.split('<body>')[1].split('</body>')[0].replace(/<img\b[^>]*>/g,'');
  writeFileSync(fixture,'<!doctype html><meta charset="utf-8"><body>' + body(finder) + body(report) +
    '<script>' + read('assets/start-here.js') + read('assets/saginaw-call-volume.js') +
    'document.body.textContent = ('+ result.toString() +')()</script>');
  const html = execFileSync(chrome, ['--headless','--disable-background-networking','--disable-dev-shm-usage',
    '--user-data-dir='+dir, '--dump-dom',pathToFileURL(fixture).href],{encoding:'utf8',timeout:40000,stdio:'pipe'});
  assert.match(html, /<body>passed<\/body>/);
});

test('the directory lists the Matchmaker once and the dispatch guide uses the state table', () => {
  const tools = page('tools');
  const url = '/heirloom-variety-matchmaker/';
  const cards = [...tools.matchAll(/class="tool-title"><a href="([^"]+)"/g)];
  assert.equal(cards.filter(m => m[1] === url).length, 1);
  const list = graph(tools).find(n => n['@id']?.endsWith('/tools/#toollist'));
  assert.equal(list.itemListElement.filter(n => n.item.url === 'https://chrisizworski.com' + url).length, 1);
  const compare = 'https://izworskic.github.io/911/michigan-calls/';
  const career = page('chris-izworski-911');
  for (const source of [finder, career, page('citations')]) assert.ok(source.includes('href="' + compare + '"'));
  for (const pageNumber of [21, 23]) assert.ok(career.includes('2026-Annual-Report-to-the-Michigan-Legislature.pdf#page=' + pageNumber));
});
