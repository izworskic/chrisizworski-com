const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const home = read('public/index.html');
const front = require('../public/assets/home-front.js');

test('the first cover has no default bitmap or credit before a story is chosen', () => {
  const feature = home.match(/<a [^>]*class="hf-feature"[^>]*>([\s\S]*?)<\/a>/)[1];
  const fallback = feature.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
  assert.match(fallback, /<img [^>]*duluth-canal-park-discover\.jpg/);
  assert.match(fallback, /USACE archive/);
  assert.doesNotMatch(feature.replace(/<noscript>[\s\S]*?<\/noscript>/g, ''), /<img\b|hf-credit/);
  assert.doesNotMatch(home, /<link [^>]*rel="preload"[^>]*duluth-canal-park-discover/);
  const ship = home.match(/<a [^>]*data-ship-story[^>]*>([\s\S]*?)<\/a>/)[1];
  assert.equal(ship.match(/<img src="([^"]+)"/)[1], fallback.match(/<img src="([^"]+)"/)[1]);
});

const seasonTrack = home.match(/<div class="hf-shelf__track" data-shelf-track data-season-track>([\s\S]*?)<\/div>\s*<details class="winter-path"/)[1];
const seasonCards = [...seasonTrack.matchAll(/<a class="hf-card[^"]*" href="([^"]+)" data-season="([^"]+)"(?: data-season-rule="([^"]+)")?[^>]*>([\s\S]*?)<\/a>/g)]
  .map((m) => ({ href: m[1], window: m[2], rule: m[3] || null, body: m[4] }));

test('in-season shelf has dated and evergreen cards', () => {
  assert.ok(seasonCards.length >= 20, `found ${seasonCards.length} seasonal cards`);
  assert.ok(seasonCards.filter((c) => c.window === 'evergreen').length >= 3);
  for (const c of seasonCards) {
    if (c.window === 'evergreen') continue;
    assert.match(c.window, /^\d\d-\d\d\.\.\d\d-\d\d$/, c.href);
  }
});

test('seasonal copy never carries a current-era year', () => {
  for (const c of seasonCards) {
    const text = c.body.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /\b20\d\d\b/, `${c.href} shows a year that will go stale`);
  }
});

test('every day of a leap year shows at least four in-season cards', () => {
  const ever = seasonCards.filter((c) => c.window === 'evergreen').length;
  const y = 2028;
  for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 864e5) {
    const d = new Date(t);
    const md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    let on = 0;
    for (const c of seasonCards) {
      if (c.window === 'evergreen') continue;
      let w = c.window;
      if (c.rule === 'labor-day') w = `${w.split('..')[0]}..09-${String(front.laborDay(y)).padStart(2, '0')}`;
      if (front.inWindow(w, md)) on++;
    }
    assert.ok(Math.min(8, on) + ever >= 4, `only ${on} cards in season on ${d.toISOString().slice(0, 10)}`);
  }
});

test('rule-derived dates are computed, not typed', () => {
  assert.equal(front.lastSaturdayOfApril(2026), 25);
  assert.equal(front.lastSaturdayOfApril(2027), 24);
  assert.equal(front.laborDay(2026), 7);
  assert.equal(front.laborDay(2027), 6);
  assert.ok(home.includes('data-rule="trout-opener"'));
  assert.ok(home.includes('data-season-rule="labor-day"'));
});

test('seasonal windows agree with the months each /tools/ card lists', () => {
  const tools = read('public/tools/index.html');
  const months = new Map();
  for (const m of tools.matchAll(/data-months="([\d,]+)"/g)) {
    const href = tools.slice(m.index, m.index + 1500).match(/href="([^"]+)"/);
    if (!href) continue;
    const set = months.get(href[1]) || new Set();
    m[1].split(',').forEach((n) => set.add(Number(n)));
    months.set(href[1], set);
  }
  for (const c of seasonCards) {
    if (c.window === 'evergreen' || !months.has(c.href)) continue;
    const [a, b] = c.window.split('..').map((x) => Number(x.slice(0, 2)));
    const span = [];
    for (let m = a; ; m = (m % 12) + 1) { span.push(m); if (m === b) break; }
    for (const m of span) assert.ok(months.get(c.href).has(m), `${c.href} is in season in month ${m} but /tools/ does not list it`);
  }
});

test('every homepage shelf and live link points to a real page', () => {
  const sitemap = read('public/sitemap.xml');
  const hrefs = new Set();
  for (const block of home.matchAll(/<section class="hf-section[\s\S]*?<\/section>/g)) {
    for (const m of block[0].matchAll(/href="([^"]+)"/g)) hrefs.add(m[1]);
  }
  for (const href of hrefs) {
    if (!href.startsWith('/')) continue;
    const clean = href.split('#')[0];
    const file = path.join(root, 'public', clean, 'index.html');
    assert.ok(existsSync(file) || sitemap.includes(`https://chrisizworski.com${clean}</loc>`), `${href} has no page`);
  }
});

test('homepage identity links match the named profiles', () => {
  assert.ok(home.includes('<title>Chris Izworski | Great Lakes Tools &amp; Photography</title>'));
  assert.ok(home.includes('<meta name="description" content="Chris Izworski builds Great Lakes and outdoor tools, publishes Michigan trout and birding reports, and writes about gardening and public safety technology.">'));
  assert.ok(home.includes('<link rel="canonical" href="https://chrisizworski.com/">'));
  const identities = [...home.matchAll(/<link rel="me" href="([^"]+)"/g)].map(m => m[1]);
  assert.match(home, /<h1 class="hm-brand-title" itemprop="name"><a href="\/">Chris Izworski<\/a><\/h1>/);
  const graph = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  const person = graph.find((n) => n['@id'] === 'https://chrisizworski.com/#person');
  assert.equal(person.name, 'Chris Izworski');
  assert.equal(person.sameAs.length, 12);
  assert.deepEqual(identities.slice().sort(), person.sameAs.slice().sort());
  assert.ok(identities.every(url => url === 'https://izworskic.github.io/' || new URL(url).pathname !== '/'));
  assert.ok(graph.some((n) => n['@id'] === 'https://chrisizworski.com/#primaryimage'));
  assert.ok(graph.some((n) => n['@id'] === 'https://chrisizworski.com/#website'));
});

test('identity-page links on the homepage do not fall', () => {
  const count = (home.match(/href="\/chris-izworski[^"]*"/g) || []).length;
  assert.ok(count >= 28, `identity links fell to ${count}`);
  for (const href of ['/ai/', '/press/', '/media/', '/timeline/', '/citations/', '/case-studies/', '/speaking/', '/blog/']) {
    assert.ok(home.includes(`href="${href}"`), `dossier link ${href} missing`);
  }
});

test('live cards hide when their data shows nothing happening', () => {
  const now = Date.parse('2026-12-05T14:00:00Z');
  const recent = '2026-12-05T13:30:00Z';
  const old = '2026-12-04T01:00:00Z';
  const R = front.RULES;
  const region = (level) => ({ label: 'Keweenaw Peninsula', level });

  assert.equal(R.aurora({ fetched_at: recent, ovation: { regions: [region('low'), region('watch')] } }, now), null);
  assert.ok(R.aurora({ fetched_at: recent, ovation: { regions: [region('possible'), region('low')] } }, now));
  assert.equal(R.aurora({ fetched_at: old, ovation: { regions: [region('active')] } }, now), null);

  assert.equal(R.soo({ ok: true, checkedAt: recent, vessels: [{ name: 'A', motion: { state: 'low-reported-speed' } }] }, now), null);
  const fix = { mmsi: '123456789', name: 'A', speedKnots: 5, motion: { state: 'moving' } };
  assert.equal(R.soo({ ok: true, checkedAt: recent, vessels: [fix] }, now), null);
  assert.ok(R.soo({ ok: true, checkedAt: new Date(now).toISOString(), vessels: [{ ...fix, seen: new Date(now - 60000).toISOString() }] }, now));

  assert.equal(R.snow({ ok: true, generatedAt: recent, windows: { '72h': { reportCount: 0, largest: null } } }, now), null);
  assert.ok(R.snow({ ok: true, generatedAt: recent, windows: { '72h': { reportCount: 3, largest: { place: 'Houghton', inches: 6 } } } }, now));

  assert.equal(R.water({ stations: [{ observation_source: 'snapshot', water_t: 20, obs_time: recent, lake: 'Erie' }] }, now), null);
  assert.equal(R.water({ stations: [{ observation_source: 'latest', water_t: 8, obs_time: old, lake: 'Huron' }] }, now), null);
  const water = station => R.water({ stations: [{ observation_source: 'latest', water_t: 8, obs_time: recent, lake: 'Huron', ...station }] }, now);
  assert.equal(water({}).value, '46°F at one station');
  const algonac = water({ id: 'AGCM4', name: '9014070 - Algonac, MI', lake: 'Erie' });
  assert.equal(algonac.value, '46°F at Algonac, MI');
  assert.equal(algonac.detail, 'NOAA station AGCM4');
  assert.equal(water({ name: 'Holland Buoy, MI' }).value, '46°F at Holland Buoy, MI');
  for (const station of require('../data/buoy-stations.json')) {
    const report = water(station);
    assert.ok(report.station && report.value.endsWith(' at ' + report.station), station.id);
  }
  // A missing reading must not become 32°F: isFinite(null) is true in JavaScript.
  assert.equal(R.water({ stations: [{ observation_source: 'latest', water_t: null, obs_time: recent, lake: 'Huron' }] }, now), null);
  assert.equal(R.mackinac({ official: { available: false }, current_wind: { stale: false, wind_mph: null, observed_at: recent } }, now), null);

  assert.equal(R.mackinac({ official: { available: false }, current_wind: { stale: true, wind_mph: 10 } }, now), null);
  // Nearby wind is not the bridge status: with no verified Authority check the card is left out.
  assert.equal(R.mackinac({ official: { available: false }, current_wind: { stale: false, wind_mph: 12, gust_mph: 15, station_name: 'Mackinaw City', observed_at: recent }, thresholds: [{ min_mph: 0, max_mph: 20, level: 'normal', label: 'No wind restriction' }] }, now), null);
  const nowMs = typeof now === 'number' ? now : Date.parse(now);
  const verified = (level, title, checkedAgoMs, extra) => ({ official: { available: true, level, title, updated_text: 't',
    verification: { state: 'verified', checked_at: new Date(nowMs - checkedAgoMs).toISOString(), fresh_until: new Date(nowMs - checkedAgoMs + 360000).toISOString() }, ...extra } });
  const clear = R.mackinac(verified('open', 'All Clear', 60000), nowMs);
  assert.equal(clear.value, 'All Clear');
  assert.equal(clear.tone, 'good', 'an open bridge is calm (the old check looked for a level that never exists)');
  assert.equal(clear.at, new Date(nowMs - 60000).toISOString(), 'the card is dated by the Authority check, not the response');
  assert.equal(R.mackinac(verified('escort', 'Wind Escort', 60000), nowMs).tone, 'alert');
  assert.equal(R.mackinac(verified('open', 'All Clear', 361000), nowMs), null, 'a check past its 6-minute window is not shown');
  // A dated reference report from an unconfirmed answer is never shown as the current status.
  assert.equal(R.mackinac({ official: { available: true, level: 'open', title: 'All Clear', updated_text: 't', retrieval: 'authority-last-good',
    read_at: new Date(nowMs - 120000).toISOString(), verification: { state: 'unconfirmed', reason: 'latest-check-failed' } } }, nowMs), null);
  assert.equal(R.mackinac({ official: { available: true, level: 'open', title: 'All Clear', updated_text: 't' } }, nowMs), null, 'no verification block, no card');
  assert.equal(R.snow(null, now), null);
});

test('every live strip endpoint is cached at the edge', () => {
  for (const feed of front.FEEDS) {
    const src = read(`api${feed.url.replace('/api', '')}.js`);
    assert.match(src, /s-maxage=\d+/, `${feed.url} has no edge cache`);
  }
  assert.ok(!front.FEEDS.some((f) => f.url === '/api/ice-now'), 'ice-now is not edge cached; keep it off the strip until it is');
});

test('the Living Atlas has its own page and the homepage links to it', () => {
  const atlas = read('public/michigan-atlas/index.html');
  assert.ok(home.includes('href="/michigan-atlas/"'));
  assert.ok(atlas.includes('id="living-atlas-map"'));
  assert.ok(atlas.includes('"@id": "https://chrisizworski.com/#person"'));
  assert.ok(atlas.includes('<link rel="canonical" href="https://chrisizworski.com/michigan-atlas/">'));
  assert.ok(!home.includes('leaflet-1.9.4.js'), 'homepage should no longer load Leaflet');
});

test('the homepage masthead scrolls away instead of staying pinned', () => {
  const css = read('public/assets/home-front.css');
  const rule = css.match(/\.hm-page \.hm-masthead\s*\{([^}]*)\}/);
  assert.ok(rule, 'home-front.css overrides the masthead position');
  assert.match(rule[1], /position:\s*relative/);
  assert.doesNotMatch(css, /position:\s*(sticky|fixed)/, 'nothing in home-front.css pins to the viewport');
  assert.match(home, /href="\/assets\/home-front\.css[^"]*"/, 'the homepage loads home-front.css');
  const almanac = home.indexOf('/assets/home-almanac.css');
  const frontCss = home.indexOf('/assets/home-front.css');
  assert.ok(almanac > -1 && frontCss > almanac, 'home-front.css loads after home-almanac.css so the override wins');
});

test('calendar uses Michigan days across midnight, daylight saving and New Year', () => {
  const day = (iso, n) => front.planningDate(new Date(iso), n).toISOString().slice(0, 10);
  assert.equal(day('2026-12-16T04:59:00Z', 0), '2026-12-15');
  assert.equal(day('2026-12-16T05:00:00Z', 0), '2026-12-16');
  assert.equal(day('2026-12-16T04:59:00Z', 30), '2027-01-14');
  assert.equal(day('2026-12-16T04:59:00Z', 90), '2027-03-15');
  assert.equal(day('2027-03-14T04:30:00Z', 1), '2027-03-14');
  assert.equal(day('2027-11-07T04:30:00Z', 1), '2027-11-08');
});

test('each calendar day has three illustrated decisions plus distinct seasonal links', () => {
  const picks = [...home.matchAll(/class="hf-story" href="([^"]+)" data-window="([^"]+)"[^>]*data-track-tool="[^"]+"[^>]*>\s*<span class="hf-photo"><img src="([^"]+)"/g)];
  assert.ok(picks.length > 3);
  for (const [, href, , img] of picks) {
    assert.ok(existsSync(path.join(root, 'public', href, 'index.html')), href);
    assert.ok(existsSync(path.join(root, 'public', img)), img);
  }
  const cards = seasonCards.map(c => ({
    getAttribute: () => c.href,
    dataset: { season: c.window, seasonRule: c.rule, priority: 1 }
  }));
  for (let tick = Date.UTC(2026, 0, 1); tick < Date.UTC(2029, 0, 1); tick += 86400000) {
    const date = new Date(tick);
    const md = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
    const active = picks.filter(([, , w]) => front.inWindow(w, md));
    assert.equal(active.length, 3, date.toISOString());
    assert.equal(new Set(active.map(p => p[3])).size, 3, date.toISOString());
    const lead = new Set(active.map(p => p[1]));
    const rest = front.seasonChoices(cards, date, lead);
    assert.ok(rest.length >= 4 && rest.length <= 8, date.toISOString());
    assert.equal(new Set([...lead, ...rest.map(c => c.getAttribute('href'))]).size, 3 + rest.length, date.toISOString());
    const walk = rest.some(c => c.dataset.seasonRule === 'labor-day');
    assert.equal(walk, md >= 815 && md <= 900 + front.laborDay(date.getUTCFullYear()));
  }
});

test('fresh requests cannot promote old observations, future timestamps or missing values', () => {
  const now = Date.parse('2026-12-15T18:30:00Z');
  const fresh = new Date(now).toISOString();
  const old = new Date(now - 4 * 3600000).toISOString();
  const future = new Date(now + 120000).toISOString();
  const R = front.RULES;
  const aurora = { fetched_at: fresh, ovation: { observation_time: old, regions: [{ level: 'active' }] } };
  assert.equal(R.aurora(aurora, now), null);
  aurora.ovation.observation_time = fresh;
  aurora.source_freshness = { ovation_fresh: false };
  assert.equal(R.aurora(aurora, now), null);
  const vessel = { name: 'Test', mmsi: '123456789', speedKnots: 7, seen: old, motion: { state: 'moving', asOf: old } };
  const soo = { checkedAt: fresh, ok: true, vessels: [vessel] };
  assert.equal(R.soo(soo, now), null);
  vessel.seen = vessel.motion.asOf = new Date(now - 29 * 60000).toISOString();
  assert.equal(R.soo(soo, now), null);
  vessel.seen = vessel.motion.asOf = new Date(now - 14 * 60000).toISOString();
  assert.equal(R.soo(soo, now).until, now + 60000);
  assert.equal(R.water({ stations: [{ observation_source: 'latest', water_t: 12, obs_time: future, lake: 'Huron' }] }, now), null);
  const largest = { place: 'Test', inches: 8, reportedAt: new Date(now - 73 * 3600000).toISOString() };
  const d = { ok: true, generatedAt: fresh, windows: { '72h': { reportCount: 1, largest } } };
  assert.equal(R.snow(d, now), null);
  largest.reportedAt = fresh;
  largest.inches = null;
  assert.equal(R.snow(d, now), null);
});

test('homepage links the Saginaw Bay notebook and keeps the career and sources available', () => {
  const byline = home.match(/<div class="hm-shell hf-byline">([\s\S]*?)<\/div>/)[1];
  assert.ok(byline.includes('href="https://izworskic.github.io/saginaw-bay/notebook/"'));
  assert.ok(byline.indexOf('href="/chris-izworski-photos/"') < byline.indexOf('href="/timeline/"'));
  for (const link of ['/timeline/', '/citations/', '/chris-izworski/', '/chris-izworski-photos/']) {
    assert.ok(byline.includes('href="' + link + '"'));
  }
  const bio = read('public/chris-izworski/index.html');
  const lead = bio.slice(bio.indexOf('<h1 '), bio.indexOf('id="michigan-tools"'));
  for (const domain of ['michigantroutreport.com', 'michiganbirdingreport.com', 'freighterviewfarms.com']) {
    assert.ok(lead.includes('https://' + domain + '/'));
  }
  assert.ok(bio.includes('href="/chris-izworski-911/"'));
  assert.ok(bio.includes('href="/chris-izworski-prepared/"'));
});
