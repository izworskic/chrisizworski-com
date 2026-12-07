'use strict';

// Michigan Snow Totals ?view=outlook: the two-week snow outlook from the ECMWF
// 15-day ensemble. A GitHub Action (.github/workflows/ecmwf-snow-outlook.yml)
// publishes a ~4 KB file as a release asset twice a day from November to April;
// this reads it at most once per warm instance every CACHE_MS. No new function,
// no commit, no Vercel build. ECMWF open data is CC BY 4.0; the credit travels
// with every response. Outlook numbers are model forecasts, never reports.

const zlib = require('node:zlib');
const O = require('../public/assets/snow-outlook-core.js');

const DEFAULT_URL = 'https://github.com/izworskic/chrisizworski-com/releases/download/ecmwf-snow-outlook/michigan-snow-outlook.json.gz';
const CACHE_MS = 20 * 60 * 1000;
const MISS_CACHE_MS = 10 * 60 * 1000;
let cache = null;

function dataUrl() { return process.env.SNOW_OUTLOOK_URL || DEFAULT_URL; }

function parse(buffer) {
  const bytes = Buffer.from(buffer);
  const text = bytes[0] === 0x1f && bytes[1] === 0x8b ? zlib.gunzipSync(bytes).toString('utf8') : bytes.toString('utf8');
  const payload = JSON.parse(text);
  const grid = O.decodePayload(payload); // validates
  return { payload, grid };
}

async function load({ fetchImpl = fetch, nowMs = Date.now(), timeoutMs = 4000 } = {}) {
  if (String(process.env.SNOW_OUTLOOK_URL || '').toLowerCase() === 'off') return null; // kill switch
  if (cache && nowMs - cache.at < (cache.value ? CACHE_MS : MISS_CACHE_MS)) return cache.value;
  try {
    const res = await fetchImpl(dataUrl(), { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
    if (res.status === 404) { cache = { at: nowMs, value: null }; return null; }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const value = parse(await res.arrayBuffer());
    cache = { at: nowMs, value };
    return value;
  } catch (err) {
    if (cache && cache.value && nowMs - cache.at < 6 * 3600e3) return cache.value; // last good file for a while
    cache = { at: nowMs, value: null };
    throw err;
  }
}

// Response body for the page. stations: [{id, name, region, lat, lon}].
function view(loaded, stations, nowMs) {
  const base = { ok: true, generatedAt: new Date(nowMs).toISOString(), kind: 'forecast' };
  if (!loaded) return { ...base, available: false, reason: 'not_published' };
  const { payload, grid } = loaded;
  // A run dated in the future is as unusable as a stale one: never show it as the current outlook.
  const age = O.runAge(payload.run, nowMs);
  if (age !== 'ok') return { ...base, available: false, reason: age, run: payload.run };
  const rows = stations.map(s => {
    const o = O.at(grid, s.lat, s.lon);
    return o ? { id: s.id, name: s.name, region: s.region, lat: s.lat, lon: s.lon, d7: o.d7, d15: o.d15, gridMiles: o.point.miles } : null;
  }).filter(Boolean);
  return {
    ...base,
    available: true,
    run: payload.run,
    members: payload.members,
    snowRatio: payload.snow_ratio,
    windows: payload.windows,
    cap: payload.encoding.max,
    stations: rows,
    // Encoded grid so the page can answer any town with the same lookup.
    outlook: { schema: payload.schema, status: payload.status, windows: payload.windows, grid: payload.grid, encoding: payload.encoding, fields: payload.fields },
    attribution: payload.attribution,
    license: payload.license,
    licenseUrl: payload.license_url,
    source: 'ECMWF open data, IFS 15-day ensemble (50 runs)',
    notes: {
      outlook: 'A model forecast, not a report. Each count is how many of the 50 ECMWF ensemble runs bring that much new snow to the nearest land grid point (about 15 miles across) by the date shown. Snowfall is converted from water at 10 inches of snow per inch of water; lake-effect snow is often fluffier, so real totals can run higher. Forecasts 8 to 15 days out often change a lot.',
    },
  };
}

function _reset() { cache = null; }

module.exports = { load, view, parse, DEFAULT_URL, _reset };
