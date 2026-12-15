const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const directoryFile = path.join(__dirname, '..', 'public', 'synced-national-tools', 'index.html');

function hawaii(html) {
  return html.match(/<section class="catalog-group region-cluster"[^>]*id="region-hawaii"[\s\S]*?<\/section>/)?.[0] || '';
}

function toolList(html) {
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  return schema['@graph'].find((x) => x['@id'] === 'https://chrisizworski.com/national-tools/#toollist');
}

test('every hub Big Island tool is listed once, ahead of Haleakala, in the national Hawaii collection', async () => {
  const { HAWAII_CARDS } = await import('../scripts/add-big-island-snorkel-discovery.mjs');
  const html = fs.readFileSync(directoryFile, 'utf8');
  const region = hawaii(html);
  const ids = [...region.matchAll(/data-tool-id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, [...HAWAII_CARDS.map((c) => c.id), 'haleakala-sunrise', 'kilauea-live']);
  for (const c of HAWAII_CARDS) {
    assert.equal((html.match(new RegExp(`data-tool-id="${c.id}"`, 'g')) || []).length, 1, c.id);
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', c.href.startsWith('/national-tools/') ? c.href.replace('/national-tools/', 'synced-national-tools/') : c.href.slice(1), 'index.html')), `${c.href} page exists`);
  }
});

test('Snorkel Today is listed once in the national Hawaii collection', () => {
  const html = fs.readFileSync(directoryFile, 'utf8');
  assert.equal((html.match(/data-tool-id="big-island-snorkel"/g) || []).length, 1);
  const region = hawaii(html);
  assert.match(region, /data-tool-id="big-island-snorkel"[\s\S]*href="\/big-island-snorkel\/"/);
  assert.ok(region.indexOf('big-island-snorkel') < region.indexOf('data-tool-id="haleakala-sunrise"'), 'Snorkel opens the Hawaii grid');
  const list = toolList(html);
  const cards = (html.match(/data-search-card/g) || []).length;
  assert.equal(list.numberOfItems, cards);
  assert.equal(list.itemListElement.filter((x) => x.url === 'https://chrisizworski.com/big-island-snorkel/').length, 1);
  assert.match(html, new RegExp(`>${cards} tools shown<`));
});

test('the discovery script is idempotent and leaves the Kilauea guard nothing to change', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'snorkel-discovery-'));
  fs.mkdirSync(path.join(root, 'public', 'synced-national-tools'), { recursive: true });
  const target = path.join(root, 'public', 'synced-national-tools', 'index.html');
  const original = fs.readFileSync(directoryFile, 'utf8');
  fs.writeFileSync(target, original);
  const { addBigIslandSnorkelDiscovery } = await import('../scripts/add-big-island-snorkel-discovery.mjs');
  const { ensureKilaueaDirectory } = await import('../scripts/ensure-kilauea-discovery.mjs');
  addBigIslandSnorkelDiscovery(root);
  assert.equal(fs.readFileSync(target, 'utf8'), original);
  ensureKilaueaDirectory(root);
  assert.equal(fs.readFileSync(target, 'utf8'), original);
});
