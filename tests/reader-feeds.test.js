const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const read = path => readFileSync(path,'utf8');
const origin = 'https://chrisizworski.com/';
const normalize = value => new URL(value,origin).href.split('#')[0].replace(/\/$/,'');
const links = text => new Set([...text.split(/<body\b/i).pop().replace(/<script\b[^>]*>[^]*?<\/script>/gi,'').matchAll(/<a\b[^>]*?href="([^"]+)"/gi)].map(m=>normalize(m[1])));

test('report subscriptions keep each original publication and byline distinct', async()=>{
  const {channels,rss} = await import('../scripts/reader-feeds.mjs');
  const reporting=channels().find(c=>c.path==='/citations/reporting.xml');
  const feed=rss(reporting);
  const news=links(read('public/chris-izworski-news-coverage/index.html'));
  const citations=links(read('public/citations/index.html'));
  assert.equal(reporting.rows.length,20);
  assert.equal(new Set(reporting.rows.map(r=>r.publisher)).size,5);
  assert.doesNotMatch(feed,/<pubDate>|<dc:creator>Chris Izworski/);
  // A staff byline is an organization in the citation file. Print it as the outlet wrote it.
  assert.doesNotMatch(feed,/,<\/dc:creator>|, · /);
  assert.match(feed,/<dc:creator>The Midland Daily News<\/dc:creator>/);
  assert.match(feed,/<description>Midland Daily News · 2016-09-10<\/description>/);
  assert.match(feed,/<description>MLive · Cole Waterman · 2022-04-07<\/description>/);
  for(const r of reporting.rows) {
    assert.ok(news.has(normalize(r.url)) && citations.has(normalize(r.url)),r.url);
    assert.ok(r.authors.length && !r.url.startsWith(origin));
    assert.match(r.date,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(feed.includes('<link>'+r.url+'</link>'));
  }
  assert.throws(()=>rss({...reporting,rows:[...reporting.rows,reporting.rows[0]]}),/duplicate/);
  assert.throws(()=>rss({...reporting,rows:[{url:'http://internal.invalid/',title:'Removed'}]}),/destination/);
});

test('directory subscriptions use one canonical per tool and XML-safe text',async()=>{
  const {catalog,channels,rss} = await import('../scripts/reader-feeds.mjs');
  const tools=catalog(), urls=new Set(tools.map(t=>normalize(t.url)));
  assert.equal(urls.size,tools.length);
  const directory=links(read('public/tools/index.html'));
  for(const t of tools) {
    assert.ok(t.title.trim());
    assert.ok(directory.has(normalize(t.url)),t.url);
    assert.ok(!t.url.includes('vercel.app'));
  }
  const sample={...channels()[0],rows:[{title:'Wet & windy <today>',url:origin+'water/'}]};
  assert.match(rss(sample),/Wet &amp; windy &lt;today&gt;/);
  const {pages,route} = require('../scripts/fieldbook-pages.cjs');
  for (const worksheet of pages) {
    const link = route(worksheet);
    assert.ok(urls.has(normalize(link)),link);
    assert.ok(urls.has(normalize(worksheet.url)),worksheet.url);
    const guide = read('public'+link+'index.html');
    assert.ok(guide.includes('href="'+origin+'tools/feed.xml"'));
    assert.ok(guide.includes('href="'+worksheet.url+'"'));
  }
  const guides=read('public/tools/index.html').split('id="browse-field-guides"')[1].split('id="fieldbook-comparisons"')[0];
  const destinations=links(guides);
  assert.ok(destinations.size>=68);
  for (const url of destinations) assert.ok(urls.has(url),url);
  assert.ok(urls.has(normalize('https://garden.chrisizworski.com/')));
  assert.ok(urls.has(normalize(origin+'melvin-price/')));
  assert.ok(!urls.has(normalize(origin+'national-tools/melvin-price-live/')));
});

test('contextual links keep the decision, the sources and existing anchors intact',async()=>{
  const {followUps,connect}=await import('../scripts/related-reading.mjs');
  const registry=JSON.parse(read('benchmarks/tool-network-registry.json'));
  const pages=JSON.parse(read('config/tool-images.json'));
  for(const [id,[to]] of followUps) {
    const p=pages.find(v=>v.id===id);
    const before=read(p.file), next=connect(before,id,registry);
    assert.equal(next,connect(next,id,registry),id);
    assert.ok(links(next).has(normalize(registry.tools.find(x=>x.id===to).canonical)),id);
    assert.equal(next.replace(/\n<p data-reader-next[^]*?<\/p>\n/,''),before,id);
    // A reader should not need the footer to find the next step.
    const at=next.indexOf('<p data-reader-next');
    if(at>=0) assert.equal((next.slice(0,at).match(/<footer\b/g)||[]).length,(next.slice(0,at).match(/<\/footer\b/g)||[]).length,id);
  }
  // The shared site menu links to the Gazette on every page. The reader still gets the sentence in the page.
  const {addSiteNavigation}=await import('../lib/site-navigation.mjs');
  const detroit=addSiteNavigation(read('public/detroit-river-freighters/index.html'),'/detroit-river-freighters/');
  assert.ok(detroit.includes('<div class="ci-more">') && detroit.includes('href="/great-lakes-gazette/">Gazette</a>'));
  const linked=connect(detroit,'detroit-freighters',registry);
  assert.equal((linked.match(/data-reader-next/g)||[]).length,1);
  assert.ok(linked.includes('Once your ship clears the Detroit River, read <a style="color:inherit;text-decoration:underline" href="/great-lakes-gazette/">the Great Lakes Gazette</a> for the day’s freighter movements across the lakes.'));
  assert.equal(connect(linked,'detroit-freighters',registry),linked);
  // Every ship watch that times a passage leads to the daily shipping report.
  const toGazette=[...followUps].filter(([,[to]])=>to==='gazette').map(([id])=>id);
  assert.equal(toGazette.length,19);
  for(const id of toGazette) assert.equal(registry.tools.find(t=>t.id===id).cluster,'great-lakes-shipping',id);
});

test('guide metadata survives regeneration without changing body, source or calculations', async()=>{
  const {previewForGuide}=await import('../scripts/reading-guides.mjs');
  const pages=JSON.parse(read('config/reading-guides.json')).filter(g=>g.preview);
  assert.equal(pages.length,51);
  for(const g of pages) {
    const src=read(g.file || 'public'+g.path+(g.path.endsWith('/')?'index.html':''));
    const out=previewForGuide(src,g);
    assert.equal(out.slice(out.indexOf('</head>')),src.slice(src.indexOf('</head>')),g.path);
    assert.equal((out.match(/"og:image"/g)||[]).length,1,g.path);
    assert.equal((out.match(/"twitter:image"/g)||[]).length,1,g.path);
    assert.ok(out.includes('type="application/rss+xml"'),g.path);
    assert.equal(previewForGuide(out,g),out,g.path);
    assert.throws(()=>previewForGuide(src,{...g,path:'/wrong-path/'}),/canonical/);
    assert.throws(()=>previewForGuide(out,{...g,preview:origin+'changed.jpg'}),/Review changed/);
  }
});
