// Pure functions for the Michigan paddle sites data set (piece one of the paddling engine).
// No network here: build.mjs fetches, these functions parse, merge and match, and
// tests/paddle-sites.test.js pins their behaviour on fixtures.

export const MICHIGAN_BBOX = [-90.42, 41.69, -82.12, 48.31];

// Michigan DNR Boating Access Sites, the layer /michigan-boat-launches/ already reads.
export const DNR_BAS_LAYER = 'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/arcgis/rest/services/PRDBASPublicView/FeatureServer/0';
// Michigan DNR state-designated water trails (polylines).
export const DNR_WATER_TRAILS_LAYER = 'https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer/8';
export const OVERPASS = 'https://overpass-api.de/api/interpreter';
export const USGS_OGC = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/';

export const DNR_FIELDS = [
  'OBJECTID', 'facilityid', 'globalid', 'name', 'labelname', 'waterbody', 'waterbodytype', 'county',
  'latitude', 'longitude', 'carrydown', 'ncarrydownlaunches', 'carrydowntype', 'nlanes',
  'ntrailerableparking', 'nvehicleonlyparking', 'nvaulttoilets', 'nflushtoilets', 'recpassport',
  'greatlakesaccess', 'accessible_feat_piers', 'launch_status', 'bas_type', 'last_edited_date',
];

export const DNR_WHERE = "bas_type='Boating Access Site' AND launch_status='Open' AND latitude IS NOT NULL AND longitude IS NOT NULL";

// One Overpass request. For every access point it prints the point, then the named rivers,
// streams and lakes within 150 m, so each point can be tied to its water without a second
// pass. Hazards (dams, weirs, waterfalls) follow as their own set.
export function overpassQuery() {
  return `[out:json][timeout:600];
area["ISO3166-2"="US-MI"][admin_level=4]->.mi;
(
  nwr["canoe"~"^(put_in|egress|put_in;egress|egress;put_in)$"](area.mi);
  nwr["waterway"="access_point"](area.mi);
  nwr["leisure"="slipway"](area.mi);
)->.access;
foreach.access->.a(
  .a out center tags;
  (
    way(around.a:150)["waterway"~"^(river|stream|canal)$"]["name"];
    way(around.a:150)["natural"="water"]["name"];
    relation(around.a:150)["natural"="water"]["name"];
  );
  out tags;
  make marker ref=1;
  out;
);
(
  nwr["waterway"~"^(dam|weir|waterfall)$"](area.mi);
  node["natural"="waterfall"](area.mi);
)->.hazards;
.hazards out center tags;`;
}

const num = (v) => (v === null || v === undefined || String(v).trim() === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
const str = (v) => (v === null || v === undefined ? null : (String(v).trim() || null));
const round = (n, d = 5) => Math.round(n * 10 ** d) / 10 ** d;
const yes = (v) => /^(y|yes|true|1)$/i.test(String(v ?? '').trim());

export function inMichiganBox(lat, lon) {
  const [w, s, e, n] = MICHIGAN_BBOX;
  return Number.isFinite(lat) && Number.isFinite(lon) && lon >= w && lon <= e && lat >= s && lat <= n;
}

export function haversineKm(a, b) {
  const R = 6371.0088, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// "N BR AU SABLE R NR LOVELLS" and "North Branch Au Sable River" must meet as the same key.
const ABBREVIATIONS = [
  [/\bn\.?\s*br\b\.?/g, 'north branch'], [/\bs\.?\s*br\b\.?/g, 'south branch'], [/\be\.?\s*br\b\.?/g, 'east branch'],
  [/\bw\.?\s*br\b\.?/g, 'west branch'], [/\bm\.?\s*br\b\.?/g, 'middle branch'], [/\bbr\b\.?/g, 'branch'],
  [/\bst\b\.?/g, 'saint'], [/\bste\b\.?/g, 'sainte'], [/\bcr\b\.?/g, 'creek'], [/\br\b\.?/g, 'river'],
  [/\bfk\b\.?/g, 'fork'], [/\bl\b\.?/g, 'lake'],
];

export function waterKey(name) {
  let s = String(name ?? '').toLowerCase().replace(/&/g, ' and ');
  for (const [re, to] of ABBREVIATIONS) s = s.replace(re, to);
  s = s.replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  // "Au Sable" and "AuSable" are both in use; drop the spaces so they compare equal.
  return s.replace(/ /g, '');
}

// USGS names run "MANISTEE RIVER NEAR SHERMAN, MI". The water is everything before the
// first place word. Returns null when nothing river-like is left.
export function usgsRiverName(stationName) {
  const s = String(stationName ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const cut = s.split(/\s(?:AT|NEAR|NR|ABOVE|AB|BELOW|BL|BLW|@|AT MOUTH|IN|DOWNSTREAM|UPSTREAM)\s|,/)[0].trim();
  return cut || null;
}

export function waterTypeFromDnr(t) {
  const s = String(t ?? '').toLowerCase();
  if (s.includes('great')) return 'great-lake';
  if (s.includes('river') || s.includes('stream') || s.includes('creek')) return 'river';
  if (s.includes('lake') || s.includes('pond') || s.includes('impound') || s.includes('reservoir')) return 'lake';
  return 'unknown';
}

export function parseDnrFeature(feature) {
  const a = feature?.attributes ?? {};
  const lat = num(a.latitude), lon = num(a.longitude);
  if (!inMichiganBox(lat, lon)) return null;
  const sourceId = str(a.facilityid) ?? str(a.globalid) ?? str(a.OBJECTID);
  const name = str(a.name) ?? str(a.labelname);
  if (!sourceId || !name) return null;
  const lanes = num(a.nlanes), carry = num(a.ncarrydownlaunches);
  const carryDown = yes(a.carrydown) || (carry !== null && carry > 0);
  const kind = (lanes === null || lanes === 0) && carryDown ? 'carry-down' : 'ramp';
  const toilets = (num(a.nvaulttoilets) ?? 0) + (num(a.nflushtoilets) ?? 0);
  return {
    id: `dnr:${sourceId}`,
    name,
    lat: round(lat), lon: round(lon),
    kind,
    putIn: true, takeOut: true,
    carryDown,
    water: { name: str(a.waterbody), type: waterTypeFromDnr(a.waterbodytype) },
    county: str(a.county),
    details: {
      rampLanes: lanes,
      trailerParking: num(a.ntrailerableparking),
      carParking: num(a.nvehicleonlyparking),
      toilets: toilets || null,
      recreationPassport: str(a.recpassport),
      accessiblePier: str(a.accessible_feat_piers),
    },
    sources: ['dnr'],
    dnrId: sourceId,
    osmIds: [],
  };
}

function osmPoint(el) {
  if (el.type === 'node') return { lat: el.lat, lon: el.lon };
  if (el.center) return { lat: el.center.lat, lon: el.center.lon };
  return null;
}

export function osmRole(tags = {}) {
  const canoe = String(tags.canoe ?? '').toLowerCase();
  const putIn = /put_in/.test(canoe);
  const egress = /egress/.test(canoe);
  if (tags.leisure === 'slipway') return { kind: 'ramp', putIn: true, takeOut: true };
  if (putIn && egress) return { kind: 'put-in-take-out', putIn: true, takeOut: true };
  if (egress) return { kind: 'take-out', putIn: false, takeOut: true };
  if (putIn) return { kind: 'put-in', putIn: true, takeOut: canoe === '' ? true : false };
  if (tags.waterway === 'access_point') return { kind: 'put-in-take-out', putIn: true, takeOut: true };
  return null;
}

function waterFromOsmTags(tags = {}) {
  if (tags.waterway === 'river' || tags.waterway === 'stream' || tags.waterway === 'canal') return 'river';
  if (tags.natural === 'water') {
    const n = String(tags.name ?? '');
    if (/^lake (superior|michigan|huron|erie)$/i.test(n) || /saginaw bay|grand traverse bay|keweenaw bay|whitefish bay|little traverse bay/i.test(n)) return 'great-lake';
    if (tags.water === 'river' || tags.water === 'canal') return 'river';
    return 'lake';
  }
  return 'unknown';
}

// Overpass output from overpassQuery(): each access point is followed by the named water
// near it, then a marker. Rivers win over lakes because a river put-in on a lake-like
// impoundment is still a river put-in for the float planner.
export function parseOverpass(json) {
  const elements = Array.isArray(json?.elements) ? json.elements : [];
  const access = [], hazards = [];
  let current = null;
  let seenMarker = false;
  for (const el of elements) {
    if (el.type === 'marker') { current = null; seenMarker = true; continue; }
    const tags = el.tags ?? {};
    const role = osmRole(tags);
    const point = osmPoint(el);
    const hazardKind = tags.waterway === 'dam' || tags.waterway === 'weir' || tags.waterway === 'waterfall' ? tags.waterway : (tags.natural === 'waterfall' ? 'waterfall' : null);
    if (current && !point && (tags.waterway || tags.natural === 'water') && tags.name) {
      current.nearWater.push({ name: tags.name, type: waterFromOsmTags(tags) });
      continue;
    }
    if (role && point) {
      current = { el, role, point, nearWater: [] };
      access.push(current);
      continue;
    }
    if (hazardKind && point) {
      hazards.push({ id: `osm:${el.type}:${el.id}`, kind: hazardKind, name: str(tags.name), lat: round(point.lat), lon: round(point.lon), canoe: str(tags.canoe), portage: str(tags.portage) });
      current = null;
    }
  }
  const sites = [];
  for (const { el, role, point, nearWater } of access) {
    if (!inMichiganBox(point.lat, point.lon)) continue;
    const tags = el.tags ?? {};
    const river = nearWater.find((w) => w.type === 'river');
    const water = river ?? nearWater.find((w) => w.type === 'great-lake') ?? nearWater[0] ?? null;
    sites.push({
      id: `osm:${el.type}:${el.id}`,
      name: str(tags.name) ?? null,
      lat: round(point.lat), lon: round(point.lon),
      kind: role.kind,
      putIn: role.putIn, takeOut: role.takeOut,
      carryDown: role.kind !== 'ramp',
      water: water ? { name: water.name, type: water.type } : { name: null, type: 'unknown' },
      county: null,
      details: { fee: str(tags.fee), access: str(tags.access), surface: str(tags.surface), wheelchair: str(tags.wheelchair) },
      sources: ['osm'],
      dnrId: null,
      osmIds: [`${el.type}/${el.id}`],
    });
  }
  return { sites, hazards, markersSeen: seenMarker };
}

// A DNR ramp and an OSM slipway 60 m apart are one launch. Keep the DNR record (it carries
// parking, toilets and the official name) and fold the OSM id into it. Private OSM points
// are dropped: this set lists places the public may launch.
export function mergeSites(dnrSites, osmSites, { mergeMeters = 150 } = {}) {
  const merged = dnrSites.map((s) => ({ ...s, osmIds: [...s.osmIds], sources: [...s.sources] }));
  const grid = new Map();
  const cell = (lat, lon) => `${Math.floor(lat * 50)}:${Math.floor(lon * 50)}`;
  merged.forEach((s, i) => { const k = cell(s.lat, s.lon); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  let foldedIn = 0, privateDropped = 0;
  for (const o of osmSites) {
    if (/^(private|no)$/i.test(o.details?.access ?? '')) { privateDropped++; continue; }
    const cy = Math.floor(o.lat * 50), cx = Math.floor(o.lon * 50);
    let best = null, bestD = Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      for (const i of grid.get(`${cy + dy}:${cx + dx}`) ?? []) {
        const d = haversineKm(o, merged[i]) * 1000;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    if (best !== null && bestD <= mergeMeters && merged[best].sources.includes('dnr')) {
      const t = merged[best];
      t.osmIds.push(...o.osmIds);
      if (!t.sources.includes('osm')) t.sources.push('osm');
      if (o.kind !== 'ramp') t.carryDown = true;
      foldedIn++;
      continue;
    }
    const i = merged.length;
    merged.push({ ...o });
    const k = cell(o.lat, o.lon); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  }
  return { sites: merged, foldedIn, privateDropped };
}

export function parseUsgsGauges(locationsJson, latestJson, now = Date.now()) {
  const latest = new Map();
  for (const f of latestJson?.features ?? []) {
    const p = f?.properties ?? {};
    if (p.parameter_code !== '00060' || typeof p.monitoring_location_id !== 'string') continue;
    const t = Date.parse(p.time);
    if (!Number.isFinite(t)) continue;
    const prev = latest.get(p.monitoring_location_id);
    if (!prev || t > prev) latest.set(p.monitoring_location_id, t);
  }
  const gauges = [];
  for (const f of locationsJson?.features ?? []) {
    const p = f?.properties ?? {};
    const id = typeof f?.id === 'string' ? f.id : p.id;
    const c = f?.geometry?.coordinates;
    if (typeof id !== 'string' || !/^USGS-\d{8,15}$/.test(id) || !Array.isArray(c)) continue;
    if (p.state_name && p.state_name !== 'Michigan') continue;
    if (p.state_code && String(p.state_code) !== '26' && !p.state_name) continue;
    const lat = Number(c[1]), lon = Number(c[0]);
    if (!inMichiganBox(lat, lon) || !latest.has(id)) continue;
    const name = str(p.monitoring_location_name) ?? id;
    const t = latest.get(id);
    gauges.push({
      id: id.replace(/^USGS-/, ''), name,
      river: usgsRiverName(name),
      lat: round(lat), lon: round(lon),
      lastFlowAt: new Date(t).toISOString(),
      reportingRecently: now - t <= 7 * 86400000,
    });
  }
  return gauges.sort((a, b) => a.id.localeCompare(b.id));
}

// A site reads a gauge only when the gauge is on the same named river and within reach.
// Nearest-by-distance alone would hand a Manistee put-in the Pine River gauge.
export function matchGauge(site, gauges, { maxKm = 60 } = {}) {
  if (site.water?.type !== 'river' || !site.water.name) return null;
  const key = waterKey(site.water.name);
  if (!key) return null;
  let best = null;
  for (const g of gauges) {
    if (!g.river || waterKey(g.river) !== key) continue;
    const d = haversineKm(site, g);
    if (d <= maxKm && (!best || d < best.distanceKm)) best = { id: g.id, distanceKm: Math.round(d * 10) / 10, match: 'same-river' };
  }
  return best;
}

export function summarize({ sites, hazards, gauges, trails, foldedIn, privateDropped }) {
  const by = (f) => sites.reduce((m, s) => { const k = f(s); m[k] = (m[k] ?? 0) + 1; return m; }, {});
  return {
    sites: sites.length,
    bySource: by((s) => s.sources.join('+')),
    byKind: by((s) => s.kind),
    byWater: by((s) => s.water.type),
    riverSitesWithGauge: sites.filter((s) => s.water.type === 'river' && s.gauge).length,
    riverSites: sites.filter((s) => s.water.type === 'river').length,
    osmFoldedIntoDnr: foldedIn,
    osmPrivateDropped: privateDropped,
    hazards: hazards.length,
    hazardsByKind: hazards.reduce((m, h) => { m[h.kind] = (m[h.kind] ?? 0) + 1; return m; }, {}),
    gauges: gauges.length,
    waterTrails: trails.features.length,
    waterTrailNames: [...new Set(trails.features.map((f) => f.properties.name))].sort(),
  };
}

// Floors that stop a broken source from publishing an empty or gutted set.
export const FLOORS = { dnr: 900, osm: 100, gauges: 80, trails: 5 };

export function checkFloors(counts) {
  const problems = [];
  if (counts.dnr < FLOORS.dnr) problems.push(`DNR launches ${counts.dnr} < ${FLOORS.dnr}`);
  if (counts.osm < FLOORS.osm) problems.push(`OSM access points ${counts.osm} < ${FLOORS.osm}`);
  if (counts.gauges < FLOORS.gauges) problems.push(`USGS flow gauges ${counts.gauges} < ${FLOORS.gauges}`);
  if (counts.trails < FLOORS.trails) problems.push(`water trail lines ${counts.trails} < ${FLOORS.trails}`);
  return problems;
}

export function parseWaterTrails(json) {
  const features = [];
  for (const f of json?.features ?? []) {
    const a = f?.attributes ?? {};
    const name = str(a.WaterTrailName) ?? str(a.TrailNamePrimary);
    const paths = f?.geometry?.paths;
    if (!name || !Array.isArray(paths) || !paths.length) continue;
    features.push({
      type: 'Feature',
      properties: { name, miles: num(a.SegmentLengthMiles), county: str(a.County) },
      geometry: { type: 'MultiLineString', coordinates: paths.map((p) => p.map(([x, y]) => [round(x), round(y)])) },
    });
  }
  return { type: 'FeatureCollection', features };
}

export const LICENSE = {
  notice: 'Contains information from OpenStreetMap, which is made available under the Open Database License (ODbL 1.0); © OpenStreetMap contributors. Launch records from Michigan DNR Boating Access Sites and state-designated water trails from Michigan DNR open data. Gauge locations from USGS.',
  osm: 'https://www.openstreetmap.org/copyright',
};
