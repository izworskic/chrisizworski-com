const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

test('retired report and frame cannot return through the catalog or generators', () => {
  for (const file of ['public/my-winter/index.html','public/embed/my-winter/index.html',
    'scripts/render-my-winter-social.cjs']) assert.ok(!fs.existsSync(path.join(root,file)), file);
  assert.deepEqual(fs.readdirSync(path.join(root,'public/assets')).filter(s=>/^my-winter[.-]/.test(s)),[]);
  for (const file of ['public/tools/index.html','public/sitemap.xml','public/sitemap-winter.xml',
    'data/hub-search/corpus.json','public/assets/seasonal-discovery-data.js','public/index.html',
    'benchmarks/tool-network-registry.json','scripts/inject-ga4.mjs']) {
    const source = fs.readFileSync(path.join(root,file),'utf8');
    assert.ok(!/my-winter|\bMy Winter\b/i.test(source), file);
  }
});

test('old report bookmarks have one live successor and a retired frame gets no page redirect', () => {
  const redirects = require('../vercel.json').redirects;
  for (const source of ['/my-winter','/my-winter/','/my-winter/index.html']) {
    assert.deepEqual(redirects.filter(r => r.source===source),
      [{source, destination:'/snow-storm-timeline/', permanent:true}]);
  }
  assert.ok(!redirects.some(r => r.source.startsWith('/embed/my-winter')));
  assert.ok(fs.existsSync(path.join(root,'public/snow-storm-timeline/index.html')));
});
