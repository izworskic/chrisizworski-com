const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {applyToolImage} = require('../lib/tool-images.js');
const rows = [...require('../config/tool-images.json'), ...require('../lib/tool-shell-images.json')];
const read = path => fs.readFileSync(__dirname+'/../public/'+path, 'utf8');
const base = 'https://chrisizworski.com/';
function nodes(html) {
  const data = [];
  const visit = o => {
    if (!o || typeof o !== 'object') return;
    if (o['@type']) data.push(o);
    Object.values(o).forEach(visit);
  };
  for (const [,script] of html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)) visit(JSON.parse(script));
  return data;
}

test('published tool roles match each exact original and its credit', () => {
  const journal = ['chris-izworski-photos','outdoor-photo-journal'].flatMap(slug => nodes(read(slug+'/index.html')));
  for (const p of rows.filter(p => p.original)) {
    const {role, url, credit, id} = p.original;
    if (url.startsWith(base)) {
      const source = journal.find(o => o.contentUrl === p.image && o.url === url);
      assert.ok(source && source[role]?.['@id'] === base+'#person', p.id);
      assert.equal(source.creditText, credit);
      if (id) assert.equal(source['@id'], id);
      assert.match(read(new URL(url).pathname.substring(1)+'index.html'),new RegExp('id="'+new URL(url).hash.substring(1)+'"'));
    } else {
      assert.equal(role,'contributor');
      assert.match(credit,/AI-generated illustration/);
      const slug = new URL(p.image).pathname.split('/').pop().replace(/\.webp$/,'');
      assert.equal(url,'https://phenology.chrisizworski.com/illustrations#'+slug);
    }
    const html = '<head><link rel="canonical" href="'+p.canonical+'"><title>Example</title><meta name="description" content="Guide"></head><body></body>';
    const out = applyToolImage(html,[p]);
    const image = nodes(out).find(o => o.contentUrl === p.image);
    assert.equal(image[role]['@id'],base+'#person');
    assert.equal(image.creditText, credit);
    if (role!=='creator') assert.ok(!image.creator);
    assert.ok(out.includes('href="'+url+'"') && out.includes('href="'+p.image+'"'));
  }
});

test('each project or author preview resolves to a visible, dimensioned image on its own page', () => {
  const xml = read('image-sitemap.xml');
  const seen = new Set();
  for (const slug of ['chris-izworski-photos','chris-izworski-freighter-view-farms','chris-izworski-works','projects','citations']) {
    const html = read(slug+'/index.html'), graph = nodes(html);
    const canonical = base+slug+'/';
    const page = graph.find(n => n['@type']==='WebPage' && n['@id']===canonical);
    const obj = graph.find(n => n['@id'] === page.primaryImageOfPage['@id']);
    assert.deepEqual(page.image, page.primaryImageOfPage);
    assert.ok(!seen.has(obj.contentUrl));
    seen.add(obj.contentUrl);
    for (const key of ['og:image','twitter:image']) assert.ok(html.includes(key+'" content="'+obj.contentUrl+'"'));
    for (const key of ['width','height']) assert.ok(html.includes('og:image:'+key+'" content="'+obj[key]+'"'));
    assert.ok(html.includes('<img src="'+new URL(obj.contentUrl).pathname+'"'),slug);
    assert.ok(xml.split('<loc>'+canonical+'</loc>')[1].split('</url>')[0].includes('<image:loc>'+obj.contentUrl+'</image:loc>'));
  }
});

test('switching a lead visual preserves the original photographer and asset', () => {
  const p = rows.find(o => o.kind === 'map');
  const old = {'@type':'ImageObject','@id':'#photo',contentUrl:'https://example.org/old.jpg',creditText:'Original photographer'};
  const graph = [old,{'@type':'WebPage',url:p.canonical,primaryImageOfPage:{'@id':'#photo'},image:{'@id':'#photo'}}];
  const html = '<head><link rel="canonical" href="'+p.canonical+'"><title>Test</title><meta name="description" content="Guide"><script type="application/ld+json">'+JSON.stringify(graph)+'</script></head><body></body>';
  const out = nodes(applyToolImage(html,[{...p,replacePrimary:true}]));
  assert.deepEqual(out.find(n=>n['@id']==='#photo'),old);
  assert.equal(out.find(n=>n.url===p.canonical).image, p.image);
  assert.equal(out.find(n=>n.contentUrl===p.image).creditText,'Map data from Natural Earth');
});
