#!/usr/bin/env node
// Builds the Michigan paddle sites data set: every open DNR boating access site, every public
// OpenStreetMap canoe put-in, take-out and slipway, dams, weirs and waterfalls, the DNR's
// state-designated water trails and the USGS flow gauges, with each river site tied to a gauge
// on the same river. Writes JSON to --out. The weekly workflow publishes that folder to the
// paddle-sites-data branch, which Vercel never builds. Nothing here runs on Vercel.
//
//   node scripts/paddle-sites/build.mjs --out /tmp/paddle-sites
import fs from 'node:fs';
import path from 'node:path';
import boatLaunches from '../../api/boat-launches.js';
import { waterKey,
  DNR_WATER_TRAILS_LAYER, OVERPASS, OVERPASS_MIRRORS, USGS_OGC, DNR_FIELDS, MICHIGAN_BBOX,
  overpassQuery, parseDnrFeature, parseOverpass, mergeSites, parseUsgsGauges, matchGauge,
  parseWaterTrails, summarize, checkFloors, reviewSample, overpassIncomplete, normalsUrl, parseNormalsYear, normalsByDay, explainNormalsMiss, priorOsmFromPublished, overpassTooSmall, LICENSE,
} from './lib.mjs';
import { riversQuery, riverNames, chunk, buildGraph, computeFloats, parseOplWays, geometryShards } from './floats.mjs';

const { DNR_LAYER: DNR_BAS_LAYER, publishedFields, sourceQuery, normalizeFeature } = boatLaunches.dnrSource;
const PUBLISHED = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/paddle-sites-data/paddle-sites/';
const UA = 'chrisizworski.com paddle sites builder (+https://chrisizworski.com/michigan-paddling/)';
const args = process.argv.slice(2);
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
if (!outDir) { console.error('Usage: build.mjs --out DIR'); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, { method = 'GET', body = null, timeoutMs = 120000, tries = 3, label = url, waitMs = 5000, mirrors = [], check = null } = {}) {
  let last;
  for (let attempt = 1; attempt <= tries; attempt++) {
    // Later tries may go to a listed public mirror of the same service.
    if (attempt > 1 && mirrors.length) url = mirrors[(attempt - 2) % mirrors.length];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method, body, signal: ctrl.signal,
        headers: { 'user-agent': UA, accept: 'application/json', ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
      });
      if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
      const text = await res.text();
      let json;
      try { json = JSON.parse(text); } catch { throw new Error(`${label}: not JSON: ${text.replace(/\s+/g, ' ').slice(0, 200)}`); }
      if (json?.error) throw new Error(`${label}: ${JSON.stringify(json.error).slice(0, 200)}`);
      const partial = overpassIncomplete(json);
      if (partial) throw new Error(`${label}: incomplete answer: ${partial.slice(0, 200)}`);
      const bad = check ? check(json) : null;
      if (bad) throw new Error(`${label}: ${bad} (from ${new URL(url).host})`);
      return json;
    } catch (err) {
      last = err;
      console.error(`${label}: try ${attempt} failed: ${err.message}`);
      if (attempt < tries) await sleep(waitMs * attempt);
    } finally { clearTimeout(timer); }
  }
  throw last;
}

async function arcgisAll(layer, params, label) {
  const features = [];
  for (let offset = 0; offset < 50000;) {
    const q = new URLSearchParams({ ...params, resultOffset: String(offset), resultRecordCount: '1000', f: 'json' });
    const page = await getJson(`${layer}/query?${q}`, { label: `${label} offset ${offset}` });
    const got = Array.isArray(page.features) ? page.features : [];
    features.push(...got);
    if (!page.exceededTransferLimit || got.length === 0) return features;
    offset += got.length;
  }
  throw new Error(`${label}: more than 50,000 features; refusing`);
}

async function ogcAll(url, label) {
  const features = [];
  let next = url, pages = 0;
  while (next) {
    if (++pages > 100) throw new Error(`${label}: more than 100 pages; refusing`);
    const page = await getJson(next, { label: `${label} page ${pages}` });
    if (page?.type !== 'FeatureCollection' || !Array.isArray(page.features)) throw new Error(`${label}: not a FeatureCollection`);
    features.push(...page.features);
    next = (page.links ?? []).find((l) => l?.rel === 'next')?.href ?? null;
  }
  return { type: 'FeatureCollection', features };
}

async function dnrLaunches() {
  const metadata = await getJson(`${DNR_BAS_LAYER}?f=json`, { label: 'DNR boating access layer' });
  const params = sourceQuery(publishedFields(metadata), { fields: DNR_FIELDS });
  const features = await arcgisAll(DNR_BAS_LAYER, { ...params, orderByFields: 'OBJECTID' }, 'DNR boating access sites');
  return features.filter(feature => normalizeFeature(feature) !== null);
}

const started = Date.now();
const bbox = MICHIGAN_BBOX.join(',');

const settled = await Promise.allSettled([
  dnrLaunches(),
  getJson(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: overpassQuery() }).toString(), timeoutMs: 660000, tries: 5, waitMs: 45000, mirrors: OVERPASS_MIRRORS, label: 'Overpass', check: (j) => (overpassTooSmall(j) ? `only ${Array.isArray(j?.elements) ? j.elements.length : 0} elements` : null) }),
  arcgisAll(DNR_WATER_TRAILS_LAYER, { where: "WaterTrailName IS NOT NULL AND WaterTrailName <> ''", outFields: 'WaterTrailName,TrailNamePrimary,SegmentLengthMiles,County', returnGeometry: 'true', outSR: '4326', maxAllowableOffset: '0.0003', geometryPrecision: '5', orderByFields: 'OBJECTID' }, 'DNR water trails'),
  ogcAll(`${USGS_OGC}monitoring-locations/items?${new URLSearchParams({ bbox, site_type_code: 'ST', limit: '1000', f: 'json' })}`, 'USGS stream sites'),
  ogcAll(`${USGS_OGC}latest-continuous/items?${new URLSearchParams({ bbox, parameter_code: '00060', limit: '1000', f: 'json' })}`, 'USGS latest flow'),
]);
const names = ['DNR launches', 'Overpass', 'DNR water trails', 'USGS stream sites', 'USGS latest flow'];
let prior = null;
if (settled[1].status === 'rejected') {
  // Every Overpass server failed: reuse last week's OSM part if it is published.
  try {
    const [sj, hj] = await Promise.all(['sites.json', 'hazards.json'].map((f) => getJson(PUBLISHED + f, { label: `published ${f}`, tries: 2 })));
    prior = priorOsmFromPublished(sj, hj);
  } catch (err) { console.error(`No published OSM data to fall back on: ${err.message}`); }
  if (prior) { console.error(`Overpass failed; reusing OSM data published ${prior.generatedAt}`); settled[1] = { status: 'fulfilled', value: null }; }
}
const failed = settled.map((r, i) => r.status === 'rejected' ? `${names[i]}: ${r.reason?.message ?? r.reason}` : null).filter(Boolean);
if (failed.length) { console.error('Sources failed:\n- ' + failed.join('\n- ')); process.exit(1); }
const [dnrRaw, overpassRaw, trailsRaw, locations, latest] = settled.map((r) => r.value);

const dnrSites = dnrRaw.map(parseDnrFeature).filter(Boolean);
let osmSites, hazards;
if (overpassRaw) {
  const parsed = parseOverpass(overpassRaw);
  if (parsed.sites.length && !parsed.waterSeen) throw new Error('Overpass returned access points but no nearby water; the query shape changed');
  ({ sites: osmSites, hazards } = parsed);
} else {
  osmSites = prior.osmOnly;
  hazards = prior.hazards;
}
const gauges = parseUsgsGauges(locations, latest);
const trails = parseWaterTrails({ features: trailsRaw });

// Piece two: the normal flow range by calendar date for each gauge, one small file per gauge
// so a page loads only the gauges it shows. One request per gauge, spaced out, once a week.
const normals = {};
const normalsFailed = [];
for (const g of gauges) {
  try {
    const json = await getJson(normalsUrl(g.id), { label: `USGS normals ${g.id}`, tries: 2, waitMs: 3000, timeoutMs: 60000 });
    const parsed = parseNormalsYear(json, g.id);
    if (parsed) normals[g.id] = parsed; else normalsFailed.push({ id: g.id, ...explainNormalsMiss(json, g.id) });
  } catch (err) { normalsFailed.push({ id: g.id, reason: 'request-failed', detail: String(err.message).slice(0, 120) }); }
  await sleep(250);
}
for (const g of gauges) { g.normals = Boolean(normals[g.id]); g.normalsDays = normals[g.id]?.daysCovered ?? 0; }

const { sites, foldedIn: foldedNow, privateDropped } = mergeSites(dnrSites, osmSites);
let foldedIn = foldedNow;
if (prior) {
  // Carry last week's OSM ids on DNR launches forward so the folded records stay whole.
  const byDnr = new Map(prior.folded.map((f) => [f.dnrId, f]));
  for (const s of sites) { const f = byDnr.get(s.dnrId); if (f && s.sources.includes('dnr')) { s.osmIds = f.osmIds; s.sources = ['dnr', 'osm']; s.carryDown = s.carryDown || f.carryDown; foldedIn += f.osmIds.length; } }
}
for (const s of sites) s.gauge = matchGauge(s, gauges);
sites.sort((a, b) => a.id.localeCompare(b.id));

// Piece three: take-outs downstream of each put-in, from OSM river lines. A second, separate
// Overpass request after the first has finished (public servers allow two at a time).
let floats = null, floatsStats = null, floatsStale = null, floatsError = null;
let geometry = {}, geometryComputedAt = null;
const ids = new Set(sites.map((x) => x.id));
async function publishedFloats() {
  try {
    const prev = await getJson(PUBLISHED + 'floats.json', { label: 'published floats.json', tries: 2 });
    const out = {};
    for (const [id, f] of Object.entries(prev?.floats ?? {})) {
      if (!ids.has(id)) continue;
      const legs = (f.legs ?? []).filter((l) => ids.has(l.to));
      if (legs.length) out[id] = { ...f, legs };
    }
    // Each trip keeps the date it was computed, so carried trips never look newer than they are.
    for (const f of Object.values(out)) f.computedAt ??= prev?.generatedAt ?? 'unknown';
    return { floats: out, generatedAt: prev?.generatedAt ?? 'unknown' };
  } catch (e) { console.error(`No published floats to fall back on: ${e.message}`); return null; }
}
const fetchRivers = (batch, tries) => getJson(OVERPASS, {
  method: 'POST', body: new URLSearchParams({ data: riversQuery(batch) }).toString(), timeoutMs: 180000, tries, waitMs: 30000,
  mirrors: OVERPASS_MIRRORS, label: `Overpass rivers (${batch[0]}...)`,
  check: (j) => (!Array.isArray(j?.elements) || j.elements.length === 0 ? 'no river lines' : null),
});
// One batch that fails on every server must not drop every trip: set it aside, retry it
// once after a pause, and carry last week's trips for the rivers that still failed.
const riverList = riverNames(sites);
const elements = [];
let failedBatches = [];
let riverSource = 'overpass';
// First choice: the weekly Geofabrik Michigan extract, filtered by osmium in the workflow.
const opl = process.env.PADDLE_RIVERS_OPL;
if (opl && fs.existsSync(opl)) {
  const els = parseOplWays(fs.readFileSync(opl, 'utf8'), riverList);
  console.log(`River lines from Geofabrik extract: ${els.length} ways`);
  if (els.length >= 1000) { elements.push(...els); riverSource = 'geofabrik'; }
  else console.error('Geofabrik extract gave too few river lines; trying Overpass');
}
if (!elements.length) {
  // Fallback: public Overpass, with a time budget so a bad night cannot run the job out of time.
  const deadline = Date.now() + 20 * 60 * 1000;
  for (const batch of chunk(riverList, 15)) {
    if (Date.now() > deadline) { failedBatches.push(batch); continue; }
    try { elements.push(...(await fetchRivers(batch, 3)).elements); }
    catch (err) { failedBatches.push(batch); floatsError = err.message; console.error(`River batch set aside: ${err.message}`); }
    await sleep(5000);
  }
  if (failedBatches.length && elements.length && Date.now() < deadline) {
    await sleep(60000);
    const still = [];
    for (const batch of failedBatches) {
      if (Date.now() > deadline) { still.push(batch); continue; }
      try { elements.push(...(await fetchRivers(batch, 3)).elements); }
      catch (err) { still.push(batch); floatsError = err.message; }
      await sleep(5000);
    }
    failedBatches = still;
  }
}
const missedRivers = failedBatches.flat();
if (elements.length) {
  ({ floats, geometry, stats: floatsStats } = computeFloats(sites, hazards, buildGraph(elements)));
  const computedAt = new Date().toISOString();
  geometryComputedAt = computedAt;
  for (const f of Object.values(floats)) f.computedAt = computedAt;
  floatsStats = { riverSource, riverNames: riverList.length, missedRivers: missedRivers.length, ...floatsStats };
  if (missedRivers.length) {
    const missed = new Set(missedRivers.map(waterKey));
    const prev = await publishedFloats();
    let carried = 0;
    for (const [id, f] of Object.entries(prev?.floats ?? {})) {
      if (missed.has(waterKey(f.river)) && !floats[id]) { floats[id] = f; carried++; }
    }
    floatsStats.carriedFromLastRun = carried;
    if (prev) floatsStats.carriedOldest = Object.values(floats).map((f) => f.computedAt).filter((d) => d && d !== computedAt).sort()[0] ?? null;
  }
} else {
  console.error(`River lines failed: ${floatsError}`);
  const prev = await publishedFloats();
  if (prev) {
    floats = prev.floats;
    floatsStale = prev.generatedAt;
    floatsStats = { reusedFrom: floatsStale, putInsWithTakeOuts: Object.keys(floats).length };
  }
}

const problems = checkFloors({ dnr: dnrSites.length, osm: osmSites.length, gauges: gauges.length, trails: trails.features.length });
const normalsCount = Object.keys(normals).length;
// A computed set that is nearly empty is a bug and must not publish. A failed fetch with nothing
// to fall back on only leaves floats.json out, so sites, gauges and normals still publish.
if (floats && Object.keys(floats).length < 100) problems.push(`put-ins with take-outs ${Object.keys(floats).length} < 100`);
// Most Michigan flow gauges have a long record; a collapse means the statistics service failed.
if (normalsCount < Math.floor(gauges.length * 0.5)) problems.push(`gauges with normals ${normalsCount} < half of ${gauges.length}`);
const summary = summarize({ sites, hazards, gauges, trails, foldedIn, privateDropped });
const index = {
  schema: 'paddle-sites/v1',
  generatedAt: new Date().toISOString(),
  buildSeconds: Math.round((Date.now() - started) / 1000),
  osm: prior ? { stale: true, reusedFrom: prior.generatedAt } : { stale: false },
  inputs: { dnrLaunches: dnrSites.length, osmAccessPoints: osmSites.length, usgsStreamSites: locations.features.length, usgsFlowSeries: latest.features.length },
  summary: { ...summary, gaugesWithNormals: normalsCount, gaugesWithoutNormals: normalsFailed.length, floats: floatsStats },
  floats: !floats ? { available: false, error: floatsError } : floatsStale ? { available: true, stale: true, reusedFrom: floatsStale } : { available: true, stale: false, missedRivers: missedRivers.length ? missedRivers : undefined },
  floors: problems.length ? { ok: false, problems } : { ok: true },
  review: { ...reviewSample(sites, gauges), normalsMissed: normalsFailed.reduce((m, x) => { m[x.reason] = (m[x.reason] ?? 0) + 1; return m; }, {}), normalsMissedSample: normalsFailed.slice(0, 8) },
  sources: {
    usgsNormals: 'USGS Water Data statistics: observationNormals, day-of-year percentiles of approved daily mean discharge',
    dnrBoatingAccess: DNR_BAS_LAYER,
    dnrWaterTrails: DNR_WATER_TRAILS_LAYER,
    openStreetMap: 'Overpass API, Michigan area: canoe=put_in/egress, waterway=access_point, leisure=slipway, waterway=dam/weir/waterfall',
    usgs: 'USGS Water Data OGC API: monitoring-locations (stream sites) and latest-continuous discharge (00060)',
  },
  license: LICENSE,
  files: ['sites.json', 'hazards.json', 'gauges.json', 'water-trails.geojson', 'normals/<gaugeId>.json', 'normals-day/<MM-DD>.json', 'floats.json', 'float-geometry/<00-31>.json'],
};

fs.mkdirSync(outDir, { recursive: true });
const write = (f, v) => fs.writeFileSync(path.join(outDir, f), JSON.stringify(v) + '\n');
write('sites.json', { schema: 'paddle-sites/v1', generatedAt: index.generatedAt, license: LICENSE.notice, sites });
write('hazards.json', { schema: 'paddle-sites/v1', generatedAt: index.generatedAt, license: LICENSE.notice, hazards });
write('gauges.json', { schema: 'paddle-sites/v1', generatedAt: index.generatedAt, gauges });
write('water-trails.geojson', { ...trails, license: LICENSE.notice });
if (floats) write('floats.json', { schema: 'paddle-floats/v1', generatedAt: floatsStale ?? index.generatedAt, license: LICENSE.notice, maxKm: 60, floats });
// Always write all buckets: an older trace must never silently survive a data rebuild.
fs.mkdirSync(path.join(outDir, 'float-geometry'), { recursive: true });
const shards = geometryShards(geometry, geometryComputedAt);
for (const [bucket, payload] of Object.entries(shards)) {
  const file = path.join('float-geometry', bucket + '.json');
  const bytes = Buffer.byteLength(JSON.stringify(payload));
  if (bytes > 4000000) throw new Error('Float geometry bucket exceeds 4 MB: ' + bucket);
  write(file, {...payload,license:LICENSE.notice});
}
console.log('Geometry: ' + Object.keys(geometry).length + ' traced put-ins; 32 lazy buckets');
fs.mkdirSync(path.join(outDir, 'normals'), { recursive: true });
for (const [id, n] of Object.entries(normals)) write(path.join('normals', `${id}.json`), n);
fs.mkdirSync(path.join(outDir, 'normals-day'), { recursive: true });
for (const [md, day] of Object.entries(normalsByDay(normals))) write(path.join('normals-day', `${md}.json`), { schema: 'paddle-normals-day/v1', ...day });
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 2) + '\n');

const auSable = floats && Object.entries(floats).find(([id, f]) => /au sable/i.test(f.river) && f.legs.length >= 3);
const byId = new Map(sites.map((x) => [x.id, x]));
const floatSample = auSable ? { putIn: byId.get(auSable[0])?.name ?? auSable[0], river: auSable[1].river, legs: auSable[1].legs.slice(0, 6).map((l) => ({ to: byId.get(l.to)?.name ?? l.to, km: l.km, hazards: l.hazards.map((h) => `${h.kind} ${h.name ?? ''}`.trim()) })) } : null;
console.log(JSON.stringify({ floatSample }, null, 2));
console.log(JSON.stringify({ summary: index.summary, review: index.review, normalsSample: normals[gauges.find((g) => normals[g.id])?.id]?.days?.['06-15'] ?? null }, null, 2));
if (problems.length) { console.error('Floors failed:\n- ' + problems.join('\n- ')); process.exit(1); }
