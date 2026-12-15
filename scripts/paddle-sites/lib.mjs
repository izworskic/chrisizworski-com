// Pure functions for the Michigan paddle sites data set (piece one of the paddling engine).
// No network here: build.mjs fetches, these functions parse, merge and match, and
// tests/paddle-sites.test.js pins their behaviour on fixtures.

export const MICHIGAN_BBOX = [-90.42, 41.69, -82.12, 48.31];

// Michigan DNR Boating Access Sites, the layer /michigan-boat-launches/ already reads.
export const DNR_BAS_LAYER = 'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/arcgis/rest/services/PRDBASPublicView/FeatureServer/0';
// Michigan DNR state-designated water trails (polylines).
export const DNR_WATER_TRAILS_LAYER = 'https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer/8';
export const OVERPASS = 'https://overpass-api.de/api/interpreter';
// Public instances listed on the OpenStreetMap wiki Overpass API page (free, no key), used
// only after the main server fails. One query a week, never per visitor.
export const OVERPASS_MIRRORS = ['https://overpass.private.coffee/api/interpreter', 'https://ovp.dresel.systems/api/interpreter', 'https://overpass-api.de/api/interpreter'];

// When every Overpass server fails, the OSM part of last week's published set is reused
// (marked stale) so the DNR, gauge and normals updates still publish.
export function priorOsmFromPublished(sitesJson, hazardsJson) {
  const sites = Array.isArray(sitesJson?.sites) ? sitesJson.sites : null;
  const hazards = Array.isArray(hazardsJson?.hazards) ? hazardsJson.hazards : null;
  if (!sites || !hazards) return null;
  const osmOnly = sites.filter((s) => Array.isArray(s.sources) && s.sources.length === 1 && s.sources[0] === 'osm');
  const folded = sites.filter((s) => s.sources?.includes('dnr') && s.osmIds?.length).map((s) => ({ dnrId: s.dnrId, osmIds: s.osmIds, carryDown: s.carryDown }));
  return { osmOnly, folded, hazards, generatedAt: sitesJson.generatedAt ?? null };
}
export const USGS_OGC = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/';

export const DNR_FIELDS = [
  'OBJECTID', 'facilityid', 'globalid', 'name', 'labelname', 'waterbody', 'waterbodytype', 'county',
  'latitude', 'longitude', 'carrydown', 'ncarrydownlaunches', 'carrydowntype', 'nlanes',
  'ntrailerableparking', 'nvehicleonlyparking', 'nvaulttoilets', 'nflushtoilets', 'recpassport',
  'greatlakesaccess', 'accessible_feat_piers', 'launch_status', 'bas_type', 'last_edited_date',
];

export const DNR_WHERE = "bas_type='Boating Access Site' AND launch_status='Open' AND latitude IS NOT NULL AND longitude IS NOT NULL";

// One Overpass request with set queries only (no per-point loops, which overload public
// servers): the access points, the named rivers within 150 m of any of them with geometry,
// the named lakes within 150 m with bounding boxes, then hazards. parseOverpass() ties each
// point to its water in JavaScript.
export function overpassQuery() {
  return `[out:json][timeout:600][maxsize:536870912];
area["ISO3166-2"="US-MI"][admin_level=4]->.mi;
(
  nwr["canoe"~"^(put_in|egress|put_in;egress|egress;put_in)$"](area.mi);
  nwr["waterway"="access_point"](area.mi);
  nwr["leisure"="slipway"](area.mi);
)->.access;
.access out center tags;
way(around.access:150)["waterway"~"^(river|stream|canal)$"]["name"]->.rivers;
.rivers out tags geom;
(
  way(around.access:150)["natural"="water"]["name"];
  relation(around.access:150)["natural"="water"]["name"];
)->.lakes;
.lakes out tags bb;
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
  // DNR writes "Au Sable River - South Branch" and "White River (South Branch)";
  // USGS writes "S BR AU SABLE R". Put the branch first in every form.
  const branch = s.match(/^(.*?)\s*(?:-|\(|,)\s*((?:north|south|east|west|middle|little)\s+branch|[nsewm]\.?\s*br\.?)\s*\)?\s*$/);
  if (branch) s = `${branch[2]} ${branch[1]}`;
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
    publicAccess: 'yes',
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

// Metres from a point to a polyline, flat-earth approximation (fine at 150 m).
export function pointToLineMeters(pt, coords) {
  const kx = 111320 * Math.cos(pt.lat * Math.PI / 180), ky = 110540;
  let best = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const a = coords[i], b = coords[i + 1] ?? coords[i];
    const ax = (a.lon - pt.lon) * kx, ay = (a.lat - pt.lat) * ky, bx = (b.lon - pt.lon) * kx, by = (b.lat - pt.lat) * ky;
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

// A launch right on a river is a river site. One inside a lake's bounds and not right on a
// river is a lake site; the smallest such lake wins, so an inland lake beats Lake Huron.
export function pickWater(pt, rivers, lakes, { riverFirstMeters = 60, riverMeters = 150, pad = 0.002 } = {}) {
  let river = null, riverD = Infinity;
  for (const r of rivers) {
    const b = r.bounds;
    if (b && (pt.lat < b.minlat - pad || pt.lat > b.maxlat + pad || pt.lon < b.minlon - pad || pt.lon > b.maxlon + pad)) continue;
    const d = pointToLineMeters(pt, r.geometry);
    if (d < riverD) { riverD = d; river = r; }
  }
  if (river && riverD <= riverFirstMeters) return { name: river.name, type: 'river' };
  let lake = null, lakeArea = Infinity;
  for (const l of lakes) {
    const b = l.bounds;
    if (pt.lat < b.minlat - pad || pt.lat > b.maxlat + pad || pt.lon < b.minlon - pad || pt.lon > b.maxlon + pad) continue;
    const area = (b.maxlat - b.minlat) * (b.maxlon - b.minlon);
    if (area < lakeArea) { lakeArea = area; lake = l; }
  }
  if (lake) return { name: lake.name, type: lake.type };
  if (river && riverD <= riverMeters) return { name: river.name, type: 'river' };
  return { name: null, type: 'unknown' };
}

export function parseOverpass(json) {
  const elements = Array.isArray(json?.elements) ? json.elements : [];
  const access = [], hazards = [], rivers = [], lakes = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    if (/^(river|stream|canal)$/.test(tags.waterway ?? '') && Array.isArray(el.geometry) && tags.name) {
      const geometry = el.geometry.filter((g) => Number.isFinite(g?.lat) && Number.isFinite(g?.lon));
      if (geometry.length) rivers.push({ name: tags.name, geometry, bounds: el.bounds ?? null });
      continue;
    }
    if (tags.natural === 'water' && el.bounds && tags.name) {
      lakes.push({ name: tags.name, type: waterFromOsmTags(tags), bounds: el.bounds });
      continue;
    }
    const role = osmRole(tags);
    const point = osmPoint(el);
    if (role && point) { access.push({ el, role, point }); continue; }
    const hazardKind = /^(dam|weir|waterfall)$/.test(tags.waterway ?? '') ? tags.waterway : (tags.natural === 'waterfall' ? 'waterfall' : null);
    if (hazardKind && point) {
      hazards.push({ id: `osm:${el.type}:${el.id}`, kind: hazardKind, name: str(tags.name), lat: round(point.lat), lon: round(point.lon), canoe: str(tags.canoe), portage: str(tags.portage) });
    }
  }
  const sites = [];
  for (const { el, role, point } of access) {
    if (!inMichiganBox(point.lat, point.lon)) continue;
    const tags = el.tags ?? {};
    sites.push({
      id: `osm:${el.type}:${el.id}`,
      name: str(tags.name) ?? null,
      lat: round(point.lat), lon: round(point.lon),
      kind: role.kind,
      putIn: role.putIn, takeOut: role.takeOut,
      carryDown: role.kind !== 'ramp',
      water: pickWater(point, rivers, lakes),
      county: null,
      details: { fee: str(tags.fee), access: str(tags.access), surface: str(tags.surface), wheelchair: str(tags.wheelchair), openingHours:str(tags.opening_hours), accessConditional:str(tags['access:conditional']), motorVehicle:str(tags.motor_vehicle), vehicle:str(tags.vehicle), seasonal:str(tags.seasonal) },
      // OSM marks public use with access=yes/permissive; an untagged slipway may be a
      // private dock, so it is listed as unknown rather than promised as public.
      publicAccess: /^(yes|public|permissive|designated)$/i.test(tags.access ?? '') ? 'yes' : (/^customers$/i.test(tags.access ?? '') ? 'customers' : 'unknown'),
      sources: ['osm'],
      dnrId: null,
      osmIds: [`${el.type}/${el.id}`],
    });
  }
  return { sites, hazards, waterSeen: rivers.length + lakes.length };
}

// A DNR ramp and an OSM slipway 60 m apart are one launch. Keep the DNR record (it carries
// parking, toilets and the official name) and fold the OSM id into it. Private OSM points
// are dropped: this set lists places the public may launch.
export function mergeSites(dnrSites, osmSites, { mergeMeters = 150 } = {}) {
  const merged = dnrSites.map((s) => ({ ...s, osmIds: [...s.osmIds], sources: [...s.sources] }));
  // Only DNR launches are fold targets, so only they go in the search grid. An OSM point that
  // is nearer than the DNR launch must not hide it, and the result must not depend on the
  // order OSM returns its elements.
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
    if (best !== null && bestD <= mergeMeters) {
      const t = merged[best];
      t.osmIds.push(...o.osmIds);
      if (!t.sources.includes('osm')) t.sources.push('osm');
      if (o.kind !== 'ramp') t.carryDown = true;
      foldedIn++;
      continue;
    }
    merged.push({ ...o });
  }
  return { sites: merged, foldedIn, privateDropped };
}

// Overpass can answer HTTP 200 with partial elements and a runtime error in `remark` when
// it times out or runs out of memory. Such a response must be retried, never published.
// An answer with almost no elements is a broken or empty server, not Michigan's map.
export function overpassTooSmall(json, min = 1000) {
  return !Array.isArray(json?.elements) || json.elements.length < min;
}

export function overpassIncomplete(json) {
  const remark = typeof json?.remark === 'string' ? json.remark : '';
  return /runtime error|timed out|out of memory|query run out/i.test(remark) ? remark : null;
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
// Same river within maxKm. A gauge that reported in the last week beats a closer one that has
// gone quiet (some Michigan gauges stopped decades ago, such as the Au Sable at Grayling in
// 1993); a gauge with no flow for over a year is never used.
export function matchGauge(site, gauges, { maxKm = 60, now = Date.now() } = {}) {
  if (site.water?.type !== 'river' || !site.water.name) return null;
  const key = waterKey(site.water.name);
  if (!key) return null;
  let best = null, bestRank = Infinity;
  for (const g of gauges) {
    if (!g.river || waterKey(g.river) !== key) continue;
    const last = g.lastFlowAt ? Date.parse(g.lastFlowAt) : NaN;
    if (Number.isFinite(last) && now - last > 365 * 86400000) continue;
    const d = haversineKm(site, g);
    if (d > maxKm) continue;
    const rank = (g.reportingRecently === false ? 1000 : 0) + d;
    if (rank < bestRank) { bestRank = rank; best = { id: g.id, distanceKm: Math.round(d * 10) / 10, match: 'same-river' }; }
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
    byPublicAccess: by((s) => s.publicAccess ?? 'unknown'),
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

// A small, readable sample for whoever reviews a run: which rivers have sites but no gauge
// match, and how a few well-known rivers matched.
export function reviewSample(sites, gauges, rivers = ['Au Sable River', 'Manistee River', 'Pere Marquette River', 'Pine River', 'Huron River']) {
  const byId = new Map(gauges.map((g) => [g.id, g]));
  const unmatched = new Map();
  for (const s of sites) if (s.water.type === 'river' && !s.gauge) unmatched.set(s.water.name, (unmatched.get(s.water.name) ?? 0) + 1);
  const keys = new Set(rivers.map(waterKey));
  const matches = sites.filter((s) => s.water.type === 'river' && keys.has(waterKey(s.water.name)))
    .slice(0, 40)
    .map((s) => ({ site: s.name ?? s.id, river: s.water.name, gauge: s.gauge ? `${s.gauge.id} ${byId.get(s.gauge.id)?.name ?? ''} (${s.gauge.distanceKm} km)` : null }));
  return {
    unmatchedRiversTop: [...unmatched.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([name, n]) => ({ name, sites: n })),
    knownRiverMatches: matches,
  };
}

// ---- Piece two: normal flow range by calendar date for each gauge ----
export const USGS_NORMALS = 'https://api.waterdata.usgs.gov/statistics/v0/observationNormals';

export function normalsUrl(gaugeId) {
  return USGS_NORMALS + '?' + new URLSearchParams({
    monitoring_location_id: 'USGS-' + gaugeId, parameter_code: '00060', normal_type: 'DOY',
    start_date: '01-01', end_date: '12-31', computation_type: 'percentile', page_size: '1000',
  });
}

// Approved day-of-year percentiles of daily MEAN discharge only (the same contract as the
// Manistee and waterfall tools). A day where two historical series disagree is dropped
// rather than picking one. Returns null when the answer is incomplete or holds nothing usable.
export function parseNormalsYear(payload, gaugeId) {
  if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) return null;
  if (payload.next || (Array.isArray(payload.links) && payload.links.some((l) => l?.rel === 'next'))) return null;
  const byDay = new Map(), series = new Set();
  for (const f of payload.features) {
    const p = f?.properties;
    if (p?.monitoring_location_id !== 'USGS-' + gaugeId || !Array.isArray(p.data)) continue;
    for (const s of p.data) {
      if (s?.parameter_code !== '00060' || s.unit_of_measure !== 'ft^3/s' || s.parent_statistic_id !== '00003' || !Array.isArray(s.values)) continue;
      for (const row of s.values) {
        if (row?.time_of_year_type !== 'day_of_year' || !/^\d{2}-\d{2}$/.test(row.time_of_year ?? '') || row.approval_status !== 'approved' || row.computation !== 'percentile') continue;
        if (!Array.isArray(row.percentiles) || !Array.isArray(row.values) || row.percentiles.length !== row.values.length) continue;
        const years = Number(row.sample_count);
        if (!Number.isInteger(years) || years < 1) continue;
        const pick = [10, 25, 50, 75, 90].map((n) => { const i = row.percentiles.findIndex((x) => Number(x) === n); return i < 0 ? null : num(row.values[i]); });
        if (pick.some((v) => v === null || v < 0) || pick.some((v, i) => i > 0 && v < pick[i - 1])) continue;
        const entry = [...pick.map((v) => Math.round(v * 100) / 100), years];
        if (s.parent_time_series_id) series.add(s.parent_time_series_id);
        const prev = byDay.get(row.time_of_year);
        if (prev === undefined) byDay.set(row.time_of_year, entry);
        else if (prev !== 'conflict' && JSON.stringify(prev) !== JSON.stringify(entry)) byDay.set(row.time_of_year, 'conflict');
      }
    }
  }
  const days = {};
  for (const [md, v] of [...byDay.entries()].sort()) if (v !== 'conflict') days[md] = v;
  const covered = Object.keys(days).length;
  if (!covered) return null;
  return { schema: 'paddle-normals/v1', gaugeId, source: 'USGS approved day-of-year percentiles of daily mean discharge', fields: ['p10', 'p25', 'p50', 'p75', 'p90', 'years'], series: [...series].sort(), daysCovered: covered, days };
}

// Why a gauge got no normals, for the run summary. Never used to fill in data.
// One file per calendar date ("MM-DD") holding every gauge's normal range for that date, so a
// page can compare dozens of rivers to normal with one small download instead of one per gauge.
export function normalsByDay(normalsById) {
  const out = {};
  for (const [id, n] of Object.entries(normalsById ?? {})) {
    for (const [md, row] of Object.entries(n?.days ?? {})) {
      if (!/^\d\d-\d\d$/.test(md) || !Array.isArray(row) || row.length !== 6) continue;
      (out[md] ??= { date: md, gauges: {} }).gauges[id] = row;
    }
  }
  return out;
}

export function explainNormalsMiss(payload, gaugeId) {
  if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) return { reason: 'not-a-collection' };
  if (payload.next || (Array.isArray(payload.links) && payload.links.some((l) => l?.rel === 'next'))) {
    return { reason: 'more-pages', next: typeof payload.next === 'string' ? payload.next.slice(0, 120) : (payload.links ?? []).find((l) => l?.rel === 'next')?.href?.slice(0, 160) ?? null };
  }
  const f = payload.features.find((x) => x?.properties?.monitoring_location_id === 'USGS-' + gaugeId);
  if (!f) return { reason: 'no-record-for-gauge', features: payload.features.length };
  const series = (f.properties.data ?? []).filter((s) => s?.parameter_code === '00060');
  if (!series.length) return { reason: 'no-discharge-series' };
  const rows = series.flatMap((s) => s.values ?? []);
  const approved = rows.filter((r) => r?.approval_status === 'approved');
  if (!approved.length) return { reason: 'no-approved-rows', rows: rows.length };
  const hasAll = (r) => Array.isArray(r.percentiles) && [10, 25, 50, 75, 90].every((n) => r.percentiles.some((x) => Number(x) === n));
  const years = approved.map((r) => Number(r.sample_count)).filter(Number.isFinite);
  const missing = approved.filter((r) => !hasAll(r)).length;
  const maxYears = years.length ? Math.max(...years) : null;
  return {
    reason: missing === approved.length ? 'percentiles-not-published' : (maxYears !== null && maxYears < 10 ? 'short-record' : 'rows-failed-checks'),
    rows: rows.length, approved: approved.length, missingPercentiles: missing,
    maxYears,
    percentilesSeen: [...new Set(approved.flatMap((r) => (r.percentiles ?? []).map(String)))].slice(0, 12).join(','),
    statistic: [...new Set(series.map((s) => s.parent_statistic_id))].join(','),
  };
}
