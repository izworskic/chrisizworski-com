#!/usr/bin/env node
// Snorkel Today, West Hawaii: gathers the public data the page needs and writes one JSON file.
// Runs in GitHub Actions (.github/workflows/big-island-snorkel-data.yml), never on Vercel.
// Sources (all public, free to use):
//   PacIOOS SWAN Big Island regional wave model, ~500 m grid ("may be used and redistributed for free")
//   NWS Honolulu Surf Zone Forecast (SRF), active alerts and hourly point forecasts (public domain)
//   NOAA CO-OPS tide predictions (public domain)
// A source that fails is recorded as failed; the page then makes its call without it and says so.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../../public/national-tools/big-island-snorkel/engine.js');

const UA = 'chrisizworski.com snorkel-today (github.com/izworskic/chrisizworski-com)';
const URLS = {
  srfList: 'https://api.weather.gov/products/types/SRF/locations/HFO',
  alerts: 'https://api.weather.gov/alerts/active?area=HI',
  points: (la, lo) => `https://api.weather.gov/points/${la.toFixed(4)},${lo.toFixed(4)}`,
  swan: 'http://pae-paha.pacioos.hawaii.edu/thredds/ncss/grid/swan_bigi/SWAN_Big_Island_Regional_Wave_Model_best.ncd',
  tideStations: 'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions',
  tides: 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter'
};
const DAYS = 5;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, { ms = 20000, tries = 3, json = true, ua = true } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const res = await fetch(url, { signal: ctl.signal, headers: { ...(ua ? { 'User-Agent': UA } : {}), Accept: json ? 'application/geo+json, application/json' : '*/*' } });
      if (!res.ok) throw new Error(`${new URL(url).host} HTTP ${res.status}`);
      return json ? await res.json() : await res.text();
    } catch (e) { last = e; await sleep(1500 * (i + 1)); } finally { clearTimeout(t); }
  }
  throw last;
}
async function guard(label, fn, status) {
  try { const v = await fn(); status[label] = { ok: true }; return v; } catch (e) { status[label] = { ok: false, error: String(e?.message || e).slice(0, 200) }; return null; }
}

// ---- NWS surf forecast (the Hawaii SRF text table) ----
export function expandUgc(line) {
  const body = String(line).trim().replace(/-\d{6}-?$/, '');
  const out = [];
  let prefix = '';
  for (const part of body.split('-')) {
    const m = /^([A-Z]{2}Z)?(\d{3})(?:>(\d{3}))?$/.exec(part);
    if (!m) continue;
    if (m[1]) prefix = m[1];
    const a = Number(m[2]), b = m[3] ? Number(m[3]) : a;
    for (let n = a; n <= b; n++) out.push(`${prefix}${String(n).padStart(3, '0')}`);
  }
  return out;
}
function feetRange(cell) {
  const s = String(cell).trim();
  const m = /^(\d+)\s*(?:-|to)\s*(\d+)$/.exec(s);
  if (m) return [Number(m[1]), Number(m[2])];
  const one = /^(\d+)$/.exec(s);
  return one ? [Number(one[1]), Number(one[1])] : null;
}
export function parseSrf(text) {
  const blocks = [];
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^[A-Z]{2}Z\d{3}[->\d]*-\d{6}-?$/.test(lines[i].trim())) continue;
    const zones = expandUgc(lines[i]);
    let end = i + 1;
    while (end < lines.length && !/^\$\$/.test(lines[end].trim())) end++;
    const seg = lines.slice(i, end);
    const hdr = seg.findIndex((l) => /^\s*Shores\s+Surf/.test(l));
    if (hdr < 2) continue;
    let di = hdr - 1;
    while (di > 0 && (!seg[di].trim() || /^_+$/.test(seg[di].trim()))) di--;
    const days = seg[di].trim().split(/\s{2,}/).filter(Boolean);
    const periods = (seg[hdr + 1] || '').trim().split(/\s+/);
    const rows = {};
    for (const l of seg.slice(hdr + 1)) {
      const m = /^(North|East|South|West) Facing\s+(.*)$/.exec(l.trim());
      if (!m) { if (/^\./.test(l.trim())) break; continue; }
      const cells = m[2].trim().split(/\s{2,}/).map(feetRange);
      if (cells.length === 4) rows[m[1]] = cells;
    }
    blocks.push({ zones, days, periods, rows });
  }
  return blocks;
}
const weekday = (ymd) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(new Date(`${ymd}T12:00:00Z`)).toLowerCase();
/** Daytime surf range by HST date for one zone and facing. Overnight columns are dropped. */
export function srfDays(blocks, zone, facing, issuedMs) {
  const block = blocks.find((b) => b.zones.includes(zone) && b.rows[facing]);
  if (!block || block.days.length !== 2 || block.periods.length !== 4) return null;
  const labels = block.days.map((s) => s.trim().toLowerCase());
  const issue = E.hstYmd(issuedMs);
  const tonight = labels[0] === 'tonight';
  let first = tonight ? issue : /^(today|this afternoon|rest of today)$/.test(labels[0]) ? issue : [issue, E.addDays(issue, 1)].find((d) => weekday(d) === labels[0] || (labels[0] === 'tomorrow' && d !== issue));
  if (!first) return null;
  const second = E.addDays(first, 1);
  if (block.periods.join(' ') !== (tonight ? 'PM AM AM PM' : 'AM PM AM PM')) return null;
  const cells = block.rows[facing];
  const out = {};
  const add = (i, ymd) => {
    const pair = cells.slice(i, i + 2);
    if (pair.length !== 2 || !pair.every((p) => Array.isArray(p) && p[1] >= p[0])) return;
    out[ymd] = { lowFt: Math.min(pair[0][0], pair[1][0]), highFt: Math.max(pair[0][1], pair[1][1]) };
  };
  if (!tonight) add(0, first);
  add(2, second);
  return Object.keys(out).length ? out : null;
}
async function fetchSrf() {
  const list = await get(URLS.srfList);
  const item = (list['@graph'] || [])[0];
  if (!item) throw new Error('no SRF product listed');
  const prod = await get(item['@id']);
  const issuedMs = Date.parse(prod.issuanceTime);
  if (!Number.isFinite(issuedMs) || Date.now() - issuedMs > 36 * 3600000) throw new Error('SRF older than 36 hours');
  return { issuedMs, blocks: parseSrf(prod.productText) };
}

// ---- NWS alerts ----
async function fetchAlerts() {
  const j = await get(URLS.alerts);
  return (j.features || []).map((f) => f.properties || {}).filter((p) => /surf|hazard|rip|coastal|tsunami|flood/i.test(p.event || ''))
    .map((p) => ({ event: p.event, headline: p.headline, ugc: p.geocode?.UGC || [], onset: p.onset, effective: p.effective, ends: p.ends, expires: p.expires }));
}

// ---- NWS hourly wind ----
async function fetchWind(spot, gridCache) {
  const pt = await get(URLS.points(spot.lat, spot.lon));
  const url = pt?.properties?.forecastHourly;
  if (!url) throw new Error('no hourly forecast for point');
  if (!gridCache.has(url)) gridCache.set(url, get(url));
  const j = await gridCache.get(url);
  return (j.properties?.periods || []).map((p) => [Date.parse(p.startTime), E.parseNwsMph(p.windSpeed), E.compassDeg(p.windDirection)])
    .filter((r) => Number.isFinite(r[0]) && Number.isFinite(r[1]));
}

// ---- PacIOOS SWAN ----
export function parseSwanCsv(txt) {
  const lines = String(txt).trim().split('\n');
  if (lines.length < 2) return [];
  const head = lines[0].split(',');
  const col = (p) => head.findIndex((h) => h.startsWith(p));
  const ih = col('shgt'), ip = col('pper'), id = col('pdir');
  if (ih < 0) return [];
  const num = (v) => (String(v ?? '').trim() === '' ? NaN : Number(v));
  return lines.slice(1).map((l) => { const c = l.split(','); return [Date.parse(c[0]), num(c[ih]), ip >= 0 ? num(c[ip]) : NaN, id >= 0 ? num(c[id]) : NaN]; })
    .filter((r) => Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[1] >= 0);
}
/** Seaward points to try: the spot's chosen sea point, then further out along its facing. */
export function seawardPoints(spot) {
  const out = [spot.sea];
  const rad = (spot.faces * Math.PI) / 180;
  for (const km of [0.6, 1.2, 2]) {
    const dLat = (km / 111) * Math.cos(rad);
    const dLon = (km / (111 * Math.cos((spot.sea[0] * Math.PI) / 180))) * Math.sin(rad);
    out.push([+(spot.sea[0] + dLat).toFixed(4), +(spot.sea[1] + dLon).toFixed(4)]);
  }
  return out;
}
async function fetchSwan(spot, startMs, endMs, deadline) {
  const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
  // The server either answers in a few seconds or stalls and returns 503; a retry then usually
  // works. A point on land answers with no rows, and then the next point further out is tried.
  for (const [la, lo] of seawardPoints(spot)) {
    const q = new URLSearchParams();
    for (const v of ['shgt', 'pper', 'pdir']) q.append('var', v);
    q.set('latitude', la); q.set('longitude', lo); q.set('time_start', iso(startMs)); q.set('time_end', iso(endMs)); q.set('accept', 'csv');
    if (Date.now() > deadline) throw new Error('wave model time budget used up');
    const rows = parseSwanCsv(await get(`${URLS.swan}?${q}`, { ms: 15000, tries: 3, json: false, ua: false }));
    if (rows.length >= 24) return { point: [la, lo], rows };
  }
  throw new Error('no ocean model cell near this spot');
}

// ---- NOAA tides ----
function km(a, b) { const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos(((a[0] + b[0]) / 2) * r), y = (b[0] - a[0]) * r; return Math.sqrt(x * x + y * y) * 6371; }
async function tideStations() {
  const j = await get(URLS.tideStations);
  return (j.stations || []).filter((s) => s.state === 'HI').map((s) => ({ id: s.id, name: s.name, at: [Number(s.lat), Number(s.lng)] })).filter((s) => Number.isFinite(s.at[0]));
}
async function fetchTides(id, startYmd) {
  const q = new URLSearchParams({ product: 'predictions', application: 'chrisizworski_snorkel', begin_date: startYmd.replace(/-/g, ''), range: String(24 * (DAYS + 1)), datum: 'MLLW', station: id, time_zone: 'gmt', units: 'english', interval: 'hilo', format: 'json' });
  const j = await get(`${URLS.tides}?${q}`);
  if (!Array.isArray(j.predictions)) throw new Error(j.error?.message || 'no tide predictions');
  return j.predictions.map((p) => [Date.parse(`${p.t.replace(' ', 'T')}:00Z`), Number(p.v), p.type]).filter((r) => Number.isFinite(r[0]));
}

export async function build(now = Date.now()) {
  const status = {};
  const startMs = now - 2 * 3600000, endMs = now + (DAYS + 1) * 86400000;
  const gridCache = new Map();
  const [srf, alerts, stations] = await Promise.all([guard('srf', fetchSrf, status), guard('alerts', fetchAlerts, status), guard('tideStations', tideStations, status)]);
  const spots = {};
  const swanDeadline = Date.now() + 6 * 60000; // whole-run budget for the wave model
  for (const s of E.SPOTS) {
    const st = {};
    const swan = await guard('swan', () => fetchSwan(s, startMs, endMs, swanDeadline), st);
    const wind = await guard('wind', () => fetchWind(s, gridCache), st);
    const station = stations ? stations.map((x) => ({ ...x, d: km([s.lat, s.lon], x.at) })).sort((a, b) => a.d - b.d)[0] : null;
    spots[s.id] = {
      swanPoint: swan?.point || null, swan: swan?.rows || null, wind: wind || null,
      srf: srf ? srfDays(srf.blocks, s.zone, s.nwsFacing, srf.issuedMs) : null,
      tideStation: station && station.d < 40 ? { id: station.id, name: station.name, km: Math.round(station.d) } : null,
      status: st
    };
  }
  const tides = {};
  const ids = [...new Set(Object.values(spots).map((x) => x.tideStation?.id).filter(Boolean))];
  const tideStatus = {};
  for (const id of ids) tides[id] = await guard(id, () => fetchTides(id, E.hstYmd(now)), tideStatus);
  const count = (k) => Object.values(spots).filter((x) => x.status[k]?.ok).length;
  return {
    generatedAt: new Date(now).toISOString(),
    srfIssued: srf ? new Date(srf.issuedMs).toISOString() : null,
    sources: {
      swan: { ok: count('swan') > 0, spots: count('swan'), of: E.SPOTS.length },
      wind: { ok: count('wind') > 0, spots: count('wind'), of: E.SPOTS.length },
      srf: status.srf, alerts: status.alerts,
      tides: { ok: ids.length > 0 && ids.every((id) => tideStatus[id]?.ok), stations: ids.length, detail: tideStatus }
    },
    alerts: alerts || null,
    spots, tides
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const outIdx = process.argv.indexOf('--out');
  const out = outIdx > 0 ? process.argv[outIdx + 1] : 'snorkel-out';
  const data = await build();
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'west-hawaii.json'), JSON.stringify(data));
  const s = data.sources;
  console.log(JSON.stringify({ generatedAt: data.generatedAt, srfIssued: data.srfIssued, swan: s.swan, wind: s.wind, srf: s.srf, alerts: s.alerts, tides: { ok: s.tides.ok, stations: s.tides.stations } }));
  for (const a of data.alerts || []) console.log('alert', a.event, (a.ugc || []).join(' '));
  for (const [id, x] of Object.entries(data.spots)) {
    const peaks = {};
    for (const [ms, hs] of x.swan || []) { const h = E.hstHour(ms); if (h < 7 || h > 16) continue; const d = E.hstYmd(ms); peaks[d] = Math.max(peaks[d] || 0, +(hs * 3.28084).toFixed(1)); }
    console.log(id, 'daytime peak ft', JSON.stringify(peaks), 'srf', JSON.stringify(x.srf));
  }
  for (const [id, x] of Object.entries(data.spots)) console.log(id, 'swanPoint', JSON.stringify(x.swanPoint), 'swanRows', x.swan?.length ?? 0, 'wind', x.wind?.length ?? 0, 'srfDays', x.srf ? Object.keys(x.srf).length : 0, 'tide', x.tideStation ? `${x.tideStation.id} ${x.tideStation.name} ${x.tideStation.km}km` : 'none', JSON.stringify(x.status));
  // Fail the run only when nothing useful came back, so a partial day still publishes.
  if (!s.swan.ok && !s.srf?.ok) process.exit(1);
}
