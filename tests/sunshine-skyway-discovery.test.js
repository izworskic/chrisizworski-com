const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const chain = fs.readFileSync(path.join(ROOT, 'scripts', 'add-thunder-hole-to-sitemap.mjs'), 'utf8');
const discovery = fs.readFileSync(path.join(ROOT, 'scripts', 'add-sunshine-skyway-discovery.mjs'), 'utf8');

test('Sunshine Skyway discovery runs in the existing production build chain', () => {
  assert.match(chain, /add-maryland-bay-bridge-discovery\.mjs/);
  assert.match(chain, /add-sunshine-skyway-discovery\.mjs/);
});

test('Sunshine discovery owns canonical search surfaces without inventing aliases', () => {
  assert.match(discovery, /https:\/\/chrisizworski\.com\/sunshine-skyway-bridge\//);
  assert.match(discovery, /public\/sitemap\.xml/);
  assert.match(discovery, /public\/llms\.txt/);
  assert.match(discovery, /public\/synced-national-tools\/index\.html/);
  assert.match(discovery, /networkRole:'bridge'/);
});

test('Generated Skyway entry uses its own page date on both insert and update', t => {
  const { execFileSync } = require('node:child_process');
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'skyway-dates-'));
  t.after(() => fs.rmSync(temp,{recursive:true,force:true}));
  const put = (file,body) => {
    fs.mkdirSync(path.dirname(path.join(temp,file)),{recursive:true});
    fs.writeFileSync(path.join(temp,file),body);
  };
  const url = 'https://chrisizworski.com/sunshine-skyway-bridge/';
  put('benchmarks/tool-network-registry.json',JSON.stringify({tools:[{canonical:url}]}));
  put('public/synced-national-tools/index.html','<article data-tool-id="sunshine-skyway"></article><script type="application/ld+json">{"@graph":[{"@id":"https://chrisizworski.com/national-tools/#toollist","itemListElement":[]}]}</script>');
  put('public/llms.txt','');
  put('public/sitemap.xml','<urlset><url><loc>https://chrisizworski.com/</loc><lastmod>2026-01-01</lastmod></url></urlset>');
  const build = date => {
    const graph = [{'@type':'WebPage',url:'https://chrisizworski.com/',dateModified:'2026-01-01'},{'@type':'WebPage',url,dateModified:date}];
    put('public/sunshine-skyway-bridge/index.html','<script type="application/ld+json">'+JSON.stringify({'@graph':graph})+'</script>');
    execFileSync(process.execPath,[path.join(ROOT,'scripts/add-sunshine-skyway-discovery.mjs')],{cwd:temp,stdio:'pipe'});
  };
  for (const date of ['2026-12-22','2026-12-30']){
    build(date);
    const xml=fs.readFileSync(path.join(temp,'public/sitemap.xml'),'utf8');
    assert.equal(xml.split('<loc>'+url+'</loc>').length,2);
    assert.ok(xml.includes('<lastmod>'+date+'</lastmod>'));
    assert.ok(xml.includes('<lastmod>2026-01-01</lastmod>'));
  }
  assert.throws(()=>build('2026-02-29'),/invalid canonical page dateModified/);
});
