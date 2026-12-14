#!/usr/bin/env node
// Google Trends demand check: estimated U.S. searches per day for candidate
// queries, before a tool is built. The owner's value function is big, repeated
// searches: 10,000 or more a day. Autocomplete only shows phrasings; this shows
// size.
//
// How: Google Trends gives relative interest (0 to 100) within one request.
// Anchors with published monthly volumes (benchmarks/trends-anchors.json) turn
// the index into searches, and a ladder of smaller bridge terms, each calibrated
// against the one above it in the same run, keeps small terms measurable.
// Results are estimates (typically within about 30 percent of published
// third-party figures); treat them as order of magnitude.
//
// Usage:
//   node scripts/trends-demand.mjs "connections hint" "trout stocking" [--geo US] [--time "today 12-m"] [--json]
//   npm run demand:trends -- "term one" "term two"
//
// Network: trends.google.com only, a few requests per term, paced. Run it in an
// agent or owner session; never in CI, a cron or a Vercel function.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {stripXssi, scaleFromAnchors, chainVolume, estimate, nextMove, verdict, meanOf, PRECISE_INDEX} from './lib/trends-calibration.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'benchmarks/trends-anchors.json'), 'utf8'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const BASE = 'https://trends.google.com/trends';
const PACE_MS = 1600;

const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const geo = flag('--geo', config.geo);
const time = flag('--time', config.window);
const asJson = args.includes('--json');
const terms = args.filter((a, i) => !a.startsWith('--') && !['--geo', '--time'].includes(args[i - 1]));
if (!terms.length) {
  console.error('Usage: node scripts/trends-demand.mjs "term one" "term two" [--geo US] [--time "today 12-m"] [--json]');
  process.exit(2);
}

let cookie = '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {headers: {'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', cookie}});
    const set = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    if (res.status === 429) { await sleep([10000, 30000, 60000][attempt] || 60000); continue; }
    if (!res.ok) throw new Error('TRENDS_HTTP_' + res.status);
    return res.text();
  }
  throw new Error('TRENDS_RATE_LIMITED');
}

// One comparison: up to 5 terms, same geo and window. Returns averages and weekly series.
async function compare(keywords) {
  if (keywords.length > 5) throw new Error('MAX_5_TERMS');
  await sleep(PACE_MS);
  const req = {comparisonItem: keywords.map((keyword) => ({keyword, geo, time})), category: 0, property: ''};
  const explore = stripXssi(await get(`${BASE}/api/explore?hl=en-US&tz=300&req=${encodeURIComponent(JSON.stringify(req))}`));
  const widget = (explore.widgets || []).find((w) => w.id === 'TIMESERIES');
  if (!widget) throw new Error('TRENDS_NO_TIMESERIES');
  await sleep(PACE_MS);
  const data = stripXssi(await get(`${BASE}/api/widgetdata/multiline?hl=en-US&tz=300&req=${encodeURIComponent(JSON.stringify(widget.request))}&token=${widget.token}`)).default;
  const series = keywords.map((_, i) => data.timelineData.map((p) => p.value[i]));
  // Average from the weekly series, not Google's rounded averages field: a spiky query that sits
  // near zero most weeks rounds to 0 there and would be lost.
  const averages = series.map((v) => meanOf(v));
  return {averages, series, weeks: data.timelineData.map((p) => p.formattedTime)};
}

async function main() {
  await get(`${BASE}/?geo=${encodeURIComponent(geo)}`); // session cookie
  // 1. Calibrate the anchors together, then chain the bridge ladder downward.
  const anchors = config.anchors;
  const a = await compare(anchors.map((x) => x.term));
  const scale = scaleFromAnchors(anchors, a.averages);
  const primary = anchors[0];
  // The primary anchor's working volume is the median of what all anchors imply, so one stale
  // published figure cannot skew every estimate.
  const ladder = [{term: primary.term, monthly: scale.perPoint * a.averages[0]}];
  for (const term of config.bridges) {
    const prev = ladder[ladder.length - 1];
    const c = await compare([prev.term, term]);
    const monthly = chainVolume(prev.monthly, c.averages[0], c.averages[1]);
    ladder.push({term, monthly, precise: c.averages[0] >= PRECISE_INDEX && c.averages[1] >= PRECISE_INDEX});
  }

  // 2. Measure each candidate against the rung closest to its size.
  const results = [];
  const queue = terms.map((term) => ({term, rung: 0, tries: 0}));
  while (queue.length) {
    const rung = queue[0].rung;
    const batch = queue.filter((q) => q.rung === rung).slice(0, 4);
    for (const b of batch) queue.splice(queue.indexOf(b), 1);
    const ref = ladder[rung];
    const c = await compare([ref.term, ...batch.map((b) => b.term)]);
    batch.forEach((b, i) => {
      const idx = c.averages[i + 1], refIdx = c.averages[0];
      const peak = Math.max(0, ...c.series[i + 1]);
      const move = b.tries < config.bridges.length + 1 ? nextMove(idx, refIdx, rung < ladder.length - 1, peak) : 'done';
      if (move === 'down') { queue.push({...b, rung: rung + 1, tries: b.tries + 1}); return; }
      if (move === 'up' && rung > 0) { queue.push({...b, rung: rung - 1, tries: b.tries + 1}); return; }
      const monthly = idx > 0 ? chainVolume(ref.monthly, refIdx, idx) : 0;
      const precise = ((idx >= PRECISE_INDEX && refIdx >= PRECISE_INDEX) || (peak >= 25 && refIdx >= 5)) && (rung === 0 || ladder[rung].precise !== false);
      const e = estimate({monthlyAvg: monthly, series: c.series[i + 1], precise});
      const peakWeek = c.weeks[c.series[i + 1].indexOf(Math.max(...c.series[i + 1]))] || null;
      results.push({term: b.term, measuredAgainst: ref.term, index: idx, referenceIndex: refIdx, peakWeek,
        upperBound: idx === 0, ...e, verdict: idx === 0 ? 'below the smallest bridge (under ~' + Math.round(ref.monthly / 100 / 30.4) + '/day)' : verdict(e)});
    });
  }

  const out = {
    geo, window: time, measuredAt: new Date().toISOString(),
    method: 'Google Trends relative interest calibrated to published monthly volumes; estimates, order of magnitude',
    anchorCheck: {spread: Math.round(scale.spread * 100) / 100, implied: scale.implied.map((x) => ({term: x.term, perPoint: Math.round(x.perPoint)}))},
    ladder: ladder.map((r) => ({term: r.term, monthly: Math.round(r.monthly), precise: r.precise !== false})),
    results: terms.map((t) => results.find((r) => r.term === t))
  };
  if (asJson) { console.log(JSON.stringify(out, null, 2)); return; }
  const fmt = (n) => n.toLocaleString('en-US');
  console.log(`Google Trends demand, ${geo}, ${time} (estimates; anchors agree within ${out.anchorCheck.spread}x)`);
  for (const r of out.results) {
    console.log(`- ${r.term}: ~${fmt(r.dailyAvg)}/day average, ~${fmt(r.peakDaily)}/day at peak (peak week ${r.peakWeek || 'n/a'}), ` +
      `${Math.round(r.steadyShare * 100)}% of weeks above a quarter of peak. ${r.verdict}${r.precise ? '' : ' [low precision]'}`);
  }
}

main().catch((e) => { console.error('trends-demand failed:', e.message); process.exit(1); });
