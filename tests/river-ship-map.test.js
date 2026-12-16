'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('public/st-clair-river-ships/index.html', 'utf8');
const cams = JSON.parse(fs.readFileSync('data/river-cameras.json', 'utf8'));
const mapJs = fs.readFileSync('public/assets/river-ship-map.js', 'utf8');
const camJs = fs.readFileSync('public/assets/river-cams.js', 'utf8');
const watchJs = fs.readFileSync('public/assets/river-ship-watch.js', 'utf8');

test('St. Clair page has the map after the board and before the viewing spots', () => {
  const board = html.indexOf('id="rswBoard"'), map = html.indexOf('data-rsw-map '), camsAt = html.indexOf('id="rswCamsTitle"'), where = html.indexOf('id="rswWhere"');
  assert.ok(board > 0 && board < map && map < camsAt && camsAt < where);
  assert.match(html, /data-rsw-map-summary role="status"/);
  assert.match(html, /river-ship-map\.js\?v=/);
});

test('map draws from the board data: no second ship request, Leaflet self-hosted and lazy', () => {
  assert.doesNotMatch(mapJs, /fetch\(/);
  assert.match(mapJs, /\/assets\/leaflet-1\.9\.4\.js/);
  assert.match(mapJs, /IntersectionObserver/);
  assert.match(mapJs, /rsw:data/);
  assert.match(watchJs, /emit\('rsw:data'/);
  assert.doesNotMatch(html, /<script[^>]*leaflet-1\.9\.4\.js/, 'Leaflet must not load with the page');
});

test('cameras: every configured camera is on the page, click-to-play, nothing from YouTube until then', () => {
  const list = cams.pages['st-clair-river-ships'];
  assert.ok(list.length >= 1);
  for (const c of list) {
    assert.match(c.youtube, /^[A-Za-z0-9_-]{11}$/);
    assert.ok(html.includes(`id="cam-${c.id}" data-river-cam data-yt="${c.youtube}"`), c.id);
    assert.ok(html.includes('https://www.youtube.com/watch?v=' + c.youtube), 'no-JS fallback link for ' + c.id);
  }
  assert.doesNotMatch(html, /<iframe/);
  assert.match(camJs, /youtube-nocookie\.com\/embed\//);
  assert.match(camJs, /\^\[A-Za-z0-9_-\]\{11\}\$/);
  const inline = JSON.parse(html.match(/<script type="application\/json" id="rswCams">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(inline.map(c => c.id), list.filter(c => c.placement !== 'board').map(c => c.id));
});

test('the dead Blue Water Area CVB link is gone', () => {
  assert.doesNotMatch(html, /bluewater\.org/);
  assert.doesNotMatch(fs.readFileSync('data/st-clair-river-ships/page.json', 'utf8'), /bluewater\.org/);
});

test('camera checker reads live, ended and throttled pages correctly', async () => {
  const { liveState } = await import('../scripts/check-river-cams.mjs');
  assert.equal(liveState('..."isLiveNow":true...'), 'live');
  assert.equal(liveState('..."isLive":true,"x":1'), 'live');
  assert.equal(liveState('..."isLiveNow":false,"endTimestamp":"2026-08-28T11:55:33+00:00"'), 'not-live');
  assert.equal(liveState('<html>302 Moved</html>'), 'unknown');
  assert.equal(liveState('{"playabilityStatus":{"status":"LOGIN_REQUIRED"}}'), 'unknown');
  assert.equal(liveState('{"playabilityStatus":{"status":"ERROR","reason":"This live stream recording is not available."}}'), 'not-live');
  assert.equal(liveState(null), 'unknown');
});

test('ship markers use the Welland Canal freighter silhouette, mirrored for westward ships', () => {
  const welland = fs.readFileSync('public/assets/welland-canal.js', 'utf8');
  const hull = 'M3 19 L8 19 L11 24 L58 24 L67 18 L70 14 L62 14 L55 18 Z';
  assert.ok(welland.includes(hull), 'reference silhouette still on the Welland page');
  assert.ok(mapJs.includes(hull));
  assert.match(mapJs, /is-westward/);
  const css = fs.readFileSync('public/assets/river-ship-watch.css', 'utf8');
  assert.match(css, /\.rsw-ship-marker\.is-westward svg\{transform:scaleX\(-1\)\}/);
  assert.match(css, /\.rsw-ship-marker\.is-stopped \.ship-hull[^{]*\{fill:#8a6a42\}/);
  assert.match(mapJs, /soonest/, 'auto-framing follows only the next forecast ship');
});

test('the five towns keep their own riverbank and camera choices, including an explicit fallback', () => {
  const stops = [...html.matchAll(/data-rsw-stop="([^"]+)" hidden>([\s\S]*?)\n    <\/div>/g)];
  const streamUrl = id => 'https://www.youtube.com/watch?v=' + cams.pages['st-clair-river-ships'].find(c => c.id === id).youtube;
  const expected = {
    'port-huron': '#cam-port-huron',
    marysville: '#rswCamsTitle',
    'st-clair': '#cam-st-clair',
    'marine-city': streamUrl('marine-city'),
    algonac: streamUrl('algonac')
  };
  assert.deepEqual(stops.map(m => m[1]), Object.keys(expected));
  for (const [, id, body] of stops) {
    const hrefs = [...body.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    const player = cams.pages['st-clair-river-ships'].find(c => c.id === id && c.placement === 'board');
    if (player) {
      assert.ok(body.includes('data-open-camera="' + id + '"'));
      assert.ok(body.includes('id="cam-' + id + '" data-river-cam data-yt="' + player.youtube + '"'));
      assert.match(body, /data-town-player hidden/);
      assert.match(body, /data-retry-camera/);
      assert.match(body, /data-close-camera/);
      assert.equal(hrefs.splice(1, 1)[0], 'https://www.youtube.com/@StreamTimeLive/streams');
    }
    assert.equal(hrefs.length, 2);
    assert.equal(hrefs[0], expected[id]);
    assert.match(hrefs[1], /^https:\/\/www\.google\.com\/maps\/search\//);
    assert.ok(html.includes('href="' + hrefs[1] + '" target="_blank" rel="noopener noreferrer" data-spot-google="' + id + '"'));
    if (id === 'marysville') assert.match(body, /Cams in other towns/);
  }
});

test('both downstream towns offer the same river broadcast from the board and the no-JS camera list', () => {
  const section = html.split('id="rswCamsTitle"')[1].split('</section>')[0];
  const players = cams.pages['st-clair-river-ships'].filter(c => c.placement === 'board');
  assert.deepEqual(players.map(c => c.id), ['marine-city', 'algonac']);
  assert.equal(new Set(players.map(c => c.youtube)).size, 2);
  for (const { id, youtube } of players) {
    assert.ok(section.includes(`href="https://www.youtube.com/watch?v=${youtube}" target="_blank" rel="noopener noreferrer" data-open-camera="${id}"`));
    assert.ok(section.includes('data-track-tool="rsw-cam-' + id + '"'));
  }
  // Never republish the retired broadcast, downtown cameras or the broken outbound pages.
  assert.doesNotMatch(html, /F_bENs4GV24|GFzyA9BkHW4|QHclJVKPLqM|streamtimelive\.com|<iframe/i);
  const mapped = JSON.parse(html.match(/id="rswCams">(.+?)<\/script>/)[1]);
  assert.deepEqual(mapped.map(cam => cam.id), ['port-huron', 'st-clair']);
});
