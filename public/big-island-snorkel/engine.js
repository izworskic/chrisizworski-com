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
    // Waves are judged against the coast's own 2016-2025 record, because the same height means
    // different things on Kohala (typical day about 1 ft just offshore) and Kona (about 2 ft).
    calmPct: 70, // below the 70th percentile of that coast's daytime peaks: calm
    roughPct: 90, // at or above the 90th: rough
    roughFtOpen: 3.5, // and whatever the record says: open spots are rough from 3.5 ft
    roughFtAny: 5, // every spot is rough from 5 ft
    longPeriodS: 14, // long-period swell surges harder than its height suggests
    longPeriodMinPct: 60, // so from the 60th percentile it counts as choppy
    chopMph: 15, // wind blowing onto the shore at or above this chops the surface
    roughWindMph: 22,
    srfOpenCautionFt: 4, // NWS surf forecast high end for the spot's facing shore: open spots choppy
    srfPartialCautionFt: 5, // partly sheltered spots choppy
    srfLargeFt: 7, // open spots rough, every other spot choppy
    shallowTideFt: 0.3, // predicted low tide at or below this (MLLW) over a shallow reef: note it
    goHours: 6, // calm hours needed for a plain Go
    earlyHours: 3, // calm run needed for Go early
    boxJellyDays: [8, 10] // days after full moon, the Hawaii pattern studied on Oahu
  };

  // shelter: how much the spot is protected from swell that the surf forecast describes for its
  // whole facing shore. open | partial | sheltered.
  // Wave climatology: PacIOOS SWAN Big Island archive, 2016-2025, daytime (8 am-5 pm HST) peak
  // significant wave height per day, quantiles 0..100 in meters, at the Big Island Beach Day
  // coast points (Hapuna for Kohala, Kua Bay for North Kona, Kahaluu for Kona), 3,618 days.
  const CLIMATOLOGY = {"kohala":[0.01,0.05,0.094,0.112,0.122,0.132,0.14,0.148,0.153,0.16,0.163,0.167,0.171,0.175,0.179,0.183,0.187,0.19,0.195,0.198,0.201,0.204,0.207,0.211,0.213,0.216,0.218,0.222,0.225,0.228,0.231,0.233,0.238,0.24,0.243,0.246,0.25,0.253,0.256,0.258,0.261,0.264,0.267,0.271,0.275,0.278,0.282,0.286,0.29,0.294,0.297,0.302,0.306,0.31,0.315,0.319,0.324,0.328,0.333,0.336,0.341,0.346,0.35,0.356,0.36,0.364,0.37,0.377,0.384,0.391,0.398,0.405,0.414,0.419,0.428,0.44,0.45,0.462,0.473,0.486,0.496,0.512,0.53,0.542,0.56,0.58,0.601,0.626,0.656,0.675,0.7,0.733,0.767,0.814,0.851,0.914,0.996,1.093,1.209,1.407,2.802],"north-kona":[0.074,0.205,0.239,0.259,0.278,0.29,0.302,0.311,0.321,0.329,0.339,0.344,0.352,0.358,0.365,0.372,0.379,0.384,0.392,0.399,0.406,0.412,0.42,0.425,0.43,0.434,0.438,0.443,0.448,0.452,0.457,0.461,0.467,0.473,0.477,0.481,0.486,0.49,0.494,0.499,0.505,0.511,0.517,0.523,0.527,0.534,0.542,0.55,0.557,0.562,0.567,0.573,0.578,0.584,0.59,0.597,0.603,0.608,0.615,0.623,0.629,0.637,0.644,0.652,0.659,0.666,0.673,0.683,0.694,0.704,0.713,0.724,0.734,0.744,0.755,0.766,0.776,0.791,0.806,0.818,0.837,0.857,0.873,0.898,0.919,0.947,0.974,1.003,1.025,1.052,1.091,1.129,1.168,1.214,1.259,1.327,1.415,1.514,1.654,1.856,3.22],"kona":[0.037,0.131,0.226,0.3,0.335,0.355,0.368,0.383,0.395,0.404,0.411,0.419,0.427,0.434,0.442,0.448,0.455,0.46,0.466,0.473,0.479,0.484,0.49,0.494,0.501,0.506,0.511,0.515,0.519,0.525,0.529,0.534,0.537,0.541,0.545,0.551,0.555,0.558,0.563,0.566,0.57,0.575,0.579,0.583,0.586,0.591,0.597,0.601,0.608,0.613,0.618,0.621,0.626,0.632,0.637,0.643,0.649,0.654,0.659,0.664,0.669,0.675,0.682,0.688,0.695,0.7,0.707,0.716,0.725,0.733,0.744,0.753,0.76,0.769,0.78,0.79,0.799,0.811,0.823,0.835,0.848,0.862,0.876,0.894,0.915,0.933,0.955,0.981,1.002,1.022,1.045,1.081,1.11,1.144,1.197,1.251,1.334,1.423,1.606,1.754,3.16]};

  const SPOTS = [
    { id: 'mahukona', coast: 'kohala', name: 'Mahukona', area: 'North Kohala', lat: 20.1830, lon: -155.9010, sea: [20.1830, -155.9080], faces: 270, zone: 'HIZ026', nwsFacing: 'West', shelter: 'open', skill: 'experienced', entry: 'Ladder into deep water', note: 'Old harbor with a ladder entry straight into deep water and no sand beach. North swell and trade winds reach it.', lifeguard: false },
    { id: 'spencer', coast: 'kohala', name: 'Spencer Beach Park', area: 'South Kohala', lat: 20.0225, lon: -155.8223, sea: [20.0200, -155.8300], faces: 250, zone: 'HIZ026', nwsFacing: 'West', shelter: 'sheltered', skill: 'beginner', entry: 'Sand', note: 'One of the calmest beaches on the coast, with lifeguards. Reef runs along the south side.', lifeguard: true, sandy: true },
    { id: 'hapuna', coast: 'kohala', name: 'Hāpuna Beach', area: 'South Kohala', lat: 19.9929, lon: -155.8254, sea: [19.9930, -155.8330], faces: 265, zone: 'HIZ026', nwsFacing: 'West', shelter: 'open', skill: 'intermediate', entry: 'Sand', note: 'Big sand beach with lifeguards. The snorkeling is along the rocky points at each end, and winter shore break can be strong.', lifeguard: true, sandy: true, source: ['Hāpuna Beach State Recreation Area', 'https://dlnr.hawaii.gov/dsp/parks/Hawaii/hapuna-beach-state-recreation-area/'] },
    { id: 'waialea', coast: 'kohala', name: 'Waiʻaleʻa Bay (Beach 69)', area: 'South Kohala', lat: 19.9815, lon: -155.8273, sea: [19.9830, -155.8350], faces: 280, zone: 'HIZ026', nwsFacing: 'West', shelter: 'partial', skill: 'intermediate', entry: 'Sand', note: 'Sandy cove with reef along both sides.', lifeguard: false, sandy: true },
    { id: 'puako', coast: 'kohala', name: 'Puakō', area: 'South Kohala', lat: 19.9670, lon: -155.8460, sea: [19.9720, -155.8530], faces: 300, zone: 'HIZ026', nwsFacing: 'West', shelter: 'open', skill: 'intermediate', entry: 'Rocky shoreline access paths', note: 'Long fringing reef reached from public shoreline access paths. It faces northwest, so winter swell reaches it before most of the coast.', lifeguard: false },
    { id: 'abay', coast: 'north-kona', name: 'ʻAnaehoʻomalu Bay (A-Bay)', area: 'Waikoloa', lat: 19.9133, lon: -155.8896, sea: [19.9120, -155.8980], faces: 260, zone: 'HIZ026', nwsFacing: 'West', shelter: 'partial', skill: 'beginner', entry: 'Sand', note: 'Wide sandy bay at Waikoloa with reef in the middle and along the north side.', lifeguard: false, sandy: true },
    { id: 'kiholo', coast: 'north-kona', name: 'Kīholo Bay', area: 'North Kona', lat: 19.8570, lon: -155.9270, sea: [19.8560, -155.9340], faces: 270, zone: 'HIZ023', nwsFacing: 'West', shelter: 'partial', skill: 'intermediate', entry: 'Pebble and rock, reached on foot', note: 'Turtle bay reached on foot. Cool spring water seeps in near shore and can blur the view.', lifeguard: false },
    { id: 'kamakahonu', coast: 'kona', name: 'Kamakahonu (Kailua Pier)', area: 'Kailua-Kona', lat: 19.6403, lon: -155.9963, sea: [19.6390, -156.0010], faces: 250, zone: 'HIZ023', nwsFacing: 'West', shelter: 'sheltered', skill: 'beginner', entry: 'Sand', note: 'Small sandy cove beside Kailua Pier. Watch for boat traffic and swim events.', lifeguard: false, sandy: true },
    { id: 'kahaluu', coast: 'kona', name: 'Kahaluʻu Beach Park', area: 'Keauhou', lat: 19.5797, lon: -155.9675, sea: [19.5790, -155.9740], faces: 260, zone: 'HIZ023', nwsFacing: 'West', shelter: 'sheltered', skill: 'beginner', entry: 'Sand and rock', note: 'Shallow, protected bay with lifeguards and many turtles. Large surf can still pull water out of the bay.', lifeguard: true, shallowReef: true },
    { id: 'kealakekua', coast: 'kona', name: 'Kealakekua Bay (Kaʻawaloa)', area: 'South Kona', lat: 19.4813, lon: -155.9325, sea: [19.4790, -155.9370], faces: 225, zone: 'HIZ023', nwsFacing: 'West', shelter: 'sheltered', skill: 'intermediate', entry: 'From a kayak, boat or the trail', note: 'Clear marine life conservation district below the Cook monument. Reach it on an authorized guided kayak tour, a permitted vessel or the Kaʻawaloa Trail. Rental kayaks may not land at Kaʻawaloa.', lifeguard: false, source: ['Kealakekua Bay State Historical Park', 'https://dlnr.hawaii.gov/dsp/parks/hawaii/kealakekua-bay-state-historical-park/'] },
    { id: 'twostep', coast: 'kona', name: 'Two Step (Hōnaunau Bay)', area: 'South Kona', lat: 19.4230, lon: -155.9137, sea: [19.4215, -155.9200], faces: 250, zone: 'HIZ023', nwsFacing: 'West', shelter: 'partial', skill: 'intermediate', entry: 'Lava ledge into deep water', note: 'Lava ledge entry at the Hōnaunau boat ramp, outside the national park. Deep water close in; watch for boats.', lifeguard: false, source: ['NPS: snorkeling at Hōnaunau Bay', 'https://www.nps.gov/puho/planyourvisit/snorkeling.htm'] },
    { id: 'hookena', coast: 'kona', name: 'Hoʻokena Beach Park', area: 'South Kona', lat: 19.3797, lon: -155.8988, sea: [19.3790, -155.9050], faces: 245, zone: 'HIZ023', nwsFacing: 'West', shelter: 'open', skill: 'intermediate', entry: 'Sand', note: 'Gray-sand county beach with reef to the south. Open to south and west swell.', lifeguard: false, sandy: true }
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
  // Where visitors stay (map positions checked against a place search, 2026-12-13). Distance is a
  // straight line, not a drive: the page says so and never shows a drive time.
  const BASES = [
    { id: 'waimea', name: 'Waimea', lat: 20.0204, lon: -155.6689 },
    { id: 'maunalani', name: 'Mauna Lani', lat: 19.9462, lon: -155.8667 },
    { id: 'waikoloa', name: 'Waikoloa Beach Resort', lat: 19.9253, lon: -155.8815 },
    { id: 'kona', name: 'Kailua-Kona', lat: 19.6419, lon: -155.9962 },
    { id: 'keauhou', name: 'Keauhou', lat: 19.5730, lon: -155.9622 },
    { id: 'captaincook', name: 'Captain Cook', lat: 19.4890, lon: -155.9101 }
  ];
  function miles(a, b) {
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
    return 3958.8 * 2 * Math.asin(Math.sqrt(h));
  }
  // The nearest spot whose call is Go or Go early, from a ranked list of calls.
  function nearestCalm(calls, base) {
    const byId = Object.fromEntries(SPOTS.map((s) => [s.id, s]));
    return calls.filter((c) => c.verdict === 'GO' || c.verdict === 'GO_EARLY')
      .map((c) => ({ call: c, mi: miles(base, byId[c.id]) }))
      .sort((a, b) => a.mi - b.mi)[0] || null;
  }

  function nearest(rows, ms, maxGapMs = 90 * 60000) {
    let best = null, gap = Infinity;
    for (const r of rows || []) { const g = Math.abs(r.ms - ms); if (g < gap) { gap = g; best = r; } }
    return gap <= maxGapMs ? best : null;
  }

  function percentile(coast, hsM) {
    const q = CLIMATOLOGY[coast];
    if (!q || !finite(hsM)) return null;
    let i = 0;
    while (i < q.length && q[i] < hsM) i++;
    return Math.min(100, i);
  }

  /** Wave reading for one hour, judged against the spot's coast record. */
  function waveLevel(row, spot) {
    if (!row || !finite(row.hs)) return null;
    const ft = row.hs * FT_PER_M;
    const pct = percentile(spot?.coast, row.hs);
    const longPeriod = finite(row.per) && row.per >= RULES.longPeriodS;
    let level = pct === null ? (ft >= RULES.roughFtOpen ? 2 : ft >= 2 ? 1 : 0) : pct >= RULES.roughPct ? 2 : pct >= RULES.calmPct ? 1 : 0;
    if (longPeriod && level === 0 && finite(pct) && pct >= RULES.longPeriodMinPct) level = 1;
    if (ft >= RULES.roughFtAny || (spot?.shelter === 'open' && ft >= RULES.roughFtOpen)) level = 2;
    return { level, ft, pct, longPeriod };
  }

  function windLevel(spot, w) {
    if (!w || !finite(w.mph)) return null;
    const on = onshoreMph(w.mph, w.dir, spot.faces);
    const push = Math.max(on ?? 0, 0);
    const level = push >= RULES.roughWindMph || w.mph >= 28 ? 2 : push >= RULES.chopMph || w.mph >= 22 ? 1 : 0;
    return { level, mph: w.mph, onshore: on, dir: w.dir };
  }

  // ---- alerts ----
  const SURF_RE = /high surf (advisory|warning)|tsunami (warning|advisory)/i;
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
      const wv = waveLevel(nearest(input.swan, ms), spot);
      const wd = windLevel(spot, nearest(input.wind, ms));
      if (wv) haveWave = true;
      // Wind alone can make an hour worse but never calm: an hour needs a wave reading (or,
      // below, the surf forecast) before it can count as calm.
      const level = wv ? Math.max(wv.level, wd?.level ?? 0) : wd && wd.level > 0 ? wd.level : null;
      hours.push({ hour: h, ms, level, wave: wv, wind: wd });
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
      else if (spot.shelter === 'open' && srf.highFt >= RULES.srfOpenCautionFt) floor = 1;
      else if (spot.shelter === 'partial' && srf.highFt >= RULES.srfPartialCautionFt) floor = 1;
    }
    if (hazard) floor = Math.max(floor, 1);
    // An hour with no wave reading takes the surf forecast as its wave reading when there is one.
    for (const h of hours) {
      if (h.level === null && !srf) continue;
      h.level = Math.max(h.level ?? 0, floor);
    }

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
      if ((verdict === 'GO' || verdict === 'GO_EARLY') && spot.skill === 'experienced') verdict = 'EXPERIENCED';
    }

    // Explain with the strongest signals, in plain words.
    const peak = hours.filter((h) => h.wave).reduce((a, b) => (!a || b.wave.ft > a.wave.ft ? b : a), null);
    if (peak && verdict !== 'NO_CALL') {
      const pdir = nearest(input.swan, peak.ms)?.dir;
      const dir = finite(pdir) ? ` from the ${degCompass(pdir)}` : '';
      const rel = finite(peak.wave.pct) ? (peak.wave.pct >= RULES.roughPct ? ', bigger than nine days in ten on this coast' : peak.wave.pct >= RULES.calmPct ? ', bigger than usual for this coast' : peak.wave.pct < 40 ? ', smaller than usual for this coast' : ', about normal for this coast') : '';
      reasons.push(`Waves just offshore peak near ${peak.wave.ft.toFixed(1)} ft${dir}${rel}${peak.wave.longPeriod ? '; long-period swell surges harder than it looks' : ''}.`);
    }
    if (srf && !surfAlert) reasons.push(`NWS surf forecast for ${spot.nwsFacing.toLowerCase()}-facing shores: ${srf.lowFt} to ${srf.highFt} ft${floor && spot.shelter === 'sheltered' ? '; this spot is sheltered from much of it' : ''}.`);
    const windy = hours.find((h) => h.wind && h.wind.level > 0);
    if (windy) {
      const mph = Math.round(windy.wind.mph), at = hourLabel(windy.hour);
      if ((windy.wind.onshore ?? 0) > 5) reasons.push(`Wind blowing onto this shore builds to about ${mph} mph by ${at}, which chops the surface and stirs up the water.`);
      else reasons.push(`Strong wind, about ${mph} mph by ${at}, blows off this shore and can push swimmers and kayaks out to sea.`);
    }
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

  return { RULES, SPOTS, BASES, miles, nearestCalm, CLIMATOLOGY, LABEL, percentile, hstYmd, hstHour, hourMs, addDays, hourLabel, onshoreMph, parseNwsMph, compassDeg, degCompass, nearest, waveLevel, windLevel, alertsFor, tideNotes, daysAfterFullMoon, boxJellyWindow, longestRun, decideSpot, rank, windowText };
});
