import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { originals, plan, publishGuides, render } from '../scripts/project-guides.mjs';

const base = 'https://chrisizworski.com';
const read = path => readFileSync(path, 'utf8');
const bytes = file => readFileSync(file);
const json = file => JSON.parse(read(file));
const guides = json('config/project-guides.json');
const pairs = json('config/field-photographs.json');
const previews = json('config/tool-images.json');
const catalog = new Map([...json('benchmarks/tool-network-registry.json').tools, ...previews].map(p => [p.id,p]));
const photos = originals(read);
const { pages, chapters } = plan(guides, pairs, catalog, photos, bytes);
const fileOf = path => 'public' + path + 'index.html';
const works = '/chris-izworski-works/';

test('each project question links the reader to distinct real destinations without touching external apps', () => {
  const tools = chapters.flatMap(c => c.tools);
  assert.equal(new Set(tools.map(tool => tool.canonical)).size, 50);
  assert.equal(pages.size, 59);
  assert.equal([...pages.values()].filter(e => e.chapter).length, 42);
  const output = render(read(fileOf(works)), works, pages.get(works), chapters, read);
  const section = output.split('<section id="project-guide"')[1].split('<!-- /field -->')[0];
  const nodes = JSON.parse(section.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
  assert.equal(nodes.filter(n => n.mentions).length, guides.length);
  // A mention points to the explorer. Only the explorer publishes the Dataset.
  const shipwrecks = base + '/great-lakes-shipwrecks/';
  const references = nodes.flatMap(n => n.mentions || []).filter(n => n.url === shipwrecks);
  assert.deepEqual(references, [{ '@id':shipwrecks, url:shipwrecks }]);
  const dataset = [...read(fileOf('/great-lakes-shipwrecks/')).matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)]
    .flatMap(m => JSON.parse(m[1])['@graph'] || []).find(n => n['@id'] === shipwrecks);
  assert.equal(dataset['@type'], 'Dataset');
  assert.ok(dataset.name.trim() && dataset.description.trim());
  for (const chapter of chapters) {
    assert.ok(section.includes('href="#' + chapter.id + '"'));
    assert.ok(section.includes('<section id="' + chapter.id + '">'));
    const node = nodes.find(n => n['@id'] === base + works + '#' + chapter.id);
    assert.equal(node.author['@id'], base + '/#person');
    assert.deepEqual(node.mentions.map(n => n.url), chapter.tools.map(t => t.canonical));
    for (const tool of chapter.tools) {
      assert.ok(section.includes('href="' + tool.canonical.replace(base + '/', '/') + '"'),tool.id);
      if (!tool.file) {
        assert.equal(node.mentions.find(n => n.url === tool.canonical)['@id'], undefined);
        continue;
      }
      const path = new URL(tool.canonical).pathname;
      assert.equal(pages.get(path).chapter.id, chapter.id);
      assert.ok(previews.some(p => p.file === tool.file));
    }
  }
});

test('the photo notes preserve the approved original, subject, byline and caption, including with scripts off', () => {
  const pictures = pairs.flatMap(p => p.frames.map(key => photos.get(key)));
  assert.equal(new Set(pictures.map(p => p.contentUrl)).size, 50);
  assert.equal(pictures.filter(p => p.url.includes('/outdoor-photo-journal/')).length, 20);
  for (const {path} of pairs) {
    const before = read(fileOf(path));
    const output = render(before,path,pages.get(path),chapters,read);
    const note = output.split('id="field-photographs"')[1].split('</section>')[0];
    assert.equal((note.match(/<figure>/g)||[]).length,2);
    for (const pic of pages.get(path).pair.images) {
      assert.ok(note.includes('href="' + pic.url.slice(base.length) + '"'), pic.url);
      assert.ok(note.includes('src="' + pic.contentUrl.slice(base.length) + '"'), pic.contentUrl);
      assert.ok(note.includes('width="' + pic.width + '" height="' + pic.height + '" loading="lazy"'));
      assert.ok(output.includes(JSON.stringify(pic)), 'unaltered journal metadata');
      if (pic.url.includes('/outdoor-photo-journal/')) {
        assert.ok(note.includes('Chris Izworski collection'));
        assert.equal(pic.creator, undefined);
      }
    }
    for (const re of [/<title>[^]*?<\/title>/i, /<h1\b[^]*?<\/h1>/i, /<link rel="canonical"[^>]+>/i,
      /<meta property="og:image"[^>]+>/i]) assert.equal(output.match(re)?.[0], before.match(re)?.[0]);
  }
});

test('unapproved frames, copies, repeated destinations and indexing conflicts stop the build', () => {
  const badPhoto = frames => () => plan([], [{path:works, frames}], catalog,photos,bytes);
  assert.throws(badPhoto(['009','100']), /unapproved/);
  assert.throws(badPhoto(['100','100']), /repeated photograph/);
  assert.throws(() => plan([guides[0],{...guides[0],id:'duplicated'}],[],catalog,photos,bytes),/repeated tool/);
  assert.throws(() => plan([{...guides[0],copy:'[missing|text]'}],[],catalog,photos,bytes), /unknown/);
  const html = read(fileOf(works));
  const apply = h => render(h, works, pages.get(works), chapters, read);
  assert.throws(() => apply(html.replace('<head>','<head><meta name="robots" content="noimageindex">')), /canonical or robots/);
  assert.throws(() => apply(html.replace('rel="canonical"', 'rel="alternate"')), /canonical or robots/);
});

test('the publishing pass is repeatable, leaves the source alone and registers every landing page with both photos', () => {
  const cache = new Map(), placements = [];
  const options = { read:file => cache.get(file) ?? read(file), bytes, previews,
    write:(file, body) => cache.set(file,body), addImage:(url,img) => placements.push([url,img]) };
  publishGuides({...options, inspect:false});
  assert.equal(placements.length,50);
  for (const [path, entry] of pages) {
    const html = options.read(fileOf(path));
    if (entry.chapter) assert.ok(html.includes('href="' + works + '#' + entry.chapter.id + '"'));
    for (const pic of entry.pair?.images || []) {
      assert.ok(placements.some(([url,img]) => url === base + path && img === pic.contentUrl));
    }
  }
  publishGuides({...options, inspect:true, write:() => assert.fail('check must never write')});
  const key = fileOf(works);
  cache.set(key,options.read(key).replace('id="project-guide"', 'id="wrong"'));
  assert.throws(() => publishGuides({...options,inspect:true}),/stale content/);
});

test('the dated page or article identifies its published photo section independently of app and data updates', () => {
  for (const { path } of pairs) {
    const html = render(read(fileOf(path)), path, pages.get(path), chapters, read);
    const nodes = [...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)]
      .map(m => JSON.parse(m[1])).flatMap(data => data['@graph'] || [data]);
    const id = base + path + '#field-photographs';
    const owners = nodes.filter(n => n.hasPart?.['@id'] === id);
    assert.equal(owners.length, 1, path);
    const owner = owners[0];
    assert.ok(['WebPage','CollectionPage','Article'].includes(owner['@type']), path);
    assert.equal(owner.url || owner['@id']?.split('#')[0], base + path, path);
    // The site freshness check reads the first modification date on the page.
    const stamp = html.match(/"dateModified"\s*:\s*"(\d{4}-\d\d-\d\d)/)?.[1];
    assert.ok(stamp && stamp >= '2026-12-29', path);
    assert.equal(owner.dateModified?.slice(0,10), stamp, path);
    assert.equal(nodes.filter(n => n['@id'] === id && n.image?.length === 2).length, 1, path);
  }
});
