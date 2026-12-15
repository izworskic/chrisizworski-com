const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/michigan-paddling-map/index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public/michigan-paddling-map/app.js'), 'utf8');

test('the paddling map page is a static page with the hub head, ads and both engines', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/michigan-paddling-map\/">/);
  assert.match(html, /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-8222782620788075/);
  for (const src of ['/vendor/leaflet/leaflet.js', '/assets/paddle-river-read.js', '/assets/paddle-float-planner.js', '/michigan-paddling-map/app.js']) assert.ok(html.includes(src), src);
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert.doesNotMatch(html, /\/api\//, 'no server function');
});

test('the page credits OpenStreetMap under the ODbL and names every source', () => {
  assert.match(html, /Open Database License \(ODbL\)/);
  assert.match(html, /openstreetmap\.org\/copyright/);
  for (const s of ['Michigan Department of Natural Resources', 'U.S. Geological Survey', 'Geofabrik']) assert.ok(html.includes(s), s);
  assert.match(html, /not a safety system/);
});

test('names and other text from the data are escaped before they reach the page', () => {
  assert.match(app, /const esc = /);
  // Every template literal that inserts a site, river or hazard name goes through esc().
  for (const m of app.matchAll(/\$\{([^}]*\.(name|label|paddle|advice)[^}]*)\}/g)) assert.match(m[1], /esc\(/, m[1]);
});

test('the page is listed in the sitemap and linked from the paddling page', () => {
  assert.match(fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8'), /chrisizworski\.com\/michigan-paddling-map\//);
  assert.ok(fs.readFileSync(path.join(root, 'public/michigan-paddling/index.html'), 'utf8').includes('href="/michigan-paddling-map/"'));
});

test('launch pins get a Google Maps location search, never turn-by-turn directions', () => {
  assert.doesNotMatch(app, /maps\/dir\//);
  assert.match(app, /VisitorMapLinks/);
  assert.match(app, /featureSearch\(/);
  assert.ok(html.includes('/assets/visitor-map-links.js'));
});

test('searches and "Near me" list their launches as buttons, so the map is not the only way in', () => {
  assert.match(html, /<ul class="results" id="results"/);
  assert.match(app, /function listResults\(/);
  assert.match(app, /class="result"/);
});

test('river guide surfaces have distinct canonical ownership and static route links',()=>{
 const names=['jordan-river','rifle-river','betsie-river','muskegon-river','grand-river'];
 const sitemap=fs.readFileSync(path.join(root,'public/sitemap.xml'),'utf8');
 for(const name of names){const url='/michigan-paddling-map/'+name+'/';const page=fs.readFileSync(path.join(root,'public',url,'index.html'),'utf8');assert.ok(page.includes('rel="canonical" href="https://chrisizworski.com'+url+'"'));assert.ok(sitemap.includes('https://chrisizworski.com'+url));assert.ok(html.includes('href="'+url+'"'));assert.match(page,/\?site=[^"]+&amp;to=/);assert.match(page,/reported car spaces/i);assert.match(page,/not a safety rating/);assert.match(page,/#person/);assert.ok(page.match(/<title>(.*?)<\/title>/)[1].replace(/&amp;/g,'&').length<=60);assert.equal((page.match(/<h1[ >]/g)||[]).length,1);}
 for(const url of ['au-sable-river','michigan-paddling/manistee-river']){const page=fs.readFileSync(path.join(root,'public',url,'index.html'),'utf8');assert.match(page,/id="atlas-floats"/);assert.ok(page.includes('https://chrisizworski.com/'+url+'/'));}
});
