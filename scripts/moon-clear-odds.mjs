#!/usr/bin/env node
// Moon clear-sky odds: how often the full moon has been visible on the evening it rises,
// by month, at U.S. airport weather stations. Built from NOAA Integrated Surface Database
// hourly observations on the AWS Open Data registry (noaa-isd-pds), read without an account.
//
// Run by hand only (never from CI, cron or a function). It downloads about 0.7 MB per
// station per year and writes a small static file:
//   node scripts/moon-clear-odds.mjs [--from 2005] [--to 2024] [--stations KMBS,KDTW] [--out path]
//   then: node scripts/moon-clear-odds.mjs --merge-intl   (adds international airports a neighbor beat)
//
// Method (docs/tool-briefs/moon-tonight-20261214.md):
// - Full moon instants from Astronomy Engine; for each, the evening before, of and after
//   (the moon is at least about 96 percent lit on all three).
// - The five whole hours after moonrise at the station.
// - Each hour's sky from routine METAR reports (FM-15): the highest GD sky-cover summation
//   code, else GF1 total coverage, else an unlimited ceiling (22000) counts as clear.
// - "Seen": at least one hour with scattered cloud or less. "Mostly clear": at least half.
// Automated stations report cloud only below 12,000 feet; the page says so.
import {createRequire} from 'node:module';
import {gunzipSync} from 'node:zlib';
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const require = createRequire(import.meta.url);
const A = require('../public/assets/vendor/astronomy-engine-2.1.19.min.js');
const S3 = 'https://noaa-isd-pds.s3.amazonaws.com';
const HOUR = 3600000;

// METAR coverage codes: 0 clear, 1 few, 2 scattered, 3 broken, 4 overcast, 5 obscured, 6 partly obscured.
export function coverageFromLine(line) {
  if (line.slice(41, 46) !== 'FM-15') return null;
  const add = line.indexOf('ADD', 105);
  let codes = [];
  if (add >= 0) {
    let end = line.length;
    for (const tag of ['REM', 'EQD', 'QNN']) { const k = line.indexOf(tag, add); if (k >= 0 && k < end) end = k; }
    const seg = line.slice(add, end);
    const gd = seg.matchAll(/GD[1-6]([0-6])\d\d\d[+-]\d{5}/g);
    for (const m of gd) { const c = Number(m[1]); codes.push(c === 6 ? 3 : c); }
    if (!codes.length) {
      const gf = /GF1(\d\d)\d\d\d/.exec(seg);
      if (gf && gf[1] !== '99') { const o = Number(gf[1]); codes = [o === 0 ? 0 : o <= 2 ? 1 : o <= 4 ? 2 : o <= 7 ? 3 : o === 8 ? 4 : 5]; }
    }
  }
  if (!codes.length && line.slice(70, 75) === '22000') codes = [0];
  if (!codes.length) return null;
  return Math.max(...codes);
}

export function hourKey(line) {
  const y = +line.slice(15, 19), mo = +line.slice(19, 21), d = +line.slice(21, 23), h = +line.slice(23, 25);
  return Date.UTC(y, mo - 1, d, h);
}

export function parseIsd(text, into = new Map()) {
  for (const line of text.split('\n')) {
    if (line.length < 105) continue;
    const c = coverageFromLine(line);
    if (c == null) continue;
    const k = hourKey(line);
    const prev = into.get(k);
    into.set(k, prev == null ? c : Math.max(prev, c));
  }
  return into;
}

// Full moon evenings from..to (UTC years), with the five-hour windows after each moonrise.
export function fullMoonWindows(lat, lon, fromYear, toYear) {
  const obs = new A.Observer(lat, lon, 0);
  const offsetMs = Math.round(lon / 15) * HOUR; // standard-time month for the full moon
  const out = [];
  let t = A.MakeTime(new Date(Date.UTC(fromYear, 0, 1)));
  const stop = Date.UTC(toYear + 1, 0, 1);
  for (;;) {
    const fm = A.SearchMoonPhase(180, t, 40);
    if (!fm || fm.date.getTime() >= stop) break;
    const month = new Date(fm.date.getTime() + offsetMs).getUTCMonth() + 1;
    for (const off of [-1, 0, 1]) {
      const rise = A.SearchRiseSet(A.Body.Moon, obs, +1, fm.AddDays(-0.75 + off), 1.5);
      if (!rise) continue;
      const r = Math.floor(rise.date.getTime() / HOUR) * HOUR;
      out.push({month, hours: [1, 2, 3, 4, 5].map((h) => r + h * HOUR)});
    }
    t = fm.AddDays(5);
  }
  return out;
}

export function oddsFor(windows, cov) {
  const seen = Array(12).fill(0), mostly = Array(12).fill(0), n = Array(12).fill(0);
  for (const w of windows) {
    const vals = w.hours.map((h) => cov.get(h)).filter((v) => v != null);
    if (vals.length < 3) continue;
    const clear = vals.filter((v) => v <= 2).length;
    const i = w.month - 1;
    n[i] += 1;
    if (clear >= 1) seen[i] += 1;
    if (clear >= vals.length / 2) mostly[i] += 1;
  }
  const pct = (a) => a.map((v, i) => (n[i] ? Math.round((100 * v) / n[i]) : null));
  return {seen: pct(seen), mostly: pct(mostly), n};
}

function parseCsvLine(line) { return line.split('","').map((s) => s.replace(/^"|"$/g, '')); }

// Long-running U.S. airport stations: ICAO K, P (Alaska, Hawaii) with a WBAN number.
// Michigan and the other Great Lakes states keep one station per half degree; elsewhere one per degree.
// With intl, every qualifying international airport is kept (no cell thinning), to add the
// big-city airports a longer-running neighbor beat in its cell.
export function pickStations(historyCsv, fromYear, toYear, only, intl) {
  const GL = new Set(['MI', 'OH', 'IN', 'IL', 'WI', 'MN', 'NY', 'PA']);
  const rows = historyCsv.split('\n').slice(1).map(parseCsvLine).filter((r) => r.length >= 11);
  const cand = rows.filter((r) => {
    const [usaf, wban, , ctry, st, icao, lat, lon, , begin, end] = r;
    if (only) return only.has(icao);
    return ctry === 'US' && st && /^[KP][A-Z0-9]{3}$/.test(icao) && wban !== '99999' && usaf !== '999999' &&
      +begin <= fromYear * 10000 + 101 && +end >= toYear * 10000 + 1201 && lat && lon;
  });
  const cells = new Map();
  for (const r of cand) {
    const lat = +r[6], lon = +r[7], step = GL.has(r[4]) ? 0.5 : 1;
    if (intl && !/\bINT(ERNATIONA)?L\b/.test(r[2])) continue;
    const key = only || intl ? r[5] : `${Math.floor(lat / step)}:${Math.floor(lon / step)}:${step}`;
    const span = +r[10] - +r[9];
    const prev = cells.get(key);
    if (!prev || span > prev.span) cells.set(key, {usaf: r[0], wban: r[1], name: r[2], state: r[4], icao: r[5], lat, lon, span});
  }
  return [...cells.values()];
}

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i === tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
  return null;
}

async function pool(items, n, fn) {
  let i = 0;
  const run = async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } };
  await Promise.all(Array.from({length: n}, run));
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name, dflt) => { const k = args.indexOf(name); return k >= 0 ? args[k + 1] : dflt; };
  const from = +opt('--from', 2005), to = +opt('--to', 2024);
  const only = opt('--stations') ? new Set(opt('--stations').split(',')) : null;
  const outPath = opt('--out', 'public/data/moon-clear-odds.json');
  const hist = (await get(`${S3}/isd-history.csv`)).toString('utf8');
  const merge = args.includes('--merge-intl');
  const prior = merge ? JSON.parse(readFileSync(outPath, 'utf8')) : null;
  const have = new Set(prior ? prior.stations.map((x) => x[0]) : []);
  const stations = pickStations(hist, from, to, only, merge).filter((x) => !have.has(x.icao));
  process.stderr.write(`${stations.length} stations, ${from} to ${to}\n`);
  const results = [];
  let done = 0;
  await pool(stations, 6, async (s) => {
    const cov = new Map();
    for (let y = from; y <= to; y++) {
      const buf = await get(`${S3}/data/${y}/${s.usaf}-${s.wban}-${y}.gz`).catch(() => null);
      if (buf) parseIsd(gunzipSync(buf).toString('latin1'), cov);
    }
    const o = oddsFor(fullMoonWindows(s.lat, s.lon, from, to), cov);
    const nights = o.n.reduce((a, b) => a + b, 0);
    if (nights >= 12 * 15 && o.n.every((v) => v >= 15)) {
      results.push([s.icao, titleCase(s.name), s.state, +s.lat.toFixed(3), +s.lon.toFixed(3), o.seen, o.mostly, nights]);
    }
    done += 1;
    if (done % 25 === 0) process.stderr.write(`${done}/${stations.length}\n`);
  });
  if (prior) results.push(...prior.stations);
  results.sort((a, b) => a[0].localeCompare(b[0]));
  const doc = {
    method: 'Share of full moon evenings (the night before, of and after each full moon) with at least one of the five hours after moonrise at scattered cloud or less ("seen") and with at least half of them ("mostly"), by the full moon\'s month. Clouds below 12,000 feet from automated airport reports.',
    source: 'Computed from NOAA Integrated Surface Database hourly observations (noaa-isd-pds on the AWS Open Data registry). Not unaltered NOAA data.',
    years: [from, to],
    built: new Date().toISOString().slice(0, 10),
    fields: ['icao', 'name', 'state', 'lat', 'lon', 'seenPctByMonth', 'mostlyClearPctByMonth', 'nights'],
    stations: results,
  };
  writeFileSync(outPath, JSON.stringify(doc) + '\n');
  process.stderr.write(`wrote ${results.length} stations to ${outPath}\n`);
}

function titleCase(s) {
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\bIntl\b/g, 'International').replace(/\b(Ap|Arpt|Apt)\b/g, 'Airport').replace(/\bRgnl\b/g, 'Regional')
    .replace(/\b(Fld|Fd)\b/g, 'Field').replace(/\bCo\b/g, 'County').replace(/\bFt\b/g, 'Fort').replace(/\bMc ([A-Z])/g, 'Mc$1')
    .replace(/\bMc([a-z]{3,})/g, (m, c) => 'Mc' + c[0].toUpperCase() + c.slice(1))
    .replace(/\b(?!Fld\b)([A-Z][b-df-hj-np-tv-xz]{2})\b/g, (w) => w.toUpperCase()); // MBS, AFB, JFK
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e); process.exit(1); });
