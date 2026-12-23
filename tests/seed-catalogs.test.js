import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { renderPage, filterTags, ROSTER_PATH, PAGE_PATH } from '../scripts/seed-catalogs/render-page.mjs';
import { classify, seasonYear, checkAll } from '../scripts/seed-catalogs/check-catalogs.mjs';

const root = path.resolve(import.meta.dirname, '..');
const roster = JSON.parse(fs.readFileSync(ROSTER_PATH, 'utf8'));
const page = fs.readFileSync(PAGE_PATH, 'utf8');
const PRINT = new Set(['free', 'paid', 'limited', 'request', 'unconfirmed']);

test('roster entries are complete, unique and https', () => {
  const ids = new Set();
  for (const c of roster.companies) {
    assert.match(c.id, /^[a-z0-9-]+$/, c.id);
    assert.ok(!ids.has(c.id), `duplicate id ${c.id}`);
    ids.add(c.id);
    for (const key of ['site', 'requestUrl']) assert.match(c[key], /^https:\/\//, `${c.id} ${key}`);
    if (c.digitalUrl) assert.match(c.digitalUrl, /^https:\/\//, `${c.id} digitalUrl`);
    assert.ok(PRINT.has(c.print), `${c.id} print ${c.print}`);
    assert.match(c.state, /^[A-Z]{2}$/, `${c.id} state`);
    assert.ok(c.printNote.length > 20 && c.printNote.length < 260, `${c.id} printNote length`);
    assert.ok(Array.isArray(c.focus) && c.focus.length > 0, `${c.id} focus`);
    assert.ok(['vegetables', 'flowers-herbs-natives'].includes(c.group), `${c.id} group`);
  }
  assert.match(roster.reviewedOn, /^\d{4}-\d{2}-\d{2}$/);
});

test('roster and page copy carry no en or em dashes', () => {
  assert.doesNotMatch(JSON.stringify(roster), /[–—]/);
  assert.doesNotMatch(page, /[–—]/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'public/assets/seed-catalogs.js'), 'utf8'), /[–—]/);
});

test('the committed page is rendered from the current roster', () => {
  assert.equal(renderPage(page, roster), page, 'Run: node scripts/seed-catalogs/render-page.mjs');
  for (const c of roster.companies) assert.ok(page.includes(`data-id="${c.id}"`), c.id);
});

test('page keeps title, description, canonical and Person identity', () => {
  const title = page.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(title.length <= 60, `title ${title.length}`);
  assert.match(title, /Chris Izworski/);
  const desc = page.match(/<meta name="description" content="([^"]+)"/)[1].replace(/&#x27;|&apos;/g, "'");
  assert.ok(desc.length <= 158, `description ${desc.length}`);
  assert.match(page, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/seed-catalogs\/">/);
  const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const person = ld['@graph'].find((n) => n['@type'] === 'Person');
  assert.equal(person['@id'], 'https://chrisizworski.com/#person');
  const list = ld['@graph'].find((n) => n['@type'] === 'ItemList');
  assert.equal(list.itemListElement.length, roster.companies.length);
});

test('filter tags follow the roster facts', () => {
  const free = roster.companies.find((c) => c.print === 'free');
  assert.ok(filterTags(free).includes('free'));
  const unconfirmed = roster.companies.find((c) => c.print === 'unconfirmed');
  assert.ok(!filterTags(unconfirmed).includes('free'));
  for (const chip of page.matchAll(/data-filter="([a-z]+)"/g)) {
    if (chip[1] === 'all') continue;
    assert.ok(roster.companies.some((c) => filterTags(c).includes(chip[1])), `chip ${chip[1]} matches nothing`);
  }
});

test('season year rolls to next year from July', () => {
  assert.equal(seasonYear(new Date('2026-12-01T12:00:00Z')), 2027);
  assert.equal(seasonYear(new Date('2027-02-10T12:00:00Z')), 2027);
  assert.equal(seasonYear(new Date('2027-06-30T12:00:00Z')), 2027);
  assert.equal(seasonYear(new Date('2027-07-01T12:00:00Z')), 2028);
});

test('classify reports only what the page shows', () => {
  assert.equal(classify({ status: 200, text: '<p>Request the 2027 catalog</p>' }, 2027).state, 'season');
  assert.equal(classify({ status: 200, text: '<p>Request our catalog</p>' }, 2027).state, 'reachable');
  // A year that only appears inside a script or as part of a longer number does not count.
  assert.equal(classify({ status: 200, text: '<script>var y=2027</script><p>sku 120270</p>' }, 2027).state, 'reachable');
  assert.equal(classify({ status: 200, text: '<img alt="2027 Free Seed Catalog cover" src="c.jpg">' }, 2027).state, 'season');
  assert.equal(classify({ status: 403, text: '' }, 2027).state, 'blocked');
  assert.equal(classify({ status: 429, text: '' }, 2027).state, 'blocked');
  assert.equal(classify({ status: 404, text: '' }, 2027).state, 'error');
  assert.equal(classify({ error: 'timeout' }, 2027).state, 'error');
});

test('checkAll builds one result per company without the network', async () => {
  const fetcher = async (url) => (url.includes('rareseeds') ? { status: 200, text: 'The 2027 Free Seed Catalog' } : { status: 403, text: '' });
  const report = await checkAll(roster, { now: new Date('2026-12-07T11:23:00Z'), fetcher });
  assert.equal(report.seasonYear, 2027);
  assert.equal(Object.keys(report.results).length, roster.companies.length);
  assert.equal(report.results['baker-creek'].state, 'season');
  assert.equal(report.counts.season, 1);
});

test('the weekly check writes to the isolated data branch, never main', () => {
  const wf = fs.readFileSync(path.join(root, '.github/workflows/seed-catalog-check.yml'), 'utf8');
  assert.match(wf, /branch = 'seed-catalogs-data'/);
  assert.doesNotMatch(wf, /git push/);
  const js = fs.readFileSync(path.join(root, 'public/assets/seed-catalogs.js'), 'utf8');
  assert.match(js, /\/seed-catalogs-data\/seed-catalogs\/status\.json/);
});

test('review guards (#2091): blocked pages stay unverified, and only main publishes', () => {
  const js = fs.readFileSync(path.join(root, 'public/assets/seed-catalogs.js'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'public/seed-catalogs/index.html'), 'utf8');
  // A 401, 403 or 429 proves nothing about whether the link works for a person.
  assert.doesNotMatch(js + page, /works in a browser|still works for a person/i);
  assert.match(js, /could not be verified/);
  const wf = fs.readFileSync(path.join(root, '.github/workflows/seed-catalog-check.yml'), 'utf8');
  assert.match(wf, /push:\n(?:\s*#.*\n)*\s*branches: \[main\]/, 'branch pushes do not run the publishing check');
  assert.match(wf, /if: github\.ref == 'refs\/heads\/main'\n\s*uses: actions\/github-script/, 'manual runs on other refs validate only');
});

test('the catalog note follows the listings and keeps the same source when regenerated', () => {
  const note = page.match(/<section id="field-note"[\s\S]*?<\/section>/)?.[0];
  assert.ok(note && page.indexOf(note) > page.indexOf('<!-- seed-catalogs:rows:end -->'));
  const source = 'https://freighterviewfarms.com/2024/11/06/first-seed-catalog-arrives/';
  assert.ok(note.includes('href="' + source + '"'));
  assert.ok(page.includes('"isBasedOn": "' + source + '"'));
  assert.ok(renderPage(page, roster).includes(note));
});
