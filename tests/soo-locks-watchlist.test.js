'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const wl = require(path.join(root, 'lib/soo-watchlist.cjs'));
const CizMemory = require(path.join(root, 'public/assets/ciz-memory.js'));
const html = fs.readFileSync(path.join(root, 'public/soo-locks/index.html'), 'utf8');

test('Soo watchlist normalizes vessel names and enforces 8-ship device limit', () => {
  const mem = CizMemory.createSavedList({
    key: 'ciz:soo-locks:ships:v1',
    maxItems: 8,
    normalizeId: wl.normalizeShipName,
    storage: null,
  });
  for (let i = 1; i <= 10; i++) {
    mem.save(`  Freighter ${i}  `, '2026-12-10T12:00:00Z');
  }
  const saved = mem.read();
  assert.equal(saved.length, 8);
  assert.equal(saved[0].id, 'FREIGHTER 10');
  mem.forget('freighter 10');
  assert.equal(mem.read().length, 7);
  mem.clear();
  assert.equal(mem.read().length, 0);
});

test('Soo watchlist matches watched vessels case-insensitively against AIS list rows', () => {
  const matches = wl.matchWatchedShips(
    ['Paul R. Tregurtha', 'Burns Harbor'],
    ['PAUL R. TREGURTHA · 1,013 ft · downbound 12.1 mph', 'ALABAMA · tug']
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].ship, 'PAUL R. TREGURTHA');
});

test('Soo Locks HTML preserves protected title, H1, canonical, and Person JSON-LD', () => {
  assert.match(html, /<title>Soo Locks Schedule Today: Ships &amp; Map \| Chris Izworski<\/title>/);
  assert.match(html, /<h1 class="page-title">Soo Locks Schedule Today<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski\.com\/soo-locks\/">/);
  assert.match(html, /id="soo-watchlist"/);
  assert.match(html, /soo-watchlist\.js/);
});

test('Welland Canal and Freighter Tracking wire shared G-018 ship watchlist without altering SEO identity', () => {
  const welland = fs.readFileSync(path.join(root, 'public/welland-canal/index.html'), 'utf8');
  const tracker = fs.readFileSync(path.join(root, 'public/great-lakes-freighter-tracking/index.html'), 'utf8');
  assert.match(welland, /<title>Welland Canal Ship Tracker &amp; Schedule \| Chris Izworski<\/title>/);
  assert.match(welland, /id="my-ships"/);
  assert.match(welland, /id="watch-selected"/);
  assert.match(welland, /freighter-watch\.js/);
  assert.match(fs.readFileSync(path.join(root, 'public/assets/welland-canal.js'), 'utf8'), /FreighterWatch\?\.mount/);
  assert.match(tracker, /<title>Great Lakes Ship Tracker Live Now \| Chris Izworski<\/title>/);
  assert.match(tracker, /id="my-ships"/);
  assert.match(tracker, /freighter-watch\.js/);
});

const trackerWatch = require('../public/assets/freighter-watch.js');
test('tracker requires a whole name and preserves ambiguous vessel matches', () => {
  const rows = [
    {name:'EDGAR B SPEER',mmsi:'123456789'},
    {name:'Edgar B. Speer',mmsi:'234567890'},
    {name:'EDGAR B SPEER II',mmsi:'345678901'},
    {destination:'EDGAR B SPEER'}
  ];
  assert.deepEqual(trackerWatch.matches('Edgar B. Speer',rows), rows.slice(0,2));
  assert.deepEqual(trackerWatch.matches('SPEER', rows), []);
  assert.deepEqual(trackerWatch.matches('', rows), []);
});

test('the tracker keeps the shared device list and matches fresh lake-wide reports', () => {
  const asset = name => fs.readFileSync(path.join(root,'public/assets',name+'.js'),'utf8');
  for (const name of ['freighter-watch','ship-watchlist-widget']) {
    assert.match(asset(name), /ciz:soo-locks:ships:v1/);
  }
  assert.match(asset('soo-watchlist'), /FreighterWatch\.mount/);
  assert.match(asset('freighter-tracker'), /reports\.vessels\.filter\(function \(v\) \{ return recent\(v, Date\.now\(\)\); \}\)/);
  assert.doesNotMatch(asset('freighter-watch'), /fetch\(|innerHTML|\.gtag\(|\.va\(/);
});

test('Soo watch reads structured observations, rejects expired and unavailable data', () => {
  const vm = require('node:vm');
  let feed;
  const now = Date.parse('2026-12-13T14:00:00Z');
  const vessel = {name:'Test Ship',mmsi:'123456789',lat:46.5,lon:-84.3};
  const rows = [0, 1800000, 1800001, -1].map(age => ({
    ...vessel, seen:new Date(now-age).toISOString()
  }));
  rows.push({...rows[0], mmsi:''}, {...rows[0], lat:91}, {...rows[0], seen:'invalid'});
  const window = { SooWatchlist:{}, SooAis:{last:null}, FreighterWatch:{mount(config){feed=config;}} };
  vm.runInNewContext(fs.readFileSync(path.join(root,'public/assets/soo-watchlist.js'),'utf8'), {
    window, document:{getElementById:()=>({})}, Date: {now:()=>now,parse:Date.parse}
  });
  assert.equal(feed.fresh(),null);
  window.SooAis.last={failed:false,data:{vessels:rows}};
  assert.deepEqual(feed.fresh(),rows.slice(0,2));
  window.SooAis.last.failed=true;
  assert.equal(feed.fresh(),null);
  window.SooAis.last={failed:false,data:{vessels:[]}};
  assert.deepEqual(feed.fresh(),[]);
});
