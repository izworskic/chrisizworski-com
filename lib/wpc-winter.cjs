'use strict';
// WPC winter odds at a point: the Weather Prediction Center's probability of
// more than 4, 8 and 12 inches of snow and more than a quarter inch of ice for
// days 1 to 3, from its public KML contours. WPC draws contours at 10, 40 and
// 70 percent, so a point gets the highest contour it falls inside ("at least").
// Files are cached in memory for 30 minutes per warm function instance.
const BASE = 'https://www.wpc.ncep.noaa.gov/kml/winwx/';
const UA = 'ChrisIzworski winter tools (https://chrisizworski.com/)';
const TTL = 30 * 60 * 1000;
const PRODUCTS = {snow4: 'psnow_gt_04inches', snow8: 'psnow_gt_08inches', snow12: 'psnow_gt_12inches', ice25: 'picez_gt_.25inch'};
const CLASS = {poly_none: 0, poly_slight: 10, poly_mod: 40, poly_moderate: 40, poly_high: 70};
const cache = new Map();

function parseRing(text) {
  const pts = [];
  for (const tok of String(text).trim().split(/\s+/)) {
    const [x, y] = tok.split(',').map(Number);
    if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
  }
  return pts;
}

function parseValid(kml) {
  const m = /Valid\s+(\d{2})Z\s+(\d{1,2})\/(\d{1,2})\/(\d{4})\s*-\s*(\d{2})Z\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(kml);
  if (!m) return null;
  const iso = (h, mo, d, y) => new Date(Date.UTC(+y, +mo - 1, +d, +h)).toISOString();
  return {from: iso(m[1], m[2], m[3], m[4]), to: iso(m[5], m[6], m[7], m[8])};
}

// Returns {valid, polygons: [{level, outer, holes, bbox}]}.
function parseKml(kml) {
  const polygons = [];
  for (const pm of kml.match(/<Placemark>[\s\S]*?<\/Placemark>/g) || []) {
    const style = (/<styleUrl>#([^<]+)<\/styleUrl>/.exec(pm) || [])[1];
    const level = CLASS[style];
    if (level === undefined) continue;
    for (const poly of pm.match(/<Polygon>[\s\S]*?<\/Polygon>/g) || []) {
      const outerM = /<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/.exec(poly);
      if (!outerM) continue;
      const outer = parseRing(outerM[1]);
      if (outer.length < 3) continue;
      const holes = [];
      const re = /<innerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/innerBoundaryIs>/g;
      let h;
      while ((h = re.exec(poly))) { const r = parseRing(h[1]); if (r.length >= 3) holes.push(r); }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of outer) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      polygons.push({level, outer, holes, bbox: [minX, minY, maxX, maxY]});
    }
  }
  return {valid: parseValid(kml), polygons};
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Highest WPC contour (0, 10, 40 or 70) containing the point.
function levelAt(parsed, lat, lon) {
  let best = 0;
  for (const p of parsed.polygons) {
    if (p.level <= best) continue;
    const [a, b, c, d] = p.bbox;
    if (lon < a || lon > c || lat < b || lat > d) continue;
    if (!inRing(lon, lat, p.outer)) continue;
    if (p.holes.some((h) => inRing(lon, lat, h))) continue;
    best = p.level;
  }
  return best;
}

async function load(day, key, {fetchFn = fetch, now = Date.now()} = {}) {
  const name = 'Day' + day + '_' + PRODUCTS[key] + '_latest.kml';
  const hit = cache.get(name);
  if (hit && now - hit.at < TTL) return hit.parsed;
  const res = await fetchFn(BASE + name, {headers: {'User-Agent': UA, Accept: 'application/vnd.google-earth.kml+xml, text/xml'}, signal: AbortSignal.timeout(8000)});
  if (!res || !res.ok) throw new Error('WPC_' + (res && res.status || 'ERROR'));
  const text = await res.text();
  if (text.length > 5e6 || !/<kml/i.test(text)) throw new Error('WPC_BAD_FILE');
  const parsed = parseKml(text);
  cache.set(name, {at: now, parsed});
  return parsed;
}

// {days: [{day, valid, snow4, snow8, snow12, ice25}], available}; a missing file is null.
async function winterOdds(lat, lon, {fetchFn, now = Date.now(), keys = ['snow4', 'snow8', 'snow12', 'ice25']} = {}) {
  const jobs = [];
  for (const day of [1, 2, 3]) for (const key of keys) jobs.push({day, key});
  const settled = await Promise.allSettled(jobs.map((j) => load(j.day, j.key, {fetchFn, now})));
  const days = [1, 2, 3].map((day) => ({day, valid: null}));
  let ok = 0;
  settled.forEach((s, i) => {
    const {day, key} = jobs[i];
    const row = days[day - 1];
    if (s.status !== 'fulfilled') { row[key] = null; return; }
    ok++;
    row[key] = levelAt(s.value, lat, lon);
    if (!row.valid && s.value.valid) row.valid = s.value.valid;
  });
  return {days, available: ok > 0, source: 'https://www.wpc.ncep.noaa.gov/wwd/winter_wx.shtml'};
}

module.exports = {winterOdds, parseKml, levelAt, parseValid, inRing, PRODUCTS};
