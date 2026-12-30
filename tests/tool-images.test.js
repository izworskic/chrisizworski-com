const {test} = require('node:test');
const assert = require('node:assert/strict');
const {applyToolImage} = require('../lib/tool-images.js');
const pages = require('../config/tool-images.json');
const proxy = require('../lib/tool-shell-images.json');
const registry = require('../benchmarks/tool-network-registry.json').tools;
const rows = [...pages, ...proxy];

test('distinct canonical tool images with dimensions and accessible descriptions', () => {
  for (const key of ['id','canonical','image','hash']) assert.equal(new Set(rows.map(p=>p[key])).size,rows.length,key);
  for (const p of rows) {
    assert.match(p.image,/^https:\/\//);
    assert.doesNotMatch(p.image,/^https:\/\/(?:commons\.wikimedia\.org\/wiki\/Special:|assets\.science\.nasa\.gov\/)/i, 'Use a crawlable image URL for '+p.id);
    assert.ok(p.alt.trim() && p.width>0 && p.height>0 && p.bytes>0,p.id);
    assert.ok(['image/jpeg','image/webp','image/png'].includes(p.type));
    if (p.kind==='view'||p.kind==='map') assert.deepEqual([p.width,p.height],[1200,630]);
  }
  const delegated = new Set(['living-garden','national-white-christmas','white-christmas-map','white-christmas-michigan','tahquamenon','isle-royale-ferry']);
  for (const tool of registry) {
    if (new URL(tool.canonical).hostname!=='chrisizworski.com'||delegated.has(tool.id)||tool.searchTreatment?.status==='noindex-pilot') continue;
    assert.ok(rows.some(o=>o.canonical===tool.canonical),'Add a canonical tool picture for '+tool.id);
  }
});

test('canonical HTML only, preserving identity, other directives, non-HTML scripts and controls', () => {
  const p=proxy[0];
  const input='<html><head><title>Ice &amp; water</title><meta name="description" content="Test &amp; explore">'+
    '<link rel="canonical" href="'+p.canonical+'"><meta name="robots" content="index,follow,max-snippet:-1">'+
    '<meta property="og:image" content="old"><meta property="og:image" content="old2"><meta name="twitter:card" content="summary">'+
    '<script type="application/ld+json">{"@graph":[{"@type":"Person","image":"portrait"},{"@type":"WebPage","name":"Guide"}]}</script>'+
    '</head><body><main>Original</main><script>const x="<meta property=og:image>"</script></body></html>';
  const out = applyToolImage(input,proxy);
  assert.equal(applyToolImage(out,proxy),out);
  for(const name of ['og:image','og:image:type','og:image:alt','twitter:image','twitter:card','twitter:image:alt','twitter:title','twitter:description']) assert.equal(out.split('"'+name+'"').length,2,name);
  assert.match(out,/max-snippet:-1,max-image-preview:large/);
  assert.match(out,/Ice &amp; water/); assert.match(out,/Test &amp; explore/);
  assert.match(out,/primaryImageOfPage/);assert.match(out,/"image":"portrait"/);
  assert.match(out,/<main>Original<\/main>/);assert.match(out,/const x="<meta property=og:image>"/);
  assert.ok(out.includes('<img src="'+p.image+'"'));assert.ok(out.includes('loading="lazy"'));
  for(const ctrl of ['noindex','noimageindex','max-image-preview:none','max-image-preview:standard','none','nofollow']){
    const page=input.replace('index,follow',ctrl);
    assert.equal(applyToolImage(page,proxy),page);
  }
  const other=input.replace(p.canonical,'https://example.org/');
  assert.equal(applyToolImage(other,proxy),other);
});

test('reference pictures credit the photographer and preserve the original decision', () => {
  const sources = rows.filter(p=>p.reference);
  assert.deepEqual(sources.map(p=>p.id).sort(), ['gauley','oregon','price','thunderHole','waterfalls']);
  for (const p of sources) {
    const body='<main><button>Show conditions</button></main>';
    const input='<head><title>Guide</title><meta name="description" content="Today"><link rel="canonical" href="'+p.canonical+'"></head><body>'+body+'<footer></footer></body>';
    const out=applyToolImage(input,[p]);
    assert.equal(applyToolImage(out,[p]),out);
    assert.ok(out.includes(body));
    assert.ok(out.includes('href="'+p.reference.link+'"'));
    assert.ok(out.includes('href="'+p.reference.source+'"'));
    assert.ok(out.includes('content="'+p.image+'"'));
    assert.equal((out.match(/data-tool-picture/g)||[]).length,1);
    const page=[...out.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)]
      .map(m=>JSON.parse(m[1])).find(o=>o['@type']==='WebPage');
    assert.equal(page.primaryImageOfPage.creditText,p.reference.credit);
    assert.equal(page.primaryImageOfPage.creator,undefined);
    assert.throws(()=>applyToolImage(input,[{...p,reference:{...p.reference,link:'javascript:alert(1)'}}]),/reference/);
  }
});
