import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const read = relative => readFile(new URL('../' + relative, import.meta.url), 'utf8');
const [html, css, js, tools, home, sitemap, registryText, leafletCss] = await Promise.all([
  read('public/michigan-destinations/index.html'),
  read('public/assets/michigan-destinations.css'),
  read('public/assets/michigan-destinations.js'),
  read('public/tools/index.html'),
  read('public/index.html'),
  read('public/sitemap.xml'),
  read('benchmarks/tool-network-registry.json'),
  read('public/assets/vendor/leaflet-1.9.4.css')
]);
const registry = JSON.parse(registryText);

test('20 unique Michigan destinations have complete crawlable summaries and coordinates', () => {
  const cards = [...html.matchAll(/<article class="destination" id="([^"]+)" data-name="([^"]+)" data-region="([^"]+)" data-tags="([^"]+)" data-months="([^"]+)" data-lat="([^"]+)" data-lng="([^"]+)">([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, 20, 'all destination cards must appear in HTML, independent of JavaScript');
  assert.equal(new Set(cards.map(card => card[1])).size, 20);
  for (const [, id, name, region, tags, months, lat, lng, body] of cards) {
    assert.ok(name.length > 5, id);
    assert.ok(region.length > 3, id);
    assert.ok(tags.split(',').length >= 3, id);
    assert.ok(months.split(',').map(Number).every(m => m >= 1 && m <= 12), id);
    assert.ok(Number(lat) > 41 && Number(lat) < 49, id);
    assert.ok(Number(lng) < -82 && Number(lng) > -91, id);
    assert.match(body, /class="trip-note"/, id);
    assert.match(body, /class="primary-link"/, id);
    assert.match(body, /Official visitor info/, id);
    const mapped = body.match(/<a data-map-google-location href="([^"]+)" target="_blank" rel="noopener noreferrer">View destination area in Google Maps<\/a>/);
    assert.ok(mapped, id + ' needs a no-JS Google Maps location link');
    const url = new URL(mapped[1].replaceAll('&amp;', '&'));
    assert.equal(url.origin, 'https://www.google.com', id);
    assert.equal(url.pathname, '/maps/search/', id);
    assert.equal(url.searchParams.get('api'), '1', id);
    assert.equal(url.searchParams.get('query'), Number(lat) + ',' + Number(lng), id);
    assert.ok(!url.href.includes('/maps/dir/'), 'a destination center is not a drive route ' + id);
  }
});

test('cards lead straight into the park planner, local route or selected trip', () => {
  const expected = {
    porcupines: '/porcupine-mountains/',
    tahquamenon: '/tahquamenon-falls/',
    'torch-lake': '/michigan-boat-launches/?q=Torch%20Lake',
    'traverse-city': 'https://tcwine.chrisizworski.com/old-mission-peninsula-wineries',
    'au-sable': 'https://ausable.chrisizworski.com/trip?b=main&amp;from=grayling-public-access&amp;to=stephan-bridge',
    'tunnel-of-trees': '/michigan-coastal-drives-field-guide/#stop-m119-tunnel-of-trees'
  };
  const cards = [...html.matchAll(/<article class="destination" id="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)];
  const primaryLinks = new Map(cards.map(([, id, body]) => [id, body.match(/class="primary-link" href="([^"]+)"/)?.[1]]));
  for (const [id, href] of Object.entries(expected)) assert.equal(primaryLinks.get(id), href, id);
});

test('indexing, creator identity, navigation, and search intent are protected', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/chrisizworski.com\/michigan-destinations\/"/);
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert.ok(title && title.length <= 60);
  assert.ok(description && description.length <= 158);
  const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  const schema = JSON.parse(json);
  const nodes = schema['@graph'];
  assert.equal(nodes.find(x => x['@type'] === 'Person')?.['@id'], 'https://chrisizworski.com/#person');
  assert.equal(nodes.find(x => x['@type'] === 'CollectionPage')?.author?.['@id'], 'https://chrisizworski.com/#person');
  assert.equal(nodes.find(x => x['@type'] === 'ItemList')?.numberOfItems, 20);
  const modified = nodes.find(x => x['@type'] === 'CollectionPage').dateModified;
  assert.match(modified, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(modified >= '2026-12-29' && modified <= new Date().toISOString().slice(0,10));
  assert.equal(sitemap.match(/<loc>https:\/\/chrisizworski\.com\/michigan-destinations\/<\/loc>\s*<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/)?.[1], modified);
  assert.match(tools, /href="\/michigan-destinations\/"/);
  const node = registry.tools.find(x => x.id === 'michigan-adventure-finder');
  assert.equal(node.canonical, 'https://chrisizworski.com/michigan-destinations/');
  assert.ok(registry.relationships.filter(x => x.from === node.id).length >= 3);
});

test('filters, CARTO map and graceful accessibility fallbacks are present', () => {
  assert.doesNotThrow(() => new vm.Script(js));
  assert.ok(css.length > 5000);
  for (const id of ['when', 'activity', 'region', 'finder-form', 'destination-map', 'reset', 'clear-empty', 'result-context']) {
    assert.match(html, new RegExp('id="' + id + '"'), id);
  }
  assert.match(html, /<noscript>/);
  assert.match(html, /aria-live="polite"/);
  assert.match(js, /basemaps\.cartocdn\.com\/rastertiles\/voyager/);
  assert.match(js, /\/api\/carto-basemap-config/);
  assert.match(js, /DOMContentLoaded/);
  assert.doesNotMatch(js, /window\.addEventListener\('load',\s*initMap/);
  assert.ok(html.indexOf('id="quick-find"') < html.indexOf('id="finder"'), 'planning controls must appear on the first screen');
  assert.match(js, /encodeURIComponent\(cfg\.key\.trim\(\)\)/);
  assert.match(js, /tile\.openstreetmap\.org/);
  assert.match(js, /scrollWheelZoom:false/);
  assert.match(js, /America\/Detroit/);
  assert.match(js, /navigator\.geolocation\.getCurrentPosition/);
  assert.doesNotMatch(html, /\b(OPEN NOW|LIVE TRIP RATING)\b/i);
  assert.match(html, /Seasonality is typical/);
  assert.match(html, /class="hero-gallery"/);
  assert.match(html, /class="mood-bar"/);
  assert.match(html, /id="map-status"/);
  // The cache-busted application asset and local intent module are both present.
  assert.match(html, /michigan-destinations\.js\?v=20261122-intent-v1/);
  assert.match(html, /adventure-intent\.js\?v=20261122-intent-v1/);
  assert.match(js, /card\.querySelector\('\[data-map-google-location\]'\)/);
  assert.match(js, /View destination area in Google Maps/);
  assert.doesNotMatch(html, /Connecting to CARTO using the configured public map key/);
  assert.equal((html.match(/class="destination-photo card"/g) || []).length, 20);
  assert.equal((html.match(/class="experience"/g) || []).length, 20);
  assert.ok(html.indexOf('id="map-section"') < html.indexOf('id="destinations"'), 'map must be alongside the browse feed, before the destination cards');
  assert.doesNotMatch(html, /destination-art art-/);
  assert.doesNotMatch(html, /michigan-paddling\/hero\.jpg/);
});

test('photographs have distinct source-licensed scenes and quiet credits', () => {
  const figs = [...html.matchAll(/<figure class="destination-photo (?:card|hero-photo)"[\s\S]*?<\/figure>/g)];
  const cards = [...html.matchAll(/<figure class="destination-photo card"[\s\S]*?<\/figure>/g)];
  assert.equal(figs.length, 23);
  assert.equal(cards.length, 20);
  for (const item of figs) {
    const body = item[0];
    assert.match(body, /alt="[^"]{12,}"/);
    assert.match(body, /<figcaption class="photo-credit">Photo:/);
    assert.match(body, /https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.match(body, /https:\/\/creativecommons\.org\//);
    assert.doesNotMatch(body, /reference photograph/);
  }
  const urls = cards.map(item => item[0].match(/<img src="([^"]+)"/)?.[1]);
  assert.equal(new Set(urls).size, 20);
  assert.ok(urls.every(url => url?.startsWith('https://')));
  for (const token of [
    'Calm_summer_day_at_Miners_Castle', 'Isle_Royale_Todd_Harbor_sunset',
    'Ice_caves_spears', 'Michigan%27s_Torch_Lake_Swimming',
    'Arch_Rock_at_Mackinac_Island', 'Au_Sable_River.jpg',
    'Old_Mission_Peninsula.jpg', 'Nordhouse_Dunes_Wilderness_Area_shoreline',
    'Manistee_River_in_Autumn_2012', 'Presque_Isle_Lake_Superior',
    'Lighthouse_at_Alpena_MI_2005-09', 'Detroit_skylines_from_Belle_Isle'
  ]) assert.ok(html.includes(token), 'Missing curated photo ' + token);
  assert.match(html, /Dylan L\. Tanner/);
  assert.match(html, /creativecommons\.org\/licenses\/by-sa\/2\.5/);
  assert.match(html, /fetchpriority="high"/);
  assert.match(css, /Editorial photo direction/);
  assert.match(css, /object-position:var\(--photo-position/);
  assert.match(css, /figcaption\.photo-credit/);
});

test('Leaflet stylesheet is local and map pixel dimensions adapt after layout shifts', () => {
  assert.match(html, /href="\/assets\/vendor\/leaflet-1\.9\.4\.css"/);
  assert.doesNotMatch(html, /href="https:\/\/unpkg\.com\/leaflet@1\.9\.4\/dist\/leaflet\.css"/);
  assert.match(leafletCss, /\.leaflet-container/);
  assert.match(leafletCss, /\.leaflet-pane/);
  assert.match(leafletCss, /\.leaflet-control/);
  assert.match(js, /ResizeObserver/);
  assert.match(js, /invalidateSize/);
});

test('Torch Lake photograph degrades to licensed alternate without a blank card', () => {
  const fallback = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/Michigan%27s_Torch_Lake.jpg/960px-Michigan%27s_Torch_Lake.jpg';
  const originals = [...html.matchAll(/data-fallback-src="([^"]+)"/g)];
  assert.equal(originals.length, 2, 'both the Torch Lake hero and destination card need a fallback');
  originals.forEach(match=>assert.equal(match[1], fallback));
  assert.equal((html.match(/data-fallback-file="https:\/\/commons\.wikimedia\.org\/wiki\/File:Michigan%27s_Torch_Lake\.jpg"/g)||[]).length, 2);
  assert.match(js, /img\[data-fallback-src\]/);
  assert.match(js, /img\.addEventListener\('error', switchImage/);
  assert.match(js, /sourceLink\.href = img\.dataset\.fallbackFile/);
});

test('destination photos load through the Commons thumbnail host, never a rate-limited direct original', () => {
  // upload.wikimedia.org originals answer hotlinks with HTTP 429; the Torch Lake
  // hero failed on mobile this way. thumb.wikimedia.org serves the same file.
  assert.doesNotMatch(html, /<img src="https:\/\/upload\.wikimedia\.org\//);
  assert.equal((html.match(/thumb\/8\/85\/Michigan%27s_Torch_Lake_Swimming\.jpg\/960px-/g) || []).length, 2);
});
