const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {canonicalResponse} = require('./helpers/pictured-rocks-response.cjs');
const url = 'https://chrisizworski.com/test-tool/';
const name = 'Chris Izworski';
const head = '<head><title>Waves &amp; Wind | Chris Izworski</title><link rel="canonical" href="'+url+'">' +
  '<meta content="Lake waves &amp; winds." name="description"><meta property="og:title" content="Lake forecast">';
const body = '</head><body><svg><title>Lake depth</title></svg><h1>Wind</h1></body>';
const fields = ['description','author','creator','og:title','og:description','twitter:title','twitter:description'];

async function check(html) {
  const {readHead} = await import('../scripts/complete-page-previews.mjs');
  const {metas} = readHead(html);
  for (const key of fields) {
    const value = metas.get(key)?.content;
    assert.equal(value?.split(name).length, 2, key + ' has one credit');
  }
  assert.ok(html.match(/<title>(.*?)<\/title>/)[1].includes(name));
  return metas;
}

test('page and social credits appear once without changing tool, images or rights',async () => {
  const {creditMetadata} = await import('../lib/creator-metadata.mjs');
  const inert = '<!-- <meta name="author" content="Old"> --><script>const s=\'<meta name="robots" content="noindex">\'</script>';
  const photo = '<meta property="og:image:alt" content="USACE photograph by Michelle Hill.">';
  const graph = '<script type="application/ld+json">{"@type":"ImageObject","creator":{"name":"Michelle Hill"}}</script>';
  const out = creditMetadata(head + inert + photo + graph + body);
  const metas = await check(out);
  assert.equal(metas.get('og:title').content, 'Lake forecast | Chris Izworski');
  assert.equal(metas.get('description').content, 'Lake waves &amp; winds. By Chris Izworski.');
  assert.ok(out.includes(inert+photo+graph+body));
  assert.equal(creditMetadata(out),out);
  assert.match(out,/"@type":"Person","@id":"https:\/\/chrisizworski.com\/#person","name":"Chris Izworski"/);
  assert.match(out,/"author":\{"@id":"https:\/\/chrisizworski.com\/#person"\}/);
});
test('skip drafts, off-site documents, missing heads and other authors',async () => {
  const {creditMetadata} = await import('../lib/creator-metadata.mjs');
  for (const src of [head,head.replace(url,'https://example.org/')+body,head+'<meta name="robots" content="noindex, follow">'+body,
    head+'<meta name="author" content="Another writer">'+body]) assert.equal(creditMetadata(src),src);
});
test('canonical responses and the separate Au Sable deployment credit the maker',async t => {
  await check((await canonicalResponse(t)).html);
  await check(fs.readFileSync('tool-sources/ausable-river-map/index.html','utf8'));
});
test('the tool feed credits the maker but independent reports retain their own bylines',async () => {
  const {channels,rss} = await import('../scripts/reader-feeds.mjs');
  const [tools, reports] = channels();
  const entries = rss(tools).split('<item>').slice(1);
  assert.equal(entries.length,tools.rows.length);
  for (const item of entries) assert.equal(item.match(/<dc:creator>Chris Izworski<\/dc:creator>/g)?.length,1);
  assert.doesNotMatch(rss(reports), /<dc:creator>Chris Izworski<\/dc:creator>/);
});
