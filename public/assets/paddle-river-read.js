/* Paddle river read, piece two of the paddling engine (2026-12-13).
 * Turns a USGS gauge's live flow and water temperature, plus that gauge's normal flow range
 * for the calendar date, into plain calls for paddlers and anglers. Runs in the browser (no
 * Vercel function) and in Node tests. Descriptive context from USGS gauges, never a
 * boating-safety rating. Range wording matches /up-waterfalls/ river conditions; trout
 * temperature bands match the Manistee map; cold-water bands follow the National Center for
 * Cold Water Safety water temperature guide. */
(function (root) {
  'use strict';
  const LATEST = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/latest-continuous/items';
  const DATA = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/paddle-sites-data/paddle-sites/';
  const MAX_AGE_MS = 3 * 60 * 60 * 1000;
  const MIN_YEARS = 10;
  const DISCLAIMER = 'Descriptive context from USGS gauges, not a boating-safety rating. Gauges describe the river where they sit; downed trees, dams and ice are not measured.';

  const num = (v) => ((typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) ? Number(v) : null);
  const cToF = (c) => (c === null ? null : Math.round((c * 1.8 + 32) * 10) / 10);
  const qualifierList = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []).flatMap((s) => String(s).split(/[,;\s]+/)).map((s) => s.trim().toUpperCase()).filter(Boolean);

  function monthDay(now = new Date()) {
    return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', month: '2-digit', day: '2-digit' }).format(now).replace('/', '-');
  }

  function latestUrl(gaugeIds) {
    const ids = [...new Set(gaugeIds)].filter((id) => /^\d{8,15}$/.test(id));
    if (!ids.length || ids.length > 50) throw new Error('Ask for 1 to 50 gauges at a time');
    return LATEST + '?' + new URLSearchParams({ f: 'json', monitoring_location_id: ids.map((id) => 'USGS-' + id).join(','), parameter_code: '00060,00010', limit: '1000' });
  }

  function normalsFileUrl(gaugeId) { return DATA + 'normals/' + gaugeId + '.json'; }

  // Latest flow (00060) and water temperature (00010) per gauge. A reading is used only when
  // it is the newest for that gauge and parameter, not in the future, and has one value.
  function parseLatest(payload, now = Date.now()) {
    if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) throw new Error('Not a USGS feature collection');
    if (Array.isArray(payload.links) && payload.links.some((l) => l?.rel === 'next')) throw new Error('Incomplete USGS answer');
    const groups = new Map();
    for (const f of payload.features) {
      const p = f?.properties ?? {};
      const id = typeof p.monitoring_location_id === 'string' ? p.monitoring_location_id.replace(/^USGS-/, '') : null;
      if (!id || (p.parameter_code !== '00060' && p.parameter_code !== '00010')) continue;
      const at = Date.parse(p.time);
      if (!Number.isFinite(at) || at > now + 5 * 60000) continue;
      const key = id + ':' + p.parameter_code;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ at, value: num(p.value), unit: String(p.unit_of_measure ?? ''), qualifiers: qualifierList(p.qualifier) });
    }
    const out = {};
    for (const [key, rows] of groups) {
      const [id, code] = key.split(':');
      rows.sort((a, b) => b.at - a.at);
      const newest = rows.filter((r) => r.at === rows[0].at);
      const values = new Set(newest.map((r) => r.value));
      const r = newest[0];
      const g = out[id] ??= { gaugeId: id, flowCfs: null, flowAt: null, flowState: 'missing', tempF: null, tempAt: null, qualifiers: [] };
      // Every equally recent record counts, so the ice flag never depends on answer order.
      const allQualifiers = [...new Set(newest.flatMap((x) => x.qualifiers))];
      const ice = allQualifiers.some((q) => q === 'ICE' || q === 'ICE_AFFECTED');
      const stale = now - r.at > MAX_AGE_MS;
      if (code === '00060') {
        g.flowAt = new Date(r.at).toISOString();
        g.qualifiers = allQualifiers;
        if (ice) g.flowState = 'ice';
        else if (stale) g.flowState = 'stale';
        else if (values.size !== 1 || r.value === null || r.value < 0 || !/ft\^?3\/s/i.test(r.unit)) g.flowState = 'no-reading';
        else { g.flowState = 'fresh'; g.flowCfs = r.value; }
      } else if (!stale && values.size === 1 && r.value !== null && /deg ?c|°c/i.test(r.unit)) {
        g.tempF = cToF(r.value);
        g.tempAt = new Date(r.at).toISOString();
      }
    }
    return out;
  }

  // Normal range for one calendar date: [p10, p25, p50, p75, p90, years].
  function rangeFor(normals, md) {
    const row = normals?.days?.[md];
    if (!Array.isArray(row) || row.length !== 6) return null;
    const [p10, p25, p50, p75, p90, years] = row.map(num);
    const vals = [p10, p25, p50, p75, p90];
    if (vals.some((v) => v === null || v < 0) || vals.some((v, i) => i > 0 && v < vals[i - 1]) || p10 === p90) return null;
    if (years === null || years < MIN_YEARS) return null;
    return { p10, p25, p50, p75, p90, years };
  }

  const BANDS = {
    'very-low': { label: 'Unusually low for the date', paddle: 'Expect shallow riffles and some dragging over gravel and sand.' },
    low: { label: 'Below the typical range', paddle: 'Slower water and shallow riffles; a float takes longer than usual.' },
    typical: { label: 'Within the typical range', paddle: 'About what this river usually carries on this date.' },
    high: { label: 'Above the typical range', paddle: 'Faster current and less room to steer around downed trees.' },
    'very-high': { label: 'Unusually high for the date', paddle: 'Fast, pushy water; downed trees, bridges and dams are more dangerous at this level.' },
  };

  function flowBand(cfs, range) {
    if (cfs === null || !range) return { key: 'unknown', label: 'No comparison to normal for this gauge today', paddle: null, percentOfMedian: null };
    const key = cfs < range.p10 ? 'very-low' : cfs < range.p25 ? 'low' : cfs > range.p90 ? 'very-high' : cfs > range.p75 ? 'high' : 'typical';
    return { key, ...BANDS[key], percentOfMedian: range.p50 > 0 ? Math.round((cfs / range.p50) * 100) : null };
  }

  function coldWater(tempF) {
    if (tempF === null) return { key: 'unknown', label: 'Water temperature not reported at this gauge' };
    if (tempF < 50) return { key: 'very-cold', label: 'Under 50°F: a fall in is immediately life-threatening. Dress for the water, not the air.' };
    if (tempF < 60) return { key: 'cold', label: '50 to 60°F: maximum cold shock for most people. Dress for the water, not the air.' };
    if (tempF < 70) return { key: 'cool', label: '60 to 70°F: still dangerous to fall into; breathing control gets harder.' };
    if (tempF < 77) return { key: 'mild', label: '70 to 77°F: treat with caution; a fall in can still take your breath.' };
    return { key: 'warm', label: '77°F and up: warm water.' };
  }

  function troutWater(tempF) {
    if (tempF === null) return { key: 'unknown', label: 'Water temperature not reported at this gauge' };
    if (tempF >= 68) return { key: 'stress', label: '68°F and up: trout are stressed; fish for other species.' };
    if (tempF >= 65) return { key: 'warm', label: '65 to 67°F: fish early, keep trout in the water, release them fast.' };
    return { key: 'good', label: 'Under 65°F: good water for trout.' };
  }

  // One gauge's read. `live` comes from parseLatest()[gaugeId]; `normals` is that gauge's
  // normals file. Missing pieces produce a plain "unknown", never a guess.
  function readGauge({ live, normals, now = new Date() }) {
    const md = monthDay(now);
    const range = rangeFor(normals, md);
    const state = live?.flowState ?? 'missing';
    const band = state === 'fresh' ? flowBand(live.flowCfs, range)
      : state === 'ice' ? { key: 'ice', label: 'Ice is affecting this gauge', paddle: 'USGS marks the flow as ice-affected, so it is not compared to normal.', percentOfMedian: null }
        : { key: 'unknown', label: state === 'stale' ? 'No reading in the last three hours' : 'No current flow reading', paddle: null, percentOfMedian: null };
    const tempF = live?.tempF ?? null;
    return {
      gaugeId: live?.gaugeId ?? normals?.gaugeId ?? null,
      date: md,
      flow: { cfs: state === 'fresh' ? live.flowCfs : null, at: live?.flowAt ?? null, state },
      band,
      range: range ? { ...range, shortRecord: range.years < 20 } : null,
      coldWater: coldWater(tempF),
      trout: troutWater(tempF),
      tempF,
      disclaimer: DISCLAIMER,
    };
  }

  const api = { LATEST, DATA, MAX_AGE_MS, MIN_YEARS, DISCLAIMER, monthDay, latestUrl, normalsFileUrl, parseLatest, rangeFor, flowBand, coldWater, troutWater, readGauge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PaddleRiverRead = api;
})(typeof window !== 'undefined' ? window : globalThis);
