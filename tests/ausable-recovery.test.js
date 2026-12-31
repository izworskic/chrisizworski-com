const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const root = path.join(__dirname, '../tool-sources/ausable-river-map');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const provenance = JSON.parse(readFileSync(path.join(root, 'provenance.json'), 'utf8'));
// Later owner-approved edits, each recorded with the exact original text it replaced.
const declaredEdits = JSON.parse(readFileSync(path.join(root, 'declared-edits.json'), 'utf8'));

function undoDeclaredEdits(text) {
  let out = text;
  for (const edit of [...declaredEdits].reverse()) {
    assert.equal(out.split(edit.replacement).length - 1, 1, `declared edit not found exactly once: ${edit.reason}`);
    out = out.replace(edit.replacement, () => edit.original);
  }
  return out;
}

test('Au Sable recovery preserves every original byte except the declared authority additions and declared edits', () => {
  const credit = '<footer class="creator-credit">Built by <a href="https://chrisizworski.com/chris-izworski/" rel="author">Chris Izworski</a></footer>';
  const publisher = ',"publisher":{"@id":"https://chrisizworski.com/#person"}';
  assert.equal(html.split(publisher).length - 1, 3);
  assert.equal(html.split(credit).length - 1, 1);
  const original = undoDeclaredEdits(html).replaceAll(publisher, '')
    .replace('\n ' + credit, '')
    .replace(/<style>\n\.creator-credit\{[\s\S]*?<\/style>\n<\/head>/, '</head>');
  assert.equal(createHash('sha1').update(original).digest('hex'), provenance.originalIndexSha1);
  assert.equal(createHash('sha256').update(original).digest('hex'), provenance.originalIndexSha256);
});

test('Au Sable source defines canonical publishing identity and keeps all supporting files', async () => {
  const { auditStructuredAuthority } = await import('../lib/tool-authority-identity.mjs');
  const { hasVisibleCreatorAttribution } = await import('../lib/creator-attribution.mjs');
  const graph = JSON.parse(html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1])['@graph'];
  const result = auditStructuredAuthority({ nodes: graph, documentNodes: graph, personId: 'https://chrisizworski.com/#person', homepage: 'https://chrisizworski.com/' });
  assert.deepEqual(result.errors, []);
  assert.equal(hasVisibleCreatorAttribution(html), true);
  assert.equal(provenance.originalFiles.length, 50);
  assert.equal(new Set(provenance.originalFiles.map(file => file.path)).size, 50);
  for (const name of ['api/share.js', 'api/snapshot.js', 'vercel.json', 'robots.txt', 'sitemap.xml', 'og.png']) {
    assert.match(provenance.originalFiles.find(file => file.path === name)?.sha || '', /^[a-f0-9]{40}$/);
  }
});

test('Au Sable declared edits each carry a reason and a distinct replacement', () => {
  assert.ok(Array.isArray(declaredEdits) && declaredEdits.length > 0);
  for (const edit of declaredEdits) {
    assert.equal(typeof edit.reason, 'string');
    assert.ok(edit.reason.length > 10);
    assert.equal(typeof edit.original, 'string');
    assert.equal(typeof edit.replacement, 'string');
    assert.notEqual(edit.original, edit.replacement);
  }
});

test('Au Sable shows the existing social picture in the Places pane', () => {
  const image = 'https://ausable.chrisizworski.com/og.png';
  const places = html.slice(html.indexOf('id="pane-idx"'), html.indexOf('id="pane-plan"'));
  assert.ok(places.includes('<img src="' + image + '"'));
  assert.ok(html.includes('property="og:image" content="' + image + '"'));
  assert.ok(html.includes('name="twitter:image" content="' + image + '"'));
  assert.equal(createHash('sha1').update(readFileSync(path.join(root,'og.png'))).digest('hex'),
    provenance.originalFiles.find(file => file.path === 'og.png').sha);
});

test('Au Sable document title names its maker and leaves the social titles as written', () => {
  assert.equal(html.match(/<title>[^<]*<\/title>/g).length, 1);
  assert.ok(html.includes('<title>Au Sable River Canoe &amp; Kayak Map: Access, Float Times | Chris Izworski</title>'));
  assert.ok(html.includes('<meta property="og:title" content="Au Sable River Canoe &amp; Kayak Map: Float Planner">'));
  assert.ok(html.includes('<meta name="twitter:title" content="Au Sable River Canoe &amp; Kayak Map: Float Planner">'));
  assert.ok(html.includes('<link rel="canonical" href="https://ausable.chrisizworski.com/">'));
});
