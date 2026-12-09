import { AIRPORT_COORDS } from './airport-coords.mjs';

// NOAA/NWS Weather Prediction Center probabilistic Winter Storm Severity Index (WSSI-P).
// Each feature is a probability contour (5% to 95%) of reaching at least one impact
// level during a rolling 24-hour window. Windows step every 6 hours from the run's
// init time out to forecast hour 168 (window starts init+0h to init+144h).
// It is a NOAA planning product, not a warning and not a flight delay probability.
export const WSSI_P = 'https://mapservices.weather.noaa.gov/vector/rest/services/outlooks/wpc_wssi_p/MapServer';
export const WSSI_P_PAGE = 'https://www.wpc.ncep.noaa.gov/wwd/wssi/prob_wssi.php';
// Layer ids from the MapServer directory: 10 overall winter weather area (lowest level,
// widest footprint, used only to read the current run time), 2 overall moderate, 3 overall major.
export const LAYERS = { run: 10, moderate: 2, major: 3 };
const HOUR = 3600000;
const LAST_WINDOW_START_HOURS = 144;
const MAX_RUN_AGE_HOURS = 36;
// NOAA's map service answers slowly at times; a short limit read as an outage.
const TIMEOUT_MS = 8000;
const HEADERS = { Accept: 'application/json', 'User-Agent': 'chrisizworski.com/holiday-travel (winter storm odds)' };

export function isSupportedCode(code) {
  return typeof code === 'string' && Object.hasOwn(AIRPORT_COORDS, code);
}

// "?view=storm&codes=LGA,ORD" -> ['LGA','ORD']. Up to three codes, already sorted and
// unique, all known airports; anything else returns null so the API can reject it.
const STORM_QUERY = /^\?view=storm&codes=([A-Z]{3}(?:,[A-Z]{3}){0,2})$/;
export function stormCodes(search) {
  // Some clients send the comma percent-encoded; both spellings name the same route.
  const m = STORM_QUERY.exec(typeof search === 'string' ? search.replace(/%2C/gi, ',') : '');
  if (!m) return null;
  const codes = m[1].split(',');
  const canonical = [...new Set(codes)].sort();
  if (canonical.join(',') !== codes.join(',') || !codes.every(isSupportedCode)) return null;
  return codes;
}

// "12Z 2026/12/09" -> 2026-12-09T12:00:00.000Z
export function parseRunTime(value) {
  const m = /^(\d{2})Z (\d{4})\/(\d{2})\/(\d{2})$/.exec(typeof value === 'string' ? value.trim() : '');
  if (!m || Number(m[1]) > 23) return null;
  const t = Date.UTC(Number(m[2]), Number(m[3]) - 1, Number(m[4]), Number(m[1]));
  return Number.isFinite(t) && new Date(t).getUTCDate() === Number(m[4]) ? t : null;
}

export function queryUrl(layer, params) {
  const q = new URLSearchParams({ ...params, returnGeometry: 'false', f: 'json' });
  return WSSI_P + '/' + layer + '/query?' + q.toString();
}

// The newest record's run time. One row, newest file first: cheaper than a distinct scan.
export function runQuery() {
  return queryUrl(LAYERS.run, { where: '1=1', outFields: 'inittime', orderByFields: 'idp_filedate DESC', resultRecordCount: '1' });
}

export function pointQuery(layer, lat, lon) {
  return queryUrl(layer, {
    geometry: lon + ',' + lat, geometryType: 'esriGeometryPoint', inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects', outFields: 'prob,inittime,validstartdatetime'
  });
}

async function getJson(url, fetcher, { partial = false } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(url, { headers: HEADERS, signal: controller.signal });
    if (!response.ok) throw new Error('WSSI_HTTP_' + response.status);
    const body = await response.json();
    // ArcGIS reports query errors inside a 200 response.
    // A cut-off point query could hide a contour, so it fails; the one-row run query is cut off by design.
    if (!body || typeof body !== 'object' || body.error || !Array.isArray(body.features) || (body.exceededTransferLimit && !partial)) {
      throw new Error('WSSI_SCHEMA');
    }
    return body;
  } finally { clearTimeout(timer); }
}

// Newest parseable run time across one or more responses. Null when NOAA lists none.
export function latestRun(...bodies) {
  const times = bodies.filter(Boolean).flatMap((b) => b.features.map((f) => parseRunTime(f?.attributes?.inittime))).filter(Number.isFinite);
  return times.length ? Math.max(...times) : null;
}

// Keep only well-formed contours from the same run. Anything malformed fails the airport.
// Contours that all belong to another run mean this layer has not caught up with the run
// yet; dropping them would read as "under 5%", so the airport fails instead.
export function contours(body, run) {
  const all = body.features.map((f) => {
    const a = f?.attributes || {};
    const prob = Number(a.prob), start = Number(a.validstartdatetime);
    if (!Number.isFinite(prob) || prob < 0 || prob > 100 || !Number.isFinite(start)) throw new Error('WSSI_SCHEMA');
    return { prob, start, run: parseRunTime(a.inittime) };
  });
  const same = all.filter((c) => c.run === run);
  if (all.length && !same.length) throw new Error('WSSI_RUN_MISMATCH');
  return same;
}

const isoDate = (t) => new Date(t).toISOString().slice(0, 10);

// The 24-hour window that best matches a lower-48 calendar day: the one starting at
// 06Z (midnight Central, 1 AM Eastern, 11 PM Mountain and 10 PM Pacific the night before).
// Near the start of a run the nearest available window is used when it shares at least
// 12 hours with that span; otherwise the day is outside the run.
export function windowFor(date, run) {
  const target = Date.parse(date + 'T06:00:00Z');
  if (!Number.isFinite(target) || !Number.isFinite(run)) return null;
  let best = null;
  for (let h = 0; h <= LAST_WINDOW_START_HOURS; h += 6) {
    const start = run + h * HOUR;
    const gap = Math.abs(start - target);
    if (gap <= 12 * HOUR && (!best || gap < Math.abs(best - target))) best = start;
  }
  return best;
}

export function coveredDates(run) {
  const dates = [];
  for (let t = run - 24 * HOUR; t <= run + (LAST_WINDOW_START_HOURS + 24) * HOUR; t += 24 * HOUR) {
    const date = isoDate(t);
    if (windowFor(date, run) !== null && !dates.includes(date)) dates.push(date);
  }
  return dates;
}

export function summarizeDays(moderate, major, run) {
  const maxAt = (list, start) => list.filter((c) => c.start === start).reduce((m, c) => Math.max(m, c.prob), 0);
  return coveredDates(run).map((date) => {
    const start = windowFor(date, run);
    return {
      date,
      windowStart: new Date(start).toISOString(),
      windowEnd: new Date(start + 24 * HOUR).toISOString(),
      // 0 means NOAA drew no contour here: under 5%, its lowest contour.
      moderate: maxAt(moderate, start),
      major: maxAt(major, start)
    };
  });
}

export async function collectStormOdds(codes, now = new Date(), fetcher = fetch) {
  const checkedAt = new Date(now).toISOString();
  const base = { source: 'NOAA/NWS Weather Prediction Center', product: 'Probabilistic Winter Storm Severity Index',
    sourceUrl: WSSI_P_PAGE, checkedAt };
  // The run lookup and the point queries go out together. The run time is the newest seen
  // in any of them, so a slow run lookup alone does not blank odds the points already carry.
  const runReq = getJson(runQuery(), fetcher, { partial: true }).catch(() => null);
  const points = await Promise.all(codes.map(async (code) => {
    const [lat, lon, conus] = AIRPORT_COORDS[code];
    if (!conus) return { code, conus: false };
    try {
      const [mod, maj] = await Promise.all([
        getJson(pointQuery(LAYERS.moderate, lat, lon), fetcher),
        getJson(pointQuery(LAYERS.major, lat, lon), fetcher)
      ]);
      return { code, conus: true, mod, maj };
    } catch { return { code, conus: true, failed: true }; }
  }));
  const run = latestRun(await runReq, ...points.flatMap((p) => [p.mod, p.maj]));
  if (!Number.isFinite(run)) return { ...base, status: 'unavailable', reason: 'RUN_UNAVAILABLE', airports: [] };
  const issuedAt = new Date(run).toISOString();
  if (+now - run > MAX_RUN_AGE_HOURS * HOUR || run - +now > 6 * HOUR) {
    return { ...base, status: 'stale', issuedAt, airports: [] };
  }
  const airports = points.map((p) => {
    if (!p.conus) return { code: p.code, coverage: false, days: [], errors: [] };
    if (p.failed) return { code: p.code, coverage: true, days: [], errors: ['WSSI_AIRPORT_UNAVAILABLE'] };
    try {
      return { code: p.code, coverage: true, days: summarizeDays(contours(p.mod, run), contours(p.maj, run), run), errors: [] };
    } catch { return { code: p.code, coverage: true, days: [], errors: ['WSSI_AIRPORT_UNAVAILABLE'] }; }
  });
  return { ...base, status: 'available', issuedAt, airports };
}
