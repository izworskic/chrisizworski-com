/* Snorkel Today, West Hawaii: one call per snorkel spot and hour.
 * Pure functions and the spot atlas. No network access here: the page and the refresh
 * script pass data in. Rules are published on the page; confidence never claims more than
 * the sources can support. Wave data: PacIOOS SWAN Big Island model (~500 m grid), sampled
 * just offshore of each spot. Surf forecast and alerts: NWS Honolulu. Wind: NWS hourly
 * forecast. Tides: NOAA CO-OPS predictions.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SnorkelEngine = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  const HST_OFFSET_MS = 10 * 3600000; // Hawaii keeps standard time all year (UTC-10)
  const FT_PER_M = 3.28084;

  // Published starting rules. Changing one changes the page's method text through RULES.
  const RULES = {
    firstHour: 7, // HST, first hour judged
    lastHour: 16, // HST, last hour judged (the 4 pm hour)
    calmFt: 1.5, // modeled wave height just offshore below this: calm for snorkeling
    roughFt: 3, // at or above this: rough. Kona shore divers use about 3 ft as the shore-entry limit
    longPeriodS: 14, // long-period swell surges harder than its height suggests
    longPeriodFactor: 1.3,
    chopMph: 15, // wind blowing onto the shore at or above this chops the surface
    roughWindMph: 22,
    srfOpenCautionFt: 4, // NWS surf forecast high end for the spot's facing shore
    srfLargeFt: 7,
    shallowTideFt: 0.3, // predicted low tide at or below this (MLLW) over a shallow reef: note it
    goHours: 6, // calm hours needed for a plain Go
    earlyHours: 3, // calm run needed for Go early
    boxJellyDays: [8, 10] // days after full moon, the Hawaii pattern studied on Oahu
  };

  // shelter: how much the spot is protected from swell that the surf forecast describes for its
  // whole facing shore. open | partial | sheltered.
  const SPOTS = [
    { id: 'mahukona', name: 'Mahukona', area: 'North Kohala', lat: 20.1830, lon: -155.9010, sea: [20.1830, -155.9080], faces: 270, zone: 'HIZ026', nwsFacing: 'West', shelter: 'open', skill: 'experienced', entry: 'Ladder into deep water', note: 'Old harbor with a ladder entry straight into deep water and no sand beach. North swell and trade winds reach it.', lifeguard: false },
    { id: 'spencer', name: 'Spencer Beach Park', area: 'South Kohala', lat: 20.0225, lon: -155.8223, sea: [20.0200, -155.8300], faces: 250, zone: 'HIZ026', nwsFacing: 'West', shelter: 'sheltered', skill: 'beginner', entry: 'Sand', note: 'One of the calmest beaches on the coast, with lifeguards. Reef runs along the south side.', lifeguard: true, sandy: true },
    { id: 'hapuna', name: 'Hāpuna Beach', area: 'South Kohala', lat: 19.9929, lon: -155.8254, sea: [19.9930, -155.8330], faces: 265, zone: 'HIZ026', nwsFacing: 'West', shelter: 'open', skill: 'intermediate', entry: 'Sand', note: 'Big sand beach with lifeguards. The snorkeling is along the rocky points at each end, and winter shore break can be strong.', lifeguard: true, sandy: true, source: ['Hāpuna Beach State Recreation Area', 'https://dlnr.hawaii.gov/dsp/parks/Hawaii/hapuna-beach-state-recreation-area/'] },
    { id: 'waialea', name: 'Waiʻaleʻa Bay (Beach 69)', area: 'South Kohala', lat: 19.9815, lon: -155.8273, sea: [19.9830, -155.8350], faces: 280, zone: 'HIZ026', nwsFacing: 'West', shelter: 'partial', skill: 'intermediate', entry: 'Sand', note: 'Sandy cove with reef along both sides.', lifeguard: false, sandy: true },
    { id: 'puako', name: 'Puakō', area: 'South Kohala', lat: 19.9670, lon: -155.8460, sea: [19.9720, -155.8530], faces: 300, zone: 'HIZ026', nwsFacing: 'West', shelter: 'open', skill: 'intermediate', entry: 'Rocky shoreline access paths', note: 'Long fringing reef reached from public shoreline access paths. It faces northwest, so winter swell reaches it before most of the coast.', lifeguard: false },
    { id: 'abay', name: 'ʻAnaehoʻomalu Bay (A-Bay)', area: 'Waikoloa', lat: 19.9133, lon: -155.8896, sea: [19.9120, -155.8980], faces: 260, zone: 'HIZ026', nwsFacing: 'West', shelter: 'partial', skill: 'beginner', entry: 'Sand', note: 'Wide sandy bay at Waikoloa with reef in the middle and along the north side.', lifeguard: false, sandy: true },
    { id: 'kiholo', name: 'Kīholo Bay', area: 'North Kona', lat: 19.8570, lon: -155.9270, sea: [19.8560, -155.9340], faces: 270, zone: 'HIZ023', nwsFacing: 'West', shelter: 'partial', skill: 'intermediate', entry: 'Pebble and rock, reached on foot', note: 'Turtle bay reached on foot. Cool spring water seeps in near shore and can blur the view.', lifeguard: false },
    { id: 'kamakahonu', name: 'Kamakahonu (Kailua Pier)', area: 'Kailua-Kona', lat: 19.6403, lon: -155.9963, sea: [19.6390, -156.0010], faces: 250, zone: 'HIZ023', nwsFacing: 'West', shelter: 'sheltered', skill: 'beginner', entry: 'Sand', note: 'Small sandy cove beside Kailua Pier. Watch for boat traffic and swim events.', lifeguard: false, sandy: true },
    { id: 'kahaluu', name: 'Kahaluʻu Beach Park', area: 'Keauhou', lat: 19.5797, lon: -155.9675, sea: [19.5790, -155.9740], faces: 260, zone: 'HIZ023', nwsFacing: 'West', shelter: 'sheltered', skill: 'beginner', entry: 'Sand and rock', note: 'Shallow, protected bay with lifeguards and many turtles. Large surf can still pull water out of the bay.', lifeguard: true, shallowReef: true },
    { id: 'kealakekua', name: 'Kealakekua Bay (Kaʻawaloa)', area: 'South Kona', lat: 19.4813, lon: -155.9325, sea: [19.4790, -155.9370], faces: 225, zone: 'HIZ023', nwsFacing: 'West', shelter: 'sheltered', skill: 'intermediate', entry: 'From a kayak, boat or the trail', note: 'Clear marine life conservation district below the Cook monument. Reach it on an authorized guided kayak tour, a permitted vessel or the Kaʻawaloa Trail. Rental kayaks may not land at Kaʻawaloa.', lifeguard: false, source: ['Kealakekua Bay State Historical Park', 'https://dlnr.hawaii.gov/dsp/parks/hawaii/kealakekua-bay-state-historical-park/'] },
    { id: 'twostep', name: 'Two Step (Hōnaunau Bay)', area: 'South Kona', lat: 19.4230, lon: -155.9137, sea: [19.4215, -155.9200], faces: 250, zone: 'HIZ023', nwsFacing: 'West', shelter: 'partial', skill: 'intermediate', entry: 'Lava ledge into deep water', note: 'Lava ledge entry at the Hōnaunau boat ramp, outside the national park. Deep water close in; watch for boats.', lifeguard: false, source: ['NPS: snorkeling at Hōnaunau Bay', 'https://www.nps.gov/puho/planyourvisit/snorkeling.htm'] },
    { id: 'hookena', name: 'Hoʻokena Beach Park', area: 'South Kona', lat: 19.3797, lon: -155.8988, sea: [19.3790, -155.9050], faces: 245, zone: 'HIZ023', nwsFacing: 'West', shelter: 'open', skill: 'intermediate', entry: 'Sand', note: 'Gray-sand county beach with reef to the south. Open to south and west swell.', lifeguard: false, sandy: true }
  ];

  const LABEL = { GO: 'Go', GO_EARLY: 'Go early', EXPERIENCED: 'Experienced only', SKIP: 'Skip', NO_CALL: 'No call' };
  const RANK = { GO: 0, GO_EARLY: 1, EXPERIENCED: 2, SKIP: 3, NO_CALL: 4 };
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);

  // ---- time (HST) ----
  const hstYmd = (ms) => new Date(ms - HST_OFFSET_MS).toISOString().slice(0, 10);
  const hstHour = (ms) => new Date(ms - HST_OFFSET_MS).getUTCHours();
  const hourMs = (ymd, hour) => Date.parse(`${ymd}T00:00:00Z`) + HST_OFFSET_MS + hour * 3600000;
  const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  function hourLabel(h) { const x = ((h + 11) % 12) + 1; return `${x}${h < 12 ? 'am' : 'pm'}`; }

  // ---- geometry ----
  /** Component of the wind blowing onto the shore, mph. Wind direction is where it comes FROM. */
  function onshoreMph(mph, fromDeg, faces) {
    if (!finite(mph) || !finite(fromDeg) || !finite(faces)) return null;
    return mph * Math.cos(((fromDeg - faces) * Math.PI) / 180);
  }

  /** "10 mph" or "5 to 10 mph" -> 10. */
  function parseNwsMph(s) {
    const nums = String(s || '').match(/\d+(?:\.\d+)?/g);
    return nums ? Math.max(...nums.map(Number)) : null;
  }
  const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  function compassDeg(s) { const i = COMPASS.indexOf(String(s || '').trim().toUpperCase()); return i < 0 ? null : i * 22.5; }
  function degCompass(d) { return finite(d) ? COMPASS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16] : ''; }

  // ---- per hour ----
  /** Wave reading for one hour: the model row nearest that hour (within 90 minutes). */
  function nearest(rows, ms, maxGapMs = 90 * 60000) {
    let best = null, gap = Infinity;
    for (const r of rows || []) { const g = Math.abs(r.ms - ms); if (g < gap) { gap = g; best = r; } }
    return gap <= maxGapMs ? best : null;
  }

  function waveLevel(row) {
    if (!row || !finite(row.hs)) return null;
    let ft = row.hs * FT_PER_M;
    const longPeriod = finite(row.per) && row.per >= RULES.longPeriodS;
    if (longPeriod) ft *= RULES.longPeriodFactor;
    return { level: ft >= RULES.roughFt ? 2 : ft >= RULES.calmFt ? 1 : 0, ft: row.hs * FT_PER_M, effFt: ft, longPeriod };
  }

  function windLevel(spot, w) {
    if (!w || !finite(w.mph)) return null;
    const on = onshoreMph(w.mph, w.dir, spot.faces);
    const push = Math.max(on ?? 0, 0);
    const level = push >= RULES.roughWindMph || w.mph >= 28 ? 2 : push >= RULES.chopMph || w.mph >= 22 ? 1 : 0;
    return { level, mph: w.mph, onshore: on, dir: w.dir };
  }

  // ---- alerts ----
  const SURF_RE = /high surf (advisory|warning)/i;
  const HAZARD_RE = /beach hazard|rip current|coastal flood|tsunami/i;
  const FLOOD_RE = /flood (advisory|warning|watch|statement)|flash flood/i;
  function alertsFor(spot, alerts, ymd) {
    const w0 = hourMs(ymd, 0), w1 = hourMs(ymd, 24);
    return (alerts || []).filter((a) => {
      const ugc = a.ugc || [];
      const event = a.event || '';
      const match = ugc.includes(spot.zone) || (FLOOD_RE.test(event) && ugc.includes('HIC001'));
      if (!match || !(SURF_RE.test(event) || HAZARD_RE.test(event) || FLOOD_RE.test(event))) return false;
      const from = Date.parse(a.onset || a.effective || ''), to = Date.parse(a.ends || a.expires || '');
      return (!finite(from) || from < w1) && (!finite(to) || to > w0);
    });
  }

  // ---- tides ----
  /** Predicted lows during the judged hours; flagged when shallow over a shallow reef. */
  function tideNotes(spot, tides, ymd) {
    if (!Array.isArray(tides)) return [];
    const w0 = hourMs(ymd, RULES.firstHour), w1 = hourMs(ymd, RULES.lastHour + 1);
    return tides.filter((t) => t.type === 'L' && t.ms >= w0 && t.ms < w1).map((t) => ({ ms: t.ms, ft: t.ft, shallow: !!spot.shallowReef && finite(t.ft) && t.ft <= RULES.shallowTideFt }));
  }

  // ---- moon ----
  const SYNODIC = 29.530588853;
  const FULL_MOON_REF = Date.parse('2000-01-21T04:40:00Z');
  function daysAfterFullMoon(ms) { const d = ((ms - FULL_MOON_REF) / 86400000) % SYNODIC; return d < 0 ? d + SYNODIC : d; }
  function boxJellyWindow(ymd) {
    const d = daysAfterFullMoon(hourMs(ymd, 12));
    return d >= RULES.boxJellyDays[0] - 0.5 && d < RULES.boxJellyDays[1] + 0.5;
  }

  // ---- the call ----
  function longestRun(levels) {
    let best = { start: -1, len: 0 }, start = -1;
    levels.forEach((l, i) => {
      if (l === 0) { if (start < 0) start = i; const len = i - start + 1; if (len > best.len) best = { start, len }; }
      else start = -1;
    });
    return best;
  }

  /**
   * decideSpot: one spot, one HST day.
   * input: { swan: [{ms,hs,per,dir}], wind: [{ms,mph,dir}], srf: {lowFt,highFt}|null, alerts: [...], tides: [{ms,ft,type}] }
   */
  function decideSpot(spot, ymd, input = {}) {
    const reasons = [];
    const hours = [];
    let haveWave = false;
    for (let h = RULES.firstHour; h <= RULES.lastHour; h++) {
      const ms = hourMs(ymd, h);
      const wv = waveLevel(nearest(input.swan, ms));
      const wd = windLevel(spot, nearest(input.wind, ms));
      if (wv) haveWave = true;
      const parts = [wv?.level, wd?.level].filter(finite);
      hours.push({ hour: h, ms, level: parts.length ? Math.max(...parts) : null, wave: wv, wind: wd });
    }
    const alerts = alertsFor(spot, input.alerts, ymd);
    const surfAlert = alerts.find((a) => SURF_RE.test(a.event));
    const flood = alerts.find((a) => FLOOD_RE.test(a.event));
    const hazard = alerts.find((a) => HAZARD_RE.test(a.event));
    const srf = input.srf && finite(input.srf.highFt) ? input.srf : null;

    // Floors from the surf forecast and alerts. The forecast describes the whole facing shore,
    // so a sheltered spot takes a lighter floor than an open one.
    let floor = 0;
    if (srf) {
      if (srf.highFt >= RULES.srfLargeFt) floor = spot.shelter === 'open' ? 2 : 1;
      else if (srf.highFt >= RULES.srfOpenCautionFt && spot.shelter !== 'sheltered') floor = 1;
    }
    if (hazard || flood) floor = Math.max(floor, 1);
    for (const h of hours) if (h.level !== null || floor) h.level = Math.max(h.level ?? 0, floor);

    let verdict;
    if (surfAlert) {
      verdict = 'SKIP';
      reasons.push(`The National Weather Service has a ${surfAlert.event} for this coast.`);
      for (const h of hours) h.level = 2;
    } else if (!haveWave && !srf) {
      verdict = 'NO_CALL';
      reasons.push('No wave model or surf forecast reading is available for this day.');
    } else {
      const levels = hours.map((h) => h.level);
      const calm = levels.filter((l) => l === 0).length;
      const caution = levels.filter((l) => l === 1).length;
      const run = longestRun(levels);
      if (calm >= RULES.goHours) verdict = 'GO';
      else if (run.len >= RULES.earlyHours && hours[run.start].hour <= 10) verdict = 'GO_EARLY';
      else if (calm + caution >= RULES.earlyHours) verdict = 'EXPERIENCED';
      else verdict = 'SKIP';
      if (verdict === 'GO' && spot.skill === 'experienced') verdict = 'EXPERIENCED';
    }

    // Explain with the strongest signals, in plain words.
    const peak = hours.filter((h) => h.wave).reduce((a, b) => (!a || b.wave.ft > a.wave.ft ? b : a), null);
    if (peak && verdict !== 'NO_CALL') {
      const pdir = nearest(input.swan, peak.ms)?.dir;
      const dir = finite(pdir) ? ` from the ${degCompass(pdir)}` : '';
      reasons.push(`Waves just offshore peak near ${peak.wave.ft.toFixed(1)} ft${dir}${peak.wave.longPeriod ? ', long-period swell that surges harder than it looks' : ''}.`);
    }
    if (srf && !surfAlert) reasons.push(`NWS surf forecast for ${spot.nwsFacing.toLowerCase()}-facing shores: ${srf.lowFt} to ${srf.highFt} ft${floor && spot.shelter === 'sheltered' ? '; this spot is sheltered from much of it' : ''}.`);
    const windy = hours.find((h) => h.wind && h.wind.level > 0);
    if (windy) reasons.push(`Wind builds to about ${Math.round(windy.wind.mph)} mph by ${hourLabel(windy.hour)}${windy.wind.onshore > 5 ? ', blowing onto this shore,' : ''} which chops the surface and stirs up the water.`);
    if (hazard && !surfAlert) reasons.push(`NWS ${hazard.event} in effect.`);
    if (flood) reasons.push(`NWS ${flood.event} for the island: runoff after heavy rain can cloud the water and carry bacteria. Check state Health Department advisories before going in.`);

    // Best hours: the longest calm stretch, or for Experienced only the longest stretch that
    // is not rough. Skip and No call get no window.
    const levels = hours.map((h) => (verdict === 'EXPERIENCED' && h.level === 1 ? 0 : h.level));
    const run = verdict === 'SKIP' || verdict === 'NO_CALL' ? { len: 0 } : longestRun(levels);
    const window = run.len ? { start: hours[run.start].hour, end: hours[run.start].hour + run.len } : null;
    return {
      id: spot.id, ymd, verdict, label: LABEL[verdict], window, hours: hours.map((h) => ({ hour: h.hour, level: h.level })),
      reasons, tides: tideNotes(spot, input.tides, ymd), alerts: alerts.map((a) => a.event),
      peakFt: peak ? Math.round(peak.wave.ft * 10) / 10 : null
    };
  }

  function rank(calls) {
    return calls.slice().sort((a, b) => (RANK[a.verdict] - RANK[b.verdict]) || ((b.window?.end - b.window?.start || 0) - (a.window?.end - a.window?.start || 0)) || ((a.peakFt ?? 99) - (b.peakFt ?? 99)));
  }

  function windowText(w) { return w ? `${hourLabel(w.start)} to ${hourLabel(w.end)}` : ''; }

  return { RULES, SPOTS, LABEL, hstYmd, hstHour, hourMs, addDays, hourLabel, onshoreMph, parseNwsMph, compassDeg, degCompass, nearest, waveLevel, windLevel, alertsFor, tideNotes, daysAfterFullMoon, boxJellyWindow, longestRun, decideSpot, rank, windowText };
});
