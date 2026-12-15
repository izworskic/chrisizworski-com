/* Michigan Paddling Map: rivers today, launches, take-outs and float trips downstream.
   Reads the weekly paddle data (GitHub data branch) and live USGS readings in the browser.
   Saved rivers stay in this browser only. No server function. */
(function () {
  'use strict';
  const RR = window.PaddleRiverRead;
  const FP = window.PaddleFloatPlanner;
  const DATA = RR.DATA;
  const TOOL = 'michigan-paddling-map';
  const SAVE_KEY = 'ciz:paddling-map:rivers:v1';
  const LIVE_MS = 10 * 60 * 1000;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, one, many) => n.toLocaleString() + ' ' + (n === 1 ? one : (many || one + 's'));
  const KIND = {
    'carry-down': 'Carry-down launch for canoes and kayaks',
    'put-in-take-out': 'Canoe and kayak access',
    'put-in': 'Put-in only',
    'take-out': 'Take-out only',
    ramp: 'Boat ramp',
  };
  const ACCESS = { yes: 'Public access', customers: 'Customers only (livery or campground)', unknown: 'Access not stated; check before you go' };
  const HAZ = { dam: 'Dam', weir: 'Weir', waterfall: 'Waterfall' };
  // Short words for the river list; the full wording stays in the river read.
  const SHORT = { 'very-low': 'Very low', low: 'Low', typical: 'Typical', high: 'High', 'very-high': 'Very high', ice: 'Ice', unknown: 'No reading' };
  const GUIDES = {
    'Au Sable River': ['/au-sable-river/', 'Au Sable River guide: floats, access, fishing and camping'],
    'Manistee River': ['/manistee-river-map/', 'Manistee River map and trip planner'],
  };
  const clock = (d) => d ? d.toLocaleTimeString('en-US', { timeZone: 'America/Detroit', hour: 'numeric', minute: '2-digit' }) : '';
  const day = (d) => d ? d.toLocaleDateString('en-US', { timeZone: 'America/Detroit', weekday: 'short', month: 'short', day: 'numeric', ...(Date.now() - d > 300 * 864e5 ? { year: 'numeric' } : {}) }) : '';
  const hrs = (h) => (h < 1 ? Math.round(h * 60) + ' min' : h.toFixed(1).replace(/\.0$/, '') + ' h');
  const track = (name, params) => { try { if (typeof window.gtag === 'function') window.gtag('event', name, { tool_id: TOOL, ...(params || {}) }); } catch (_) { /* analytics off */ } };

  const state = {
    floatsOk: true, sites: [], byId: {}, floats: {}, hazards: [], gauges: {}, filter: 'trips', selected: null, selectedRead: null, view: 'rivers', river: null, takeOut: null,
    markers: new Map(), layer: null, hazardLayer: null, map: null, rivers: new Map(), board: null, live: {}, liveAt: {}, boardAt: 0, dayNormals: null, names: {}, prevSeen: null, loadedAt: Date.now(), allRivers: false, updatedNote: '',
  };

  async function getJson(url) {
    const r = await fetch(url, { cache: 'default' });
    if (!r.ok) throw new Error(url.split('/').pop() + ': HTTP ' + r.status);
    return r.json();
  }

  // ---- Names: an unnamed access point gets its place on the river instead of a bare "Unnamed".
  function buildNames() {
    const below = {}; // unnamed take-out -> nearest named put-in upstream
    for (const [from, entry] of Object.entries(state.floats)) {
      const p = state.byId[from];
      if (!p?.name) continue;
      for (const l of entry.legs) {
        const t = state.byId[l.to];
        if (t && !t.name && (!below[l.to] || l.km < below[l.to].km)) below[l.to] = { km: l.km, name: p.name };
      }
    }
    const mi = (km) => (Math.round(km * 0.621371 * 10) / 10).toFixed(1);
    for (const s of state.sites) {
      if (s.name) continue;
      const base = s.kind === 'ramp' ? 'Unnamed boat ramp' : 'Unnamed access';
      const up = below[s.id];
      const down = (state.floats[s.id]?.legs || []).find((l) => state.byId[l.to]?.name);
      // Plain text; escaped where it is shown.
      state.names[s.id] = up ? base + ', ' + mi(up.km) + ' mi below ' + up.name : down ? base + ', ' + mi(down.km) + ' mi above ' + state.byId[down.to].name : base;
    }
  }
  const siteName = (s) => s?.name || state.names[s?.id] || 'Unnamed ' + (s?.kind === 'ramp' ? 'boat ramp' : 'access');

  const riverKey = (n) => String(n || '').toUpperCase().replace(/\bSAINT\b/g, 'ST').replace(/\b(RIVER|R|CREEK|CR)\b/g, '').replace(/[^A-Z]/g, '');
  const km = (a, b) => { const R = 6371, t = Math.PI / 180, dLa = (b.lat - a.lat) * t, dLo = (b.lon - a.lon) * t; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  // The launch's matched gauge, unless it has stopped reporting and a reporting gauge on the
  // same river sits within 60 km: then the nearest of those.
  function gaugeFor(s) {
    const g = s.gauge;
    if (!g?.id || state.gauges[g.id]?.reportingRecently !== false) return g || null;
    const key = riverKey(s.water?.name);
    const alt = Object.values(state.gauges).filter((x) => x.reportingRecently && key && riverKey(x.river) === key && Number.isFinite(x.lat))
      .map((x) => ({ id: x.id, distanceKm: Math.round(km(s, x) * 10) / 10 })).filter((x) => x.distanceKm <= 60).sort((a, b) => a.distanceKm - b.distanceKm)[0];
    return alt || g;
  }

  // ---- Rivers: group launches by river and pick the gauge most of its launches read from.
  function buildRivers() {
    for (const s of state.sites) {
      const name = s.water?.type === 'river' ? s.water?.name : null;
      if (!name) continue;
      const r = state.rivers.get(name) || { name, sites: [], tripSites: [], gaugeVotes: {} };
      r.sites.push(s.id);
      if (state.floats[s.id]) r.tripSites.push(s.id);
      const sg = gaugeFor(s); if (sg?.id) r.gaugeVotes[sg.id] = (r.gaugeVotes[sg.id] || 0) + (state.floats[s.id] ? 2 : 1);
      state.rivers.set(name, r);
    }
    // A gauge that still reports and has a normal range beats a closer one that does not; a
    // same-river gauge no launch was matched to is a candidate too (the weekly match can lag).
    const byKey = {};
    for (const g of Object.values(state.gauges)) (byKey[riverKey(g.river)] ??= []).push(g.id);
    const rank = (id) => (state.gauges[id]?.reportingRecently !== false ? 2 : 0) + (state.gauges[id]?.normals ? 1 : 0);
    for (const r of state.rivers.values()) {
      const cands = new Set([...Object.keys(r.gaugeVotes), ...(byKey[riverKey(r.name)] || [])]);
      r.gaugeId = [...cands].sort((a, b) => rank(b) - rank(a) || (r.gaugeVotes[b] || 0) - (r.gaugeVotes[a] || 0))[0] || null;
      r.tripSites.sort((a, b) => state.floats[b].legs.length - state.floats[a].legs.length || siteName(state.byId[a]).localeCompare(siteName(state.byId[b])));
    }
  }
  function gaugePlace(id) {
    const n = state.gauges[id]?.name || '';
    const m = n.match(/\b(AT|NEAR|NR|BELOW|BL|ABOVE|AB)\s+(.+?)(?:,\s*MI)?$/i);
    if (!m) return '';
    const lead = { NEAR: 'near', NR: 'near', BELOW: 'below', BL: 'below', ABOVE: 'above', AB: 'above' }[m[1].toUpperCase()] || 'at';
    return lead + ' ' + m[2].toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // ---- Live readings, shared by the river list and the launch panel.
  async function loadLive(ids, force = false) {
    const now = Date.now();
    const missing = [...new Set(ids)].filter((id) => id && (force || !(now - (state.liveAt[id] || 0) < LIVE_MS)));
    if (!missing.length) return;
    const chunks = [];
    for (let i = 0; i < missing.length; i += 50) chunks.push(missing.slice(i, i + 50));
    const results = await Promise.allSettled(chunks.map((c) => getJson(RR.latestUrl(c))));
    results.forEach((r, i) => {
      if (r.status !== 'fulfilled') return;
      let parsed;
      try { parsed = RR.parseLatest(r.value); } catch (_) { return; }
      for (const id of chunks[i]) { state.live[id] = parsed[id] ? { ...parsed[id], gaugeId: id } : null; state.liveAt[id] = Date.now(); }
    });
  }

  async function loadDayNormals(ids) {
    const md = RR.monthDay();
    if (state.dayNormals?.date === md) return state.dayNormals;
    try {
      const d = await getJson(DATA + 'normals-day/' + md + '.json');
      state.dayNormals = { date: md, gauges: d.gauges || {} };
    } catch (_) {
      // Data published before the per-date files: read each gauge's own normals file instead.
      const got = await Promise.allSettled(ids.map((id) => getJson(RR.normalsFileUrl(id))));
      const gauges = {};
      got.forEach((g, i) => { const row = g.status === 'fulfilled' ? g.value?.days?.[md] : null; if (row) gauges[ids[i]] = row; });
      state.dayNormals = { date: md, gauges };
    }
    return state.dayNormals;
  }

  function readGauge(id) {
    const md = state.dayNormals?.date || RR.monthDay();
    const row = state.dayNormals?.gauges?.[id];
    const read = RR.readGauge({ live: state.live[id] || null, normals: row ? { days: { [md]: row } } : null });
    read.gaugeId = id;
    return read;
  }

  async function readFor(gaugeId) {
    if (!gaugeId) return null;
    if (!state.dayNormals) await loadDayNormals([gaugeId]);
    if (!state.dayNormals.gauges[gaugeId]) {
      try { const n = await getJson(RR.normalsFileUrl(gaugeId)); const row = n?.days?.[state.dayNormals.date]; if (row) state.dayNormals.gauges[gaugeId] = row; } catch (_) { /* no normals */ }
    }
    await loadLive([gaugeId]);
    return readGauge(gaugeId);
  }

  // ---- Last seven days of flow at one gauge, for a rising or falling line and a small chart.
  const CONTINUOUS = 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items';
  const trends = {};
  async function trendFor(gaugeId) {
    const hit = trends[gaugeId];
    if (hit && Date.now() - hit.at < LIVE_MS) return hit.value;
    let value = null;
    try {
      const q = new URLSearchParams({ f: 'json', skipGeometry: 'true', properties: 'value,time', monitoring_location_id: 'USGS-' + gaugeId, parameter_code: '00060', time: 'P7D', limit: '2000' });
      const j = await getJson(CONTINUOUS + '?' + q);
      const pts = (j.features || []).map((f) => ({ t: Date.parse(f.properties?.time), v: Number(f.properties?.value) }))
        .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v) && p.v >= 0 && p.t <= Date.now() + 300000).sort((a, b) => a.t - b.t);
      if (pts.length >= 8 && Date.now() - pts[pts.length - 1].t < RR.MAX_AGE_MS) {
        const last = pts[pts.length - 1];
        const dayAgo = pts.reduce((best, p) => (Math.abs(p.t - (last.t - 864e5)) < Math.abs(best.t - (last.t - 864e5)) ? p : best), pts[0]);
        const usable = Math.abs(dayAgo.t - (last.t - 864e5)) < 3 * 3600e3 && dayAgo.v > 0;
        const change = usable ? (last.v - dayAgo.v) / dayAgo.v : null;
        const dir = change == null ? null : change > 0.1 ? 'rising' : change < -0.1 ? 'falling' : 'steady';
        value = { pts, dir, change };
      }
    } catch (_) { value = null; }
    trends[gaugeId] = { at: Date.now(), value };
    return value;
  }

  function trendLine(t) {
    if (!t?.dir) return '';
    const pct = Math.round(Math.abs(t.change) * 100);
    return t.dir === 'steady' ? 'Steady over the last 24 hours.' : (t.dir === 'rising' ? 'Rising: up ' : 'Falling: down ') + pct + '% from this time yesterday.';
  }

  // Seven-day flow line with today's typical range shaded, drawn as inline SVG.
  function chartHtml(t, read) {
    if (!t?.pts?.length) return '';
    const W = 320, H = 84, P = 4;
    const t0 = t.pts[0].t, t1 = t.pts[t.pts.length - 1].t;
    const lo = read?.range ? read.range.p25 : null, hi = read?.range ? read.range.p75 : null;
    const vals = t.pts.map((p) => p.v).concat(lo != null ? [lo, hi] : []);
    const vmin = Math.min(...vals) * 0.95, vmax = Math.max(...vals) * 1.05 || 1;
    const x = (tt) => P + ((tt - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
    const y = (v) => H - P - ((v - vmin) / Math.max(1e-9, vmax - vmin)) * (H - 2 * P);
    const step = Math.max(1, Math.floor(t.pts.length / 160));
    const line = t.pts.filter((_, i) => i % step === 0 || i === t.pts.length - 1).map((p, i) => (i ? 'L' : 'M') + x(p.t).toFixed(1) + ' ' + y(p.v).toFixed(1)).join(' ');
    const band = lo != null ? `<rect x="${P}" y="${y(hi).toFixed(1)}" width="${W - 2 * P}" height="${Math.max(1, y(lo) - y(hi)).toFixed(1)}" class="chart-band"></rect>` : '';
    const label = `Flow over the last 7 days${t.dir ? ', ' + t.dir : ''}${lo != null ? ', with today\'s typical range shaded' : ''}.`;
    return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" preserveAspectRatio="none">${band}<path d="${line}" class="chart-line"></path><circle cx="${x(t1).toFixed(1)}" cy="${y(t.pts[t.pts.length - 1].v).toFixed(1)}" r="3.5" class="chart-dot"></circle></svg><figcaption>Last 7 days${lo != null ? '; shaded band is the typical range for today' : ''}</figcaption></figure>`;
  }

  // ---- The river list (default panel) and the summary at the top.
  async function loadBoard(force = false) {
    const list = [...state.rivers.values()].filter((r) => r.tripSites.length && r.gaugeId);
    const ids = list.map((r) => r.gaugeId);
    await loadDayNormals(ids);
    await loadLive(ids, force);
    state.boardAt = Date.now();
    const rows = list.map((r) => ({ river: r, read: readGauge(r.gaugeId) }));
    const compared = (x) => (['unknown'].includes(x.read.band.key) ? 0 : 1);
    rows.sort((a, b) => compared(b) - compared(a) || b.river.tripSites.length - a.river.tripSites.length || a.river.name.localeCompare(b.river.name));
    const count = (keys) => rows.filter((x) => keys.includes(x.read.band.key)).length;
    const latest = rows.map((x) => (x.read.flow.state === 'fresh' ? Date.parse(x.read.flow.at) : NaN)).filter(Number.isFinite).sort((a, b) => b - a)[0];
    state.board = {
      rows,
      at: latest ? new Date(latest) : null,
      typical: count(['typical']), low: count(['low', 'very-low']), high: count(['high', 'very-high']), ice: count(['ice']), none: rows.filter((x) => x.read.band.key === 'unknown' && x.read.flow.cfs == null).length, noNormal: rows.filter((x) => x.read.band.key === 'unknown' && x.read.flow.cfs != null).length,
      ungauged: [...state.rivers.values()].filter((r) => r.tripSites.length && !r.gaugeId).length,
    };
    renderSummary();
    refreshFinderConditions();
    renderMine();
    drawMarkers();
    if (state.view === 'rivers') renderRivers();
  }

  function renderSummary() {
    const b = state.board;
    if (!b) return;
    $('answer-label').textContent = 'Michigan rivers today';
    if (!b.rows.some((x) => x.read.flow.state !== 'missing')) {
      $('answer-value').textContent = 'River gauges did not answer';
      $('answer-sub').textContent = 'Launches and float trips still work. Reload in a few minutes for the river levels.';
      $('answer-mix').innerHTML = '';
      return;
    }
    const parts = [];
    if (b.typical) parts.push(b.typical + ' running typical');
    if (b.low) parts.push(b.low + ' low');
    if (b.high) parts.push(b.high + ' high');
    $('answer-value').textContent = parts.length ? parts.join(', ') : 'No river compared to normal right now';
    $('answer-sub').textContent = `${b.rows.length} rivers with float trips · USGS readings${b.at ? ' as of ' + clock(b.at) : ''}`;
    // One bar, one segment per group, so the mix reads at a glance; the legend carries the counts.
    const segs = [['typical', b.typical, 'typical'], ['low', b.low, 'low'], ['high', b.high, 'high'], ['ice', b.ice, 'iced'], ['none', b.none + b.noNormal, 'no comparison today']].filter((x) => x[1]);
    const label = segs.map((x) => x[1] + ' ' + x[2]).join(', ');
    $('answer-mix').innerHTML = `<div class="mix" role="img" aria-label="${esc(label)}">${segs.map((x) => `<span class="mix-${x[0]}" style="flex:${x[1]}"></span>`).join('')}</div><p class="mix-key">${segs.map((x) => `<span><i class="mix-${x[0]}"></i>${esc(x[1] + ' ' + x[2])}</span>`).join('')}</p>`;
  }

  function pill(read) {
    const pct = read.band.percentOfMedian != null ? ` ${read.band.percentOfMedian}%` : '';
    const word = read.band.key === 'unknown' && read.flow.cfs != null ? Math.round(read.flow.cfs).toLocaleString() + ' cfs' : SHORT[read.band.key] || 'No reading';
    return `<span class="pill band-${esc(read.band.key)}">${esc(word)}${esc(pct)}</span>`;
  }

  function renderRivers() {
    state.view = 'rivers';
    state.river = null;
    const b = state.board;
    if (!b) { $('panel').innerHTML = `<section class="rivers"><p class="eyebrow">Rivers today</p><h2>Reading the river gauges&hellip;</h2><p class="fine" id="updated">${esc(state.updatedNote)}</p></section>`; return; }
    const rows = state.allRivers ? b.rows : b.rows.slice(0, 10);
    $('panel').innerHTML = `<section class="rivers">
      <p class="eyebrow">Rivers today</p>
      <h2>How each river compares to normal</h2>
      <p class="muted">Today's flow as a share of what's usual for ${esc(day(new Date()))}. Pick a river for its launches and float trips.</p>
      <ul class="board">${rows.map((x) => `<li><button type="button" class="river-row" data-river="${esc(x.river.name)}"><span class="rr-name">${esc(x.river.name)}<small>${esc([gaugePlace(x.river.gaugeId), plural(x.river.tripSites.length, 'launch', 'launches')].filter(Boolean).join(' · '))}</small></span>${pill(x.read)}</button></li>`).join('')}</ul>
      ${b.rows.length > 10 ? `<button type="button" class="btn" id="more-rivers" aria-expanded="${state.allRivers}">${state.allRivers ? 'Show the top 10' : 'Show all ' + b.rows.length + ' rivers'}</button>` : ''}
      <p class="fine">Typical is the middle half of past flows for this date, read at the gauge most of the river's launches use. ${b.ungauged ? esc(plural(b.ungauged, 'more river')) + ' with float trips ' + (b.ungauged === 1 ? 'has' : 'have') + ' no gauge and show on the map only.' : ''}</p>
      <p class="fine" id="updated">${esc(state.updatedNote)}</p>
    </section>`;
    for (const btn of $('panel').querySelectorAll('.river-row')) btn.addEventListener('click', () => openRiver(btn.dataset.river));
    $('more-rivers')?.addEventListener('click', () => { state.allRivers = !state.allRivers; renderRivers(); });
  }

  function showRivers() {
    state.selected = null;
    clearTakeOut();
    history.replaceState(null, '', location.pathname);
    highlight();
    renderRivers();
  }

  // ---- Saved rivers, kept in this browser only.
  function loadSaved() { try { const v = JSON.parse(localStorage.getItem(SAVE_KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.river === 'string') : []; } catch (_) { return []; } }
  function storeSaved(list) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(list.slice(0, 12))); return true; } catch (_) { return false; } }
  const isSaved = (river) => loadSaved().some((x) => x.river === river);
  function snapshot(river) {
    const r = state.rivers.get(river);
    if (!r?.gaugeId || !state.board) return null;
    const read = readGauge(r.gaugeId);
    return read.flow.at ? { band: read.band.key, at: read.flow.at } : null;
  }
  function toggleSave(river) {
    const list = loadSaved();
    const had = list.some((x) => x.river === river);
    const ok = storeSaved(had ? list.filter((x) => x.river !== river) : [...list, { river, savedAt: new Date().toISOString(), last: snapshot(river) }]);
    if (!ok) return 'This browser is not letting the page save anything.';
    track(had ? 'paddle_river_unsave' : 'paddle_river_save');
    renderMine(false);
    return had ? `${river} removed from your rivers.` : `${river} saved. It will be at the top of this page with what changed when you come back.`;
  }

  // Since your last visit: one line per saved river, then remember today's reading.
  function renderMine(advance = true) {
    const saved = loadSaved();
    const box = $('mine');
    if (!saved.length) { box.hidden = true; box.innerHTML = ''; return; }
    // Compare with what was stored when this visit began, so the line stays true all visit.
    if (advance && state.board && !state.prevSeen) state.prevSeen = Object.fromEntries(saved.map((x) => [x.river, x.last]));
    const rows = saved.map((x) => {
      const r = state.rivers.get(x.river);
      const last = state.prevSeen && x.river in state.prevSeen ? state.prevSeen[x.river] : x.last;
      const read = r?.gaugeId && state.board ? readGauge(r.gaugeId) : null;
      let change;
      if (!r?.gaugeId) change = 'No gauge on this river';
      else if (!read) change = 'Reading the gauge…';
      else if (Date.parse(x.savedAt) >= state.loadedAt) change = 'Saved on this visit';
      else if (!last?.at || !read.flow.at) change = 'First check since you saved it';
      else if (last.at === read.flow.at) change = 'No new reading since your last visit';
      else if (last.band === read.band.key) change = `Same as on ${day(new Date(last.at))}`;
      else change = `Was ${(SHORT[last.band] || 'no reading').toLowerCase()} on ${day(new Date(last.at))}`;
      return `<li><button type="button" class="river-row" data-river="${esc(x.river)}"><span class="rr-name">${esc(x.river)}<small>${esc(change)}</small></span>${read ? pill(read) : ''}</button></li>`;
    }).join('');
    box.hidden = false;
    box.innerHTML = `<h2>Your rivers</h2><ul class="board">${rows}</ul><p class="fine">Saved in this browser only. <button type="button" class="linkish" id="clear-mine">Clear saved rivers</button></p>`;
    for (const btn of box.querySelectorAll('.river-row')) btn.addEventListener('click', () => openRiver(btn.dataset.river));
    $('clear-mine').addEventListener('click', () => { storeSaved([]); renderMine(false); rerender(); });
    if (advance && state.board) storeSaved(saved.map((x) => ({ ...x, last: snapshot(x.river) || x.last })));
  }

  // ---- Map
  // Launches with trips take their river's level today; other launches keep their kind.
  const LEVEL = { typical: '#1f8a5b', low: '#c98a12', 'very-low': '#c98a12', high: '#b8432f', 'very-high': '#b8432f', ice: '#4a87c0' };
  function riverLevel(s) {
    const r = s.water?.type === 'river' ? state.rivers.get(s.water.name) : null;
    return r?.gaugeId && state.board ? readGauge(r.gaugeId).band.key : null;
  }
  function colorFor(s) {
    if (state.floats[s.id]) return LEVEL[riverLevel(s)] || '#0a6c86';
    if (s.carryDown || s.kind === 'carry-down' || s.kind === 'put-in-take-out' || s.kind === 'put-in') return '#7a5aa6';
    return s.water?.type === 'river' ? '#6b7f88' : '#9aa9b0';
  }

  function visible(s) {
    if (state.filter === 'trips') return !!state.floats[s.id];
    if (state.filter === 'paddle') return s.kind !== 'ramp' || s.carryDown;
    return true;
  }

  function drawMarkers() {
    state.layer.clearLayers();
    state.markers.clear();
    let n = 0;
    for (const s of state.sites) {
      if (!visible(s)) continue;
      n++;
      const m = L.circleMarker([s.lat, s.lon], { radius: 5, weight: 1, color: '#fff', fillColor: colorFor(s), fillOpacity: 0.9 });
      m.bindTooltip(esc(siteName(s)) + (s.water?.name ? ' · ' + esc(s.water.name) : ''));
      m.on('click', () => select(s.id, { pan: false }));
      m.addTo(state.layer);
      state.markers.set(s.id, m);
    }
    $('count').textContent = n.toLocaleString() + ' shown';
    highlight();
  }

  function highlight() {
    const river = state.view === 'rivers' ? null : state.river;
    for (const [mid, m] of state.markers) {
      const s = state.byId[mid];
      const sel = mid === state.selected;
      const on = sel || (river && s.water?.name === river);
      const trip=Boolean(state.takeOut);
      const endpoint=trip&&(mid===state.selected||mid===state.takeOut);
      m.setStyle({radius:endpoint?4:sel?9:on&&!trip?6:trip?3:5,weight:endpoint?0:sel?3:on&&!trip?2:1,color:on?'#193d35':'#fff',fillOpacity:endpoint ? 0 : trip ? (on ? .46 : .17) : river && !on ? .35 : .9,opacity:endpoint ? 0 : trip ? .45 : 1});
    }
  }

  function drawHazards() {
    state.hazardLayer.clearLayers();
    if (state.map.getZoom() < 10) return;
    const b = state.map.getBounds();
    for (const h of state.hazards) {
      if (!b.contains([h.lat, h.lon])) continue;
      L.circleMarker([h.lat, h.lon], { radius: 4, weight: 2, color: '#b8432f', fillColor: '#fff', fillOpacity: 1 })
        .bindTooltip(esc(HAZ[h.kind] || 'Hazard') + (h.name ? ': ' + esc(h.name) : ''))
        .addTo(state.hazardLayer);
    }
  }

  function setFilter(f) {
    state.filter = f;
    for (const b of document.querySelectorAll('[data-filter]')) b.setAttribute('aria-pressed', String(b.dataset.filter === f));
    drawMarkers();
  }

  // ---- Panel pieces
  function readHtml(gaugeId, read, distanceKm, trend) {
    if (!gaugeId) return '';
    if (!read) return '<p class="muted">Reading the gauge&hellip;</p>';
    const pct = read.band.percentOfMedian != null ? ` (${read.band.percentOfMedian}% of the usual for ${day(new Date())})` : '';
    const cfs = read.flow.cfs != null && read.flow.at ? `${Math.round(read.flow.cfs).toLocaleString()} cubic feet per second at ${clock(new Date(read.flow.at))}` : '';
    const last = !cfs && read.flow.at ? `Last reported ${day(new Date(read.flow.at))} at ${clock(new Date(read.flow.at))}.` : '';
    const place = gaugePlace(gaugeId);
    const where = ['USGS gauge ' + (place || gaugeId), distanceKm != null ? (Math.round(distanceKm * 0.621371 * 10) / 10).toFixed(1) + ' mi from this launch' : ''].filter(Boolean).join(' · ');
    const temp = read.tempF != null ? `<p><strong>Water ${esc(Math.round(read.tempF))}°F.</strong> ${esc(read.coldWater.label.replace(/^[^:]+:\s*/, '').replace(/^\w/, (c) => c.toUpperCase()))}</p><p><strong>Trout:</strong> ${esc(read.trout.label)}</p>` : '';
    return `<div class="read band-${esc(read.band.key)}">
      <p class="read-band"><strong>${esc(read.band.label)}</strong>${esc(pct)}</p>
      ${read.band.paddle ? `<p>${esc(read.band.paddle)}</p>` : ''}
      ${trend?.dir && read.flow.state === 'fresh' ? `<p class="trend trend-${esc(trend.dir)}"><strong>${esc(trendLine(trend))}</strong></p>` : ''}
      ${read.flow.state === 'fresh' ? chartHtml(trend, read) : ''}
      ${cfs || last ? `<p class="muted">${esc(cfs || last)}${read.range?.shortRecord ? ' · short gauge record, so the normal range is rough' : ''}</p>` : ''}
      ${temp}
      <p class="fine">${esc(where)} · <a href="https://waterdata.usgs.gov/monitoring-location/USGS-${encodeURIComponent(gaugeId)}/" rel="noopener" data-out="usgs">gauge page</a>${read.tempF == null ? ' · this gauge does not report water temperature' : ''}</p>
    </div>`;
  }

  function tripsHtml(site, read) {
    const entry = state.floats[site.id];
    if (!state.floatsOk) return '<p class="muted">Float trips could not load right now. Reload the page in a minute.</p>';
    if (!entry) return site.water?.type === 'river' ? '<p class="muted">No mapped take-out downstream within 60 km of this launch.</p>' : '';
    const plan = FP.planFloats({ putIn: site, entry, sitesById: state.byId, read });
    const rows = plan.legs.map((l) => {
      const haz = l.hazards.map((h) => `<li class="haz">${esc(HAZ[h.kind] || 'Hazard')}${h.name ? ' (' + esc(h.name) + ')' : ''} at mile ${esc(h.miles)}: ${esc(h.advice)}</li>`).join('');
      const access = l.publicAccess !== 'yes' ? `<li class="muted">${esc(ACCESS[l.publicAccess] || ACCESS.unknown)}</li>` : '';
      const late = l.latestStart ? (l.fitsDaylight ? `start by ${clock(l.latestStart)} to finish before sunset` : 'too late today to finish before sunset') : '';
      const to = state.byId[l.to];
      return `<li class="trip"><button type="button" class="trip-to" data-to="${esc(l.to)}" aria-pressed="false"><span class="trip-name">${esc(l.name || siteName(to))}</span><span class="trip-miles">${esc(l.miles)} mi</span></button>
        <p class="trip-time">${hrs(l.hours.fast)} to ${hrs(l.hours.slow)}${late ? ' · ' + esc(late) : ''}</p>${haz || access ? `<ul>${haz}${access}</ul>` : ''}</li>`;
    }).join('');
    return `<p class="muted">${esc(plan.flowNote)} Sunset ${esc(clock(plan.sunset))}. Times assume ${esc(plan.pace)}. Pick a take-out to see it on the map and share the float.</p><ol class="trips">${rows}</ol><p class="fine">${esc(plan.disclaimer)}</p>`;
  }

  function detailsHtml(s) {
    const d = s.details || {};
    const bits = [];
    if (d.rampLanes) bits.push(plural(d.rampLanes, 'ramp lane'));
    if (d.trailerParking) bits.push(plural(d.trailerParking, 'trailer space'));
    if (d.carParking) bits.push(plural(d.carParking, 'car space'));
    if (d.toilets) bits.push('toilets');
    if (d.recreationPassport === 'Yes') bits.push('Recreation Passport required');
    if (d.accessiblePier === 'Yes') bits.push('accessible pier');
    return bits.length ? `<p class="muted">${esc(bits.join(' · '))}</p>` : '';
  }

  // A launch pin is a published record, not a verified arrival point, so this is a location
  // search, never turn-by-turn directions (docs/VISITOR_GOOGLE_MAPS_STANDARD.md).
  function mapsLink(s) {
    const VML = window.VisitorMapLinks;
    if (!VML) return null;
    return VML.featureSearch({ role: s.sources?.includes('dnr') ? 'parking-reference' : 'natural-feature', lat: s.lat, lng: s.lon });
  }

  const saveLabel = (river, on) => (on ? '★ Saved to your rivers' : '☆ Save ' + river);
  function saveButton(river) {
    if (!river || !state.rivers.has(river)) return '';
    const on = isSaved(river);
    return `<button type="button" class="btn save" id="save-river" data-river="${esc(river)}" aria-pressed="${on}">${esc(saveLabel(river, on))}</button>`;
  }

  function guideHtml(river) {
    const g = GUIDES[river];
    return g ? `<p class="handoff">More on this river: <a href="${esc(g[0])}" data-out="guide">${esc(g[1])}</a></p>` : '';
  }

  const feedbackHtml = () => '<div class="feedback" id="feedback"><p>Did this answer your question?</p><button type="button" class="btn" data-answer="yes">Yes</button><button type="button" class="btn" data-answer="no">No</button></div>';

  function wirePanel() {
    const panel = $('panel');
    for (const b of panel.querySelectorAll('.trip-to')) b.addEventListener('click', () => showTakeOut(b.dataset.to));
    for (const b of panel.querySelectorAll('.site-row')) b.addEventListener('click', () => select(b.dataset.id, { pan: true }));
    panel.querySelector('#back-rivers')?.addEventListener('click', showRivers);
    panel.querySelector('#back-river')?.addEventListener('click', (e) => openRiver(e.currentTarget.dataset.river));
    panel.querySelector('#save-river')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      $('panel-note').textContent = toggleSave(btn.dataset.river);
      const on = isSaved(btn.dataset.river);
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = saveLabel(btn.dataset.river, on);
    });
    panel.querySelector('#share')?.addEventListener('click', share);
    for (const b of panel.querySelectorAll('#feedback [data-answer]')) b.addEventListener('click', () => {
      track('answer_feedback', { answer: b.dataset.answer, reason: '', state: state.view === 'launch' ? 'selected-launch' : 'selected-river' });
      $('feedback').innerHTML = '<p role="status">Thanks. That helps decide what to improve next.</p>';
    });
    for (const a of panel.querySelectorAll('a[data-out]')) a.addEventListener('click', () => track(a.dataset.out === 'guide' ? 'tool_handoff' : 'source_open', { target: a.dataset.out, transport_type: 'beacon' }));
  }

  function rerender() {
    if (state.view === 'launch' && state.selected) renderLaunch(state.byId[state.selected], state.selectedRead);
    else if (state.view === 'river' && state.river) openRiver(state.river, { fit: false, scroll: false });
    else renderRivers();
  }

  // ---- River view
  async function openRiver(name, { fit = true, scroll = true } = {}) {
    const r = state.rivers.get(name);
    if (!r) return;
    state.view = 'river';
    state.river = name;
    state.selected = null;
    clearTakeOut();
    if (fit) {
      track('paddle_river_open');
      if (state.filter === 'trips' && !r.tripSites.length) setFilter('paddle');
      const pts = (r.tripSites.length ? r.tripSites : r.sites).map((id) => state.byId[id]).map((s) => [s.lat, s.lon]);
      if (pts.length) state.map.fitBounds(L.latLngBounds(pts).pad(0.15));
      history.replaceState(null, '', '?river=' + encodeURIComponent(name));
    }
    highlight();
    const list = r.tripSites.length ? r.tripSites : r.sites;
    const others = r.sites.length - r.tripSites.length;
    const paint = (read) => {
      $('panel').innerHTML = `<article class="river">
      <p class="crumbline"><button type="button" class="linkish" id="back-rivers">&larr; All rivers today</button></p>
      <p class="eyebrow">River</p>
      <h2>${esc(name)}</h2>
      <div class="actions">${saveButton(name)}</div><p class="note" id="panel-note" aria-live="polite"></p>
      <h3>The river today</h3>
      ${r.gaugeId ? readHtml(r.gaugeId, read, null, trends[r.gaugeId]?.value) : '<p class="muted">No river gauge on this river, so there is no flow read. Check the river before you launch.</p>'}
      <h3>${r.tripSites.length ? 'Launches with float trips' : 'Launches'}</h3>
      <ul class="sites">${list.slice(0, 40).map((id) => { const s = state.byId[id]; return `<li><button type="button" class="site-row" data-id="${esc(id)}"><span>${esc(siteName(s))}</span><small>${state.floats[id] ? esc(plural(state.floats[id].legs.length, 'take-out')) + ' downstream' : esc(KIND[s.kind] || 'Launch')}</small></button></li>`; }).join('')}</ul>
      ${list.length > 40 ? `<p class="fine">${list.length - 40} more on the map.</p>` : ''}
      ${others > 0 && r.tripSites.length ? `<p class="fine">${esc(plural(others, 'more launch', 'more launches'))} on this river ${others === 1 ? 'has' : 'have'} no mapped take-out downstream; switch the map to Canoe and kayak or All launches to see ${others === 1 ? 'it' : 'them'}.</p>` : ''}
      ${guideHtml(name)}
      ${feedbackHtml()}
    </article>`;
      wirePanel();
    };
    const cached = r.gaugeId && state.board && state.live[r.gaugeId] !== undefined ? readGauge(r.gaugeId) : null;
    paint(cached);
    if (scroll) scrollPanel();
    let read = cached;
    if (r.gaugeId && !cached) {
      read = await readFor(r.gaugeId).catch(() => null);
      if (state.view === 'river' && state.river === name) paint(read);
    }
    if (r.gaugeId && !trends[r.gaugeId]) {
      await trendFor(r.gaugeId);
      if (state.view === 'river' && state.river === name) paint(read);
    }
  }

  // ---- Launch view
  function renderLaunch(s, read) {
    const src = (s.sources || []).map((x) => (x === 'dnr' ? 'Michigan DNR' : 'OpenStreetMap')).join(' and ');
    const river = s.water?.type === 'river' ? s.water?.name : null;
    const link = mapsLink(s);
    $('panel').innerHTML = `<article class="site">
      <p class="crumbline"><button type="button" class="linkish" id="back-rivers">&larr; All rivers today</button>${river && state.rivers.has(river) ? ` <span aria-hidden="true">/</span> <button type="button" class="linkish" id="back-river" data-river="${esc(river)}">${esc(river)}</button>` : ''}</p>
      <p class="eyebrow">${esc(KIND[s.kind] || 'Launch')}${s.carryDown && s.kind === 'ramp' ? ' · carry-down too' : ''}</p>
      <h2>${esc(siteName(s))}</h2>
      <p class="water">${esc(s.water?.name || 'Water not named')}${s.water?.type ? ' · ' + esc({ river: 'river', lake: 'inland lake', 'great-lake': 'Great Lakes' }[s.water.type] || s.water.type) : ''}</p>
      <div class="actions">${saveButton(river)}<button type="button" class="btn" id="share">Share</button></div><p class="note" id="panel-note" aria-live="polite"></p>
      <p>${esc(ACCESS[s.publicAccess] || ACCESS.unknown)}${link ? ` · <a href="${esc(link)}" rel="noopener" data-out="maps">View in Google Maps</a>` : ''}</p>
      ${detailsHtml(s)}
      <p class="fine">The pin marks the launch, not a checked road or parking entrance. Check the road and access before you drive in.</p>
      <section id="selected-float" class="selected-float" aria-label="Your selected float" hidden></section>
      <h3>The river today</h3>${gaugeFor(s) ? readHtml(gaugeFor(s).id, read, gaugeFor(s).distanceKm, trends[gaugeFor(s).id]?.value) : `<p class="muted">No river gauge on this water, so there is no flow read.${s.water?.type === 'river' ? ' Check the river before you launch.' : ''}</p>`}
      ${state.floats[s.id] || s.water?.type === 'river' || !state.floatsOk ? `<h3>Float trips from here</h3>${tripsHtml(s, read)}` : ''}
      ${guideHtml(river)}
      ${feedbackHtml()}
      <p class="fine">Listed by ${esc(src || 'an open dataset')}.</p>
    </article>`;
    wirePanel();
    if (shareFeedback && $('panel-note')) $('panel-note').textContent=shareFeedback;
    if (state.takeOut) { markTakeOut(state.takeOut); renderSelectedFloat(); }
  }

  let takeOutMarker = null, putInMarker = null, routeLayer = null, routeRequest = 0, routeAbort = null, routeStatus = '', selectedRoutePoints = null;
  function setRouteStatus(message, kind) {
    routeStatus = message;
    $('trip-channel-key').hidden = kind !== 'ready';
    const el = $('route-status');
    if (el) { el.textContent = message; el.dataset.state = kind || ''; }
    const summary = $('selected-route-status');
    if (summary) summary.textContent = message;
  }
  function clearTakeOut() {
    routeRequest++;
    if (routeAbort) { routeAbort.abort(); routeAbort = null; }
    if (routeLayer) { routeLayer.remove(); routeLayer = null; }
    if (takeOutMarker) { takeOutMarker.remove(); takeOutMarker = null; }
    if (putInMarker) { putInMarker.remove(); putInMarker = null; }
    selectedRoutePoints=null;
    state.takeOut = null; setRouteStatus('', '');
    $('trip-map-key').hidden=true; $('map-fit-trip').hidden=true;
    $('atlas-map-title').textContent='Michigan launch map';
    highlight();
  }
  async function drawSelectedRoute(s,t,fit) {
    const token = ++routeRequest;
    const ctrl = new AbortController(); routeAbort = ctrl;
    const timeout = setTimeout(()=>ctrl.abort(),10000);
    setRouteStatus('Loading mapped river channel…','loading');
    try {
      const entry = state.floats[s.id], leg = entry?.legs.find(l=>l.to===t.id);
      const response = await fetch(DATA+'float-geometry/'+FP.geometryBucket(s.id)+'.json',{signal:ctrl.signal,cache:'default'});
      if (!response.ok) throw new Error('Geometry unavailable');
      const payload=await response.json();
      if(token!==routeRequest || state.selected!==s.id || state.takeOut!==t.id) return;
      const points=FP.selectedGeometry(payload,s,t,entry,leg);
      if(!points) throw new Error('Geometry does not match selected float');
      selectedRoutePoints=points;
      routeLayer=L.layerGroup([
        L.polyline(points,{color:'#fff',weight:9,opacity:.94,interactive:false,pane:'floatRoutePane'}),
        L.polyline(points,{color:'#075a9c',weight:5,opacity:1,interactive:false,pane:'floatRoutePane'})
      ]).addTo(state.map);
      if(fit) fitSelectedTrip();
      setRouteStatus('Blue line: mapped downstream channel from OpenStreetMap, not a verified navigable route.','ready');
    } catch (_) {
      if(token===routeRequest) setRouteStatus('River channel not available for this float. Only the launch and take-out are shown.','unavailable');
    } finally { clearTimeout(timeout); if(routeAbort===ctrl) routeAbort=null; }
  }
  function fitSelectedTrip() {
    const s=state.byId[state.selected],t=state.byId[state.takeOut];
    if(!s||!t)return;
    state.map.fitBounds(L.latLngBounds([...(selectedRoutePoints||[]),[s.lat,s.lon],[t.lat,t.lon]]).pad(.18),{animate:false,maxZoom:15});
  }
  function endpointMarker(site,letter,label,cls) {
    const marker=L.marker([site.lat,site.lon],{icon:L.divIcon({className:'atlas-map-pin '+cls,html:'<span>'+letter+'</span>',iconSize:[30,30],iconAnchor:[15,15]}),keyboard:true,title:label,zIndexOffset:1000});
    marker.bindTooltip(esc(label+': '+siteName(site)),{direction:'top',offset:[0,-12]});
    return marker.addTo(state.map);
  }
  function markTakeOut(id) {
    for (const b of $('panel').querySelectorAll('.trip-to')) b.setAttribute('aria-pressed', String(b.dataset.to === id));
  }
  function logisticsHtml(s,t) {
    const info=FP.tripLogistics(s,t);
    const link=(url,label)=>url?'<a href="'+esc(url)+'" rel="noopener">'+esc(label)+'</a>':'';
    const endpoint=(site,data,role)=>{
      const counts=[];
      if(data.car!==null) counts.push(data.car+' vehicle-only '+(data.car===1?'space':'spaces'));
      if(data.trailer!==null) counts.push(data.trailer+' trailer '+(data.trailer===1?'space':'spaces'));
      const parking=data.road==='no-vehicle'?'No vehicle access':counts.length?counts.join(' · ')+' (reported)':'Parking capacity not reported';
      const map=mapsLink(site);
      return '<div class="logistics-endpoint"><small>'+esc(role)+'</small><strong>'+esc(siteName(site))+'</strong><p>'+esc(data.launch)+' · '+esc(data.access)+'</p><p><b>Parking:</b> '+esc(parking)+'</p>'+(data.road==='trailer-reported'?'<p class="fine">Car-only spaces not confirmed. Do not assume trailer spaces may be used for a car shuttle.</p>':'')+(data.passport?'<p>'+esc(data.passport)+' · '+link(FP.ACCESS_SOURCES.passport,'Passport rules')+'</p>':'')+(data.toilets>0?'<p>'+esc(String(data.toilets))+' toilets reported</p>':'')+(data.tags.length?'<p class="fine">'+esc(data.tags.join(' · '))+'</p>':'')+(data.note?'<p>'+esc(data.note.text)+' '+link(data.note.url,'Official site details')+'</p>':'')+'<div class="logistics-actions">'+link(map,data.road==='no-vehicle'?'View water-access pin':'Inspect launch pin in Google Maps')+'</div><p class="fine">Source: '+esc(data.source)+'. Pin is not a verified road or parking entrance.</p></div>';
    };
    const restrictions=info.restrictions.map(r=>'<p class="restrictions">'+esc(r.text)+' '+link(r.url,r.label)+'</p>').join('');
    const steps=info.blocked?'<p>Choose a different road-access endpoint for vehicle retrieval, or arrange a lawful onward float or alternative access before departure.</p>':'<ol class="shuttle-steps"><li>Confirm both landings, parking rules and access roads. Leave the retrieval vehicle at the take-out.</li><li>Bring paddlers and boats to the put-in with the second vehicle; launch only after arranging the return.</li><li>At the take-out, retrieve the upstream vehicle with your staged car. A booked shuttle or designated driver is an alternative.</li></ol>';
    return '<section class="logistics" aria-label="Parking, launch and shuttle plan"><h4>Parking &amp; shuttle</h4><p class="logistics-status" data-blocked="'+info.blocked+'">'+esc(info.status)+'</p><div class="logistics-grid">'+endpoint(s,info.start,'Start · launch here')+endpoint(t,info.end,'Finish · retrieve vehicle here if permitted')+'</div><h4>Vehicle retrieval plan</h4>'+steps+'<p class="fine">No road route, shuttle booking, parking availability or overnight permission is verified. '+link(FP.ACCESS_SOURCES.closures,'Check DNR closures')+' · '+link(FP.ACCESS_SOURCES.dnr,'Official boating access information')+'</p>'+restrictions+'</section>';
  }

  const forecastCache=new Map(), forecastGridCache=new Map(), selectedWeatherCache=new Map();
  const planning=()=>({date:$('finder-date').value,time:$('finder-start').value});
  const planKey=(s,t,p)=>[s.id,t.id,+p.start,+p.finish].join('|');
  function daylightText(p) {
    if(!p)return 'Choose a valid date and time.';
    const hours=Math.floor(Math.abs(p.remainingMinutes)/60),minutes=Math.abs(p.remainingMinutes)%60;
    const margin=(hours?hours+' h ':'')+minutes+' min';
    return p.state==='before-sunrise'?'Launch before sunrise ('+clock(p.daylightStart)+' ET).':p.state==='after-sunset'?'Slow estimate ends '+margin+' after sunset.':p.state==='little-margin'?'Only '+margin+' before sunset at slow pace.':margin+' before sunset at slow pace.';
  }
  const shortDate=d=>d.toLocaleDateString('en-US',{timeZone:'America/Detroit',weekday:'short',month:'short',day:'numeric'});
  async function nwsJson(url) {
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);
    try {const r=await fetch(url,{signal:ctrl.signal,headers:{Accept:'application/geo+json'}});if(!r.ok)throw Error('Forecast unavailable');return await r.json();}
    finally {clearTimeout(timer);}
  }
  function cachePromise(cache,key,loader) {
    const hit=cache.get(key),now=Date.now();
    if(hit&&now-hit.at<20*60000)return hit.value;
    if(cache.size>=64)cache.delete(cache.keys().next().value);
    const value=Promise.resolve().then(loader).catch(()=>{cache.delete(key);return null;});
    cache.set(key,{at:now,value});return value;
  }
  async function forecastFor(site) {
    if(!Number.isFinite(site?.lat)||!Number.isFinite(site?.lon))return null;
    const key=site.lat.toFixed(4)+','+site.lon.toFixed(4);
    return cachePromise(forecastCache,key,async()=>{
      const point=await nwsJson('https://api.weather.gov/points/'+key);
      const url=point?.properties?.forecastHourly;
      if(!FP.forecastUrl(url))throw Error('Forecast URL not recognized');
      return cachePromise(forecastGridCache,url,()=>nwsJson(url));
    });
  }
  async function tripWeather(s,t,p) {
    if(!p)return {state:'invalid'};
    const now=Date.now();
    if(+p.start<now-60000)return {state:'past'};
    if(+p.finish>now+7*86400000)return {state:'beyond'};
    const [a,b]=await Promise.all([forecastFor(s),forecastFor(t)]);
    const start=FP.weatherWindow(a,p,now),end=FP.weatherWindow(b,p,now);
    return FP.compareWeather(start,end);
  }
  function weatherText(w) {
    if(!w)return 'Forecast not checked.';
    if(w.state==='past')return 'Selected time has passed; no historical weather estimate.';
    if(w.state==='beyond')return 'Outside the seven-day forecast window. Check closer to departure.';
    if(w.state==='invalid')return 'Choose a valid date and time.';
    if(w.state!=='complete')return 'Complete endpoint forecast unavailable (put-in: '+(w.start||'unavailable')+'; take-out: '+(w.end||'unavailable')+'). No weather ranking.';
    return w.tempMin+'–'+w.tempMax+'°F · up to '+w.popMax+'% hourly precipitation chance · sustained wind up to '+w.windMax+' mph'+(w.directions.length?' ('+w.directions.join('/')+')':'')+(w.adverse?' · winter or thunderstorm wording present':'')+' · NWS updated '+shortDate(new Date(w.updated))+' '+clock(new Date(w.updated))+' ET';
  }
  function dateTripHtml(s,t,miles) {
    const d=planning(),p=FP.datePlan(s,t,miles,d.date,d.time);
    if(!p)return '<section class="date-trip"><h4>Planned date</h4><p>Choose a valid date and launch time in the finder.</p></section>';
    const key=planKey(s,t,p),hit=selectedWeatherCache.get(key);
    const w=hit&&Date.now()-hit.at<20*60000?hit.value:null;
    return '<section class="date-trip"><h4>'+esc(shortDate(p.start))+' · '+esc(clock(p.start))+' ET</h4><p>Estimated take-out '+esc(clock(p.fastFinish))+'–'+esc(clock(p.finish))+' ET · sunset '+esc(clock(p.daylightEnd))+' ET.</p><p class="float-daylight" data-state="'+esc(p.state)+'">'+esc(daylightText(p))+'</p><p class="fine">Paddling only; add time for stops, portages and the shuttle. Western U.P. local time may be one hour earlier.</p><button class="btn" id="selected-weather" type="button">Check trip weather</button><p class="weather-result" id="selected-weather-result" aria-live="polite">'+esc(weatherText(w))+'</p><p class="fine">NWS hourly endpoint grids, not the entire river. Recent USGS flow is shown separately below; future flow is unknown. <a href="https://www.weather.gov/" rel="noopener">Official forecasts and alerts</a>.</p></section>';
  }
  function wireDateTrip(s,t,miles) {
    const button=$('selected-weather');if(!button)return;
    button.addEventListener('click',async()=>{
      const d=planning(),p=FP.datePlan(s,t,miles,d.date,d.time);
      if(!p)return;
      const key=planKey(s,t,p);button.disabled=true;$('selected-weather-result').textContent='Checking both endpoint forecasts…';
      const w=await tripWeather(s,t,p);
      selectedWeatherCache.set(key,{at:Date.now(),value:w});
      if(selectedWeatherCache.size>64)selectedWeatherCache.delete(selectedWeatherCache.keys().next().value);
      const current=planning(),cp=FP.datePlan(s,t,miles,current.date,current.time);
      if(state.selected===s.id&&state.takeOut===t.id&&cp&&planKey(s,t,cp)===key){
        const result=$('selected-weather-result'),active=$('selected-weather');if(result)result.textContent=weatherText(w);if(active)active.disabled=false;
      }
    });
  }

  const TL=window.PaddleTripLibrary;
  let savedTrips=[],libraryAvailable=false,tripSaveMessage='';
  async function refreshTripLibrary(){
    if(!TL)return;
    try{savedTrips=await TL.list();libraryAvailable=true;const count=savedTrips.length;$('trip-return').hidden=!count;$('trip-return-count').textContent=count+' saved '+(count===1?'float':'floats')+' on this device';$('my-trip-link').textContent=count?'My trips ('+count+')':'My trips';}
    catch(_){libraryAvailable=false;savedTrips=[];$('trip-return').hidden=true;$('my-trip-link').textContent='My trips';}
  }
  function makeTripSnapshot(s,t,raw,entry,leg,status){
    const d=planning(),p=FP.datePlan(s,t,raw.km/1.609344,d.date,d.time);if(!p)throw Error('Choose a valid date and start time.');
    const w=selectedWeatherCache.get(planKey(s,t,p)),r=state.selectedRead,g=gaugeFor(s);
    return TL.snapshot({from:{...s,name:siteName(s)},to:{...t,name:siteName(t)},river:s.water?.name||entry.river||'Michigan river',date:d.date,time:d.time,miles:raw.km/1.609344,fast:hrs(leg.hours.fast),slow:hrs(leg.hours.slow),finish:'Estimated take-out '+clock(p.fastFinish)+'–'+clock(p.finish)+' ET; sunset '+clock(p.daylightEnd)+' ET.',daylight:daylightText(p),routeDate:entry.computedAt,status,logistics:FP.tripLogistics(s,t),hazards:Array.isArray(raw.hazards)?leg.hazards:null,geometry:selectedRoutePoints,weather:w&&Date.now()-w.at<20*60000?{text:weatherText(w.value),observedAt:w.value.updated?new Date(w.value.updated).toISOString():null}:null,flow:r?.flow?.state==='fresh'&&r.flow.at?{text:(r.band?.label||'No comparison')+' · '+(Number.isFinite(r.flow.cfs)?Math.round(r.flow.cfs)+' cfs':'')+' '+trendLine(trends[g?.id]?.value),observedAt:new Date(r.flow.at).toISOString(),gauge:g?.id,band:r.band?.key}:null});
  }
  function tripSaveHtml(s,t){
    if(!TL)return '';
    const d=planning(),id=TL.key(s.id,t.id,d.date,d.time),saved=savedTrips.find(x=>x.id===id);
    let comparison='';
    const read=state.selectedRead;
    if(saved?.flow&&read?.flow?.state==='fresh'&&saved.flow.gauge===gaugeFor(s)?.id&&read.band?.key&&saved.flow.band!==read.band.key)comparison='Since saving: reference gauge changed from '+saved.flow.band+' to '+read.band.key+'.';
    return '<section class="trip-save" aria-label="Save or download itinerary"><h4>Keep this trip</h4><div class="actions"><button type="button" class="btn primary" id="save-trip">'+(saved?'Update saved plan':'Save planned trip')+'</button><button type="button" class="btn" id="bucket-trip">Add to bucket list</button><button type="button" class="btn" id="download-trip">Download itinerary</button></div><p class="fine">Private on this device. Download an offline copy; live forecasts and maps require signal.</p><p class="note" id="trip-save-status" role="status">'+esc(tripSaveMessage||comparison||(saved?'This dated trip is in your library.':''))+'</p><a href="/michigan-paddling-map/trips/">My trip library →</a></section>';
  }
  function wireTripSave(s,t,raw,entry,leg){
    if(!TL)return;
    const action=async(status,download)=>{
      const target=$('trip-save-status'),d=planning(),key=TL.key(s.id,t.id,d.date,d.time);
      try{
        const trip=makeTripSnapshot(s,t,raw,entry,leg,status);
        if(download){TL.download([trip]);if(target)target.textContent='Offline HTML itinerary prepared. Open it from your downloads.';return;}
        await TL.save(trip);await refreshTripLibrary();
        if(state.selected===s.id&&state.takeOut===t.id&&TL.key(s.id,t.id,planning().date,planning().time)===key){
          tripSaveMessage=status==='bucket'?'Added to your bucket list.':'Trip saved on this device.';renderSelectedFloat();
        }
      }catch(e){if(target)target.textContent=e.message||'Could not save. Download the itinerary instead.';}
    };
    $('save-trip')?.addEventListener('click',()=>action('planned',false));
    $('bucket-trip')?.addEventListener('click',()=>action('bucket',false));
    $('download-trip')?.addEventListener('click',()=>action('planned',true));
  }
  function renderSelectedFloat() {
    const el = $('selected-float');
    const s = state.byId[state.selected], t = state.byId[state.takeOut];
    const entry = s && state.floats[s.id];
    const raw = entry?.legs?.find((leg) => leg.to === state.takeOut);
    if (!el || !s || !t || !raw) return;
    const leg = FP.planFloats({putIn:s,entry:{...entry,legs:[raw]},sitesById:state.byId,read:state.selectedRead}).legs[0];
    if (!leg) return;
    const warning = !Array.isArray(raw.hazards) ? 'Obstacle inventory unknown.' : leg.hazards.length ? plural(leg.hazards.length, 'mapped obstacle') + ' — review each below; portage access is not verified.' : 'No obstacles recorded in the route data; unmapped obstacles may exist.';
    const endpoint = (site, role, cls) => '<span class="endpoint-dot '+cls+'" aria-hidden="true">'+(cls==='start'?'A':'B')+'</span><div><small>'+role+'</small><strong>'+esc(siteName(site))+'</strong><span class="fine">'+esc(ACCESS[site.publicAccess] || ACCESS.unknown)+'</span></div>';
    el.innerHTML = '<p class="eyebrow">Selected float</p><h3>Your trip at a glance</h3><div class="float-endpoints">'+endpoint(s,'Put in','start')+endpoint(t,'Take out','end')+'</div><div class="float-stats"><div><strong>'+esc(leg.miles)+' mi</strong><small>River distance</small></div><div><strong>'+esc(hrs(leg.hours.fast))+'–'+esc(hrs(leg.hours.slow))+'</strong><small>Estimated paddling</small></div></div><p class="fine">'+esc(warning)+'</p><p class="fine" id="selected-route-status">'+esc(routeStatus)+'</p><a class="map-jump" href="#map">See your float on the map ↓</a>'+dateTripHtml(s,t,raw.km/1.609344)+tripSaveHtml(s,t)+logisticsHtml(s,t);
    el.hidden = false;
    wireDateTrip(s,t,raw.km/1.609344);
    wireTripSave(s,t,raw,entry,leg);
  }

  function showTakeOut(id, { fit = true } = {}) {
    const t = state.byId[id];
    const s = state.byId[state.selected];
    if (!t || !s || !state.floats[s.id]?.legs?.some((leg) => leg.to === id)) return;
    clearTakeOut();
    shareFeedback=''; if($('panel-note')) $('panel-note').textContent='';
    state.takeOut = id;
    tripSaveMessage='';
    putInMarker=endpointMarker(s,'A','Put-in','start');
    takeOutMarker=endpointMarker(t,'B','Take-out','finish');
    $('trip-map-key').hidden=false; $('map-fit-trip').hidden=false;
    $('atlas-map-title').textContent=(s.water?.name||'Selected river')+' · selected float';
    highlight();
    if (fit) fitSelectedTrip();
    history.replaceState(null, '', '?site=' + encodeURIComponent(s.id) + '&to=' + encodeURIComponent(id));
    markTakeOut(id);
    renderSelectedFloat();
    drawSelectedRoute(s,t,fit);
    track('paddle_takeout_open');
  }

  let shareFeedback = '';
  function setShareFeedback(message, id) { if (state.view==='launch' && state.selected===id) { shareFeedback=message; const note=$('panel-note'); if(note) note.textContent=message; } }
  async function share() {
    const s = state.byId[state.selected];
    if (!s) return;
    const t = state.takeOut ? state.byId[state.takeOut] : null;
    const url = location.origin + location.pathname + '?site=' + encodeURIComponent(s.id) + (t ? '&to=' + encodeURIComponent(t.id) : '');
    const title = t ? `${siteName(s)} to ${siteName(t)}` : siteName(s);
    try {
      if (navigator.share) { await navigator.share({ title, text: title + ', ' + (s.water?.name || 'Michigan') + ": today's river level and float time", url }); track('paddle_share', { method: 'native' }); return; }
      await navigator.clipboard.writeText(url);
      setShareFeedback(`Link copied. Whoever opens it sees this ${t ? 'float' : 'launch'} with the river read at that moment.`, s.id);
      track('paddle_share', { method: 'copy' });
    } catch (e) {
      if (e?.name === 'AbortError') return;
      setShareFeedback('Copy this link: ' + url, s.id);
    }
  }

  async function select(id, { pan = true, push = true, scroll = true, to = null } = {}) {
    const s = state.byId[id];
    if (!s) return;
    const same = state.selected === id && state.view === 'launch';
    state.view = 'launch';
    state.selected = id;
    state.river = s.water?.type === 'river' ? s.water?.name : null;
    if (!same) { clearTakeOut(); shareFeedback=''; }
    if (!state.markers.has(id)) setFilter('all');
    highlight();
    if (pan && (!same || !state.takeOut)) state.map.setView([s.lat, s.lon], Math.max(state.map.getZoom(), 12));
    if (push) history.replaceState(null, '', '?site=' + encodeURIComponent(id) + (state.takeOut ? '&to=' + encodeURIComponent(state.takeOut) : ''));
    if (!same) track('paddle_launch_open');
    if (!same) state.selectedRead = null;
    renderLaunch(s, state.selectedRead);
    if (to && to !== state.takeOut && state.floats[id]?.legs.some((l) => l.to === to)) showTakeOut(to, { fit: pan });
    if (scroll) scrollPanel();
    const read = gaugeFor(s) ? await readFor(gaugeFor(s).id).catch(() => null) : null;
    if (state.selected !== id) return;
    state.selectedRead = read;
    renderLaunch(s, read);
    if (read && gaugeFor(s) && !trends[gaugeFor(s).id]) {
      await trendFor(gaugeFor(s).id);
      if (state.selected === id && state.view === 'launch') renderLaunch(s, read);
    }
  }

  function scrollPanel() {
    if (window.matchMedia('(max-width: 719px)').matches) $('panel').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  // ---- Statewide trip discovery. No inferred safety or access; use the existing network.
  function refreshFinderConditions() {
    for (const node of document.querySelectorAll('#finder-results [data-condition-river]')) {
      const row = state.board?.rows.find((item) => item.river.name === node.dataset.conditionRiver);
      node.textContent = row && row.read.flow.state === 'fresh' && row.read.band.key !== 'unknown' ? 'River reference gauge: ' + (SHORT[row.read.band.key] || 'No comparison') + ' for the date' : 'River reference gauge: no current comparison';
    }
  }

  function setupFinder() {
    const form = $('finder-form');
    const river = $('finder-river');
    const region = $('finder-region');
    const status = $('finder-status');
    const output = $('finder-results');
    const more = $('finder-more');
    let matches = [], shown = 0, hasRun = false, comparisonToken=0, activeIntent=null, proposedIntent=null;
    const PI=window.PaddleTripIntent;
    const compare=$('compare-weather'),comparison=$('weather-comparison'),dateInput=$('finder-date'),timeInput=$('finder-start');
    dateInput.min=FP.dateKey(new Date());dateInput.value=FP.nextSaturday();
    const restored=new URLSearchParams(location.search),savedDate=restored.get('date'),savedTime=restored.get('time');
    if(savedDate&&savedTime&&FP.easternTime(savedDate,savedTime)){dateInput.value=savedDate;timeInput.value=savedTime;if(savedDate<dateInput.min)dateInput.min=savedDate;}
    function resetComparison(){comparisonToken++;comparison.hidden=true;comparison.replaceChildren();compare.disabled=false;}
    const inventory = {floats:state.floats,sitesById:state.byId};
    function optionsForCurrentFilters() {
      const hours=Number($('finder-hours').value),publicOnly=$('finder-public').checked;
      const all=FP.discoverFloats({...inventory,hours,publicOnly,parkingOnly:$('finder-parking').checked});
      const counts=new Map(), rivers=new Map();
      for (const item of all) {
        counts.set(item.region,(counts.get(item.region)||0)+1);
        if (!region.value || region.value===item.region) rivers.set(item.river,(rivers.get(item.river)||0)+1);
      }
      const regionValue=region.value, riverValue=river.value;
      const option=(value,label)=>{const el=document.createElement('option');el.value=value;el.textContent=label;return el;};
      region.replaceChildren(option('','All Michigan ('+all.length+')'),...FP.REGIONS.map(r=>option(r.id,r.label+' ('+(counts.get(r.id)||0)+')')));
      region.value=regionValue;
      river.replaceChildren(option('','Any river'),...[...rivers].sort((a,b)=>a[0].localeCompare(b[0])).map(([name,n])=>option(name,name+' ('+n+')')));
      // Retain explicit river selection even if other filters remove its matches.
      if(riverValue&&!rivers.has(riverValue)&&state.rivers.has(riverValue)) river.append(option(riverValue,riverValue+' (0)'));
      river.value=riverValue;
      $('region-scope').textContent='Approximate area of the put-in. '+(counts.get(null)||0)+' matching '+((counts.get(null)||0)===1?'trip has':'trips have')+' no assigned area and remain in All Michigan.';
    }
    optionsForCurrentFilters();
    if (!state.floatsOk || !Object.keys(state.floats).length) {
      status.textContent = 'Float routes are unavailable. You can still search the launch map below.';
      return;
    }
    $('finder-submit').disabled = false;
    if(PI){
      $('intent-submit').disabled=false;
      const clearIntent=()=>{activeIntent=null;proposedIntent=null;$('active-intent').hidden=true;$('intent-preview').hidden=true;$('intent-apply').disabled=true;};
      const interpret=()=>{
        proposedIntent=PI.parse($('intent-query').value,{rivers:[...state.rivers.keys()],today:FP.dateKey(new Date())});
        $('intent-preview').hidden=false;
        $('intent-summary').textContent=proposedIntent.problems.length?'Needs clarification before searching':'Review these constraints before searching. Unspecified controls keep their current values.';
        const list=$('intent-constraints');list.replaceChildren();
        for(const line of [...proposedIntent.labels,...proposedIntent.problems]){const li=document.createElement('li');li.textContent=line;list.append(li);}
        $('intent-notes').textContent=proposedIntent.notes.join(' ');
        $('intent-apply').disabled=proposedIntent.problems.length>0;
      };
      $('intent-form').addEventListener('submit',e=>{e.preventDefault();interpret();});
      $('intent-query').addEventListener('input',()=>{proposedIntent=null;$('intent-preview').hidden=true;$('intent-apply').disabled=true;});
      for(const b of document.querySelectorAll('[data-intent]'))b.addEventListener('click',()=>{$('intent-query').value=b.dataset.intent;interpret();});
      $('intent-clear').addEventListener('click',()=>{clearIntent();$('intent-query').value='';if(hasRun)runFinder();});
      $('intent-apply').addEventListener('click',()=>{
        if(!proposedIntent||proposedIntent.problems.length)return;
        activeIntent=proposedIntent;
        const hours=$('finder-hours');
        if(activeIntent.hours!==null){const val=String(activeIntent.hours);if(![...hours.options].some(o=>o.value===val)){const o=document.createElement('option');o.value=val;o.textContent='Up to '+val+' hours';hours.append(o);}hours.value=val;}
        // Explicit place constraints take precedence over earlier manual region/river choices.
        if(activeIntent.regions.length||activeIntent.town||activeIntent.river){region.value=activeIntent.regions.length===1?activeIntent.regions[0]:'';river.value='';}
        if(activeIntent.parkingOnly)$('finder-parking').checked=true;
        if(activeIntent.publicOnly)$('finder-public').checked=true;
        if(activeIntent.date)dateInput.value=activeIntent.date;
        if(activeIntent.time)timeInput.value=activeIntent.time;
        optionsForCurrentFilters();
        if(activeIntent.river){if(![...river.options].some(o=>o.value===activeIntent.river)){const o=document.createElement('option');o.value=activeIntent.river;o.textContent=activeIntent.river+' (0)';river.append(o);}river.value=activeIntent.river;}
        $('active-intent').hidden=false;$('active-intent').textContent='Active description: '+activeIntent.labels.join(' · ')+'. Other visible controls still apply.';
        runFinder();
        if(state.takeOut)renderSelectedFloat();
        // Never transmit the raw query, towns or interpreted intent to analytics.
      });
      // Manual changes clear the extra constraints so visible controls remain authoritative.
      for(const id of ['finder-region','finder-river','finder-hours','finder-public','finder-parking','finder-date','finder-start'])$(id).addEventListener('change',()=>{if(activeIntent){clearIntent();if(hasRun)runFinder();}});
    }
    status.textContent = 'Choose a duration and find mapped river trips.';
    function paint() {
      const limit = Math.min(shown + 8, matches.length);
      const fragment = document.createDocumentFragment();
      for (const item of matches.slice(shown, limit)) {
        const li = document.createElement('li'); li.className = 'finder-result';
        const button = document.createElement('button'); button.type = 'button';
        const water = document.createElement('span'); water.className = 'float-river'; water.textContent = item.river;
        const title = document.createElement('strong'); title.className = 'float-route'; title.textContent = siteName(item.from) + ' → ' + siteName(item.to);
        const meta = document.createElement('span'); meta.className = 'float-meta'; meta.textContent = item.miles.toFixed(1) + ' mi · ' + hrs(item.miles / FP.PACE.fast) + '–' + hrs(item.miles / FP.PACE.slow) + ' paddling';
        const location=document.createElement('span');location.className='float-region';location.textContent=FP.regionLabel(item.region)+(item.toRegion&&item.toRegion!==item.region?' → '+FP.regionLabel(item.toRegion):'');
        button.append(water, title, meta, location); li.append(button);
        if(activeIntent?.town){const proximity=document.createElement('span');proximity.className='float-proximity';proximity.textContent=(FP.distanceKm([item.from.lat,item.from.lon],[activeIntent.town.lat,activeIntent.town.lon])/1.609344).toFixed(1)+' mi straight-line from '+activeIntent.town.name+' to put-in';li.append(proximity);}
        const note = document.createElement('span'); note.className = item.hazards > 0 ? 'float-warning' : 'float-meta';
        note.textContent = (item.hazards === null ? 'Mapped obstacle coverage unknown' : item.hazards ? plural(item.hazards, 'mapped obstacle') + ' — review before choosing' : 'No obstacles recorded in route data') + ' · ' + (item.from.publicAccess === 'yes' && item.to.publicAccess === 'yes' ? 'Both ends listed public' : 'Verify access at both ends');
        li.append(note);
        const daylight=document.createElement('span');daylight.className='float-daylight';daylight.dataset.state=item.datePlan?.state||'unknown';daylight.textContent=daylightText(item.datePlan);li.append(daylight);
        const logistics=document.createElement('span');logistics.className='float-logistics';logistics.textContent=item.logistics.status;li.append(logistics);
        const condition = document.createElement('span'); condition.className = 'float-condition'; condition.dataset.conditionRiver = item.river; li.append(condition);
        button.addEventListener('click', () => {
          select(item.from.id, {to:item.to.id,scroll:false});
          $('panel').focus({preventScroll:true});
          $('panel').scrollIntoView({block:'start',behavior:'auto'});
          track('paddle_trip_discovery_open');
        });
        fragment.append(li);
      }
      output.append(fragment); shown = limit;
      refreshFinderConditions();
      more.hidden = shown >= matches.length;
      compare.hidden=!matches.length;
      status.textContent = matches.length ? plural(matches.length,'matching float') + ' · '+(region.value?FP.regionLabel(region.value):'All Michigan')+' · showing ' + shown + '. Daylight-fit trips first; one option per river where possible.' : (activeIntent?'No mapped floats meet all interpreted constraints and visible controls. Edit or clear the description; no constraints were silently relaxed.':'No mapped floats match. Try another area, more time, any river, or relax the access and reported parking filters.');
    }
    function runFinder() {
      const hours=Number($('finder-hours').value),publicOnly=$('finder-public').checked;
      matches=FP.discoverFloats({...inventory,hours,publicOnly,parkingOnly:$('finder-parking').checked,region:region.value,river:river.value});
      if(activeIntent&&PI)matches=matches.filter(item=>PI.match(item,activeIntent,FP.distanceKm));
      const d=planning(),rank={fits:0,'little-margin':1,'after-sunset':2,'before-sunrise':3};
      matches=matches.map(item=>({...item,datePlan:FP.datePlan(item.from,item.to,item.miles,d.date,d.time)}));
      // Stable sort retains prior diversified ordering inside each daylight class.
      matches.sort((a,b)=>(rank[a.datePlan?.state]??4)-(rank[b.datePlan?.state]??4));
      resetComparison();output.replaceChildren();shown=0;hasRun=true;paint();
    }
    form.addEventListener('submit',event=>{
      event.preventDefault();runFinder();
      track('paddle_trip_discovery_search',{duration_hours:Number($('finder-hours').value),public_only:$('finder-public').checked,region:region.value||'all'});
    });
    region.addEventListener('change',()=>{river.value='';optionsForCurrentFilters();runFinder();});
    for(const id of ['finder-hours','finder-public','finder-parking']) $(id).addEventListener('change',()=>{optionsForCurrentFilters();if(hasRun)runFinder();});
    river.addEventListener('change',()=>{if(hasRun)runFinder();});
    function dateChanged(){tripSaveMessage='';if(hasRun)runFinder();else resetComparison();if(state.takeOut)renderSelectedFloat();}
    dateInput.addEventListener('change',dateChanged);timeInput.addEventListener('change',dateChanged);
    $('finder-saturday').addEventListener('click',()=>{dateInput.value=FP.nextSaturday();dateInput.dispatchEvent(new Event('change'));});
    compare.addEventListener('click',async()=>{
      const token=++comparisonToken,items=matches.slice(0,4);compare.disabled=true;comparison.hidden=false;comparison.textContent='Checking up to four trips at both endpoints…';
      const results=[];
      // At most two endpoint lookups concurrently per comparison; no statewide request fan-out.
      for(const item of items){
        if(token!==comparisonToken)return;
        const w=await tripWeather(item.from,item.to,item.datePlan);
        if(token!==comparisonToken)return;
        const g=gaugeFor(item.from),trend=g?await trendFor(g.id):null;
        results.push({item,w,trend});
      }
      if(token!==comparisonToken)return;
      results.sort((a,b)=>Number(b.w.state==='complete')-Number(a.w.state==='complete')||(a.w.state==='complete'&&b.w.state==='complete'?Number(a.w.adverse)-Number(b.w.adverse)||a.w.popMax-b.w.popMax||a.w.windMax-b.w.windMax:0));
      comparison.replaceChildren();
      const heading=document.createElement('h3');heading.textContent='Endpoint weather comparison — first '+results.length+' trips';comparison.append(heading);
      const explain=document.createElement('p');explain.className='fine';explain.textContent='Complete forecasts ordered by absence of winter/thunderstorm wording, then lower maximum hourly precipitation chance and wind. Not a safety rating or a statewide weather ranking.';comparison.append(explain);
      const list=document.createElement('ol');for(const {item,w,trend} of results){
        const li=document.createElement('li'),strong=document.createElement('strong'),p=document.createElement('p');strong.textContent=item.river+' · '+siteName(item.from)+' → '+siteName(item.to);p.textContent=weatherText(w);li.append(strong,p);
        const evidence=document.createElement('p');evidence.className='fine';evidence.textContent=(trend?.dir?'Recent observed USGS: '+trendLine(trend):'Recent USGS trend unavailable.')+' Future river flow not predicted.';li.append(evidence);list.append(li);
      }comparison.append(list);compare.disabled=false;
    });
    more.addEventListener('click', () => { if(hasRun) paint(); });
  }

  // ---- Search and near me
  function buildSearch() {
    const opts = [...state.rivers.values()].filter((r) => r.tripSites.length).sort((a, b) => b.tripSites.length - a.tripSites.length || a.name.localeCompare(b.name));
    $('rivers').innerHTML = opts.map((r) => `<option value="${esc(r.name)}"></option>`).join('');
    $('search-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('q').value.trim().toLowerCase();
      if (!q) return;
      track('search', { search_term: q.slice(0, 40) });
      const exact = [...state.rivers.keys()].find((n) => n.toLowerCase() === q);
      if (exact) { listResults([], ''); openRiver(exact); return; }
      const hits = state.sites.filter((s) => (s.water?.name || '').toLowerCase().includes(q) || siteName(s).toLowerCase().includes(q));
      if (!hits.length) { listResults([], 'No launch or river matches that. Try one word of the name, such as "Sable".'); return; }
      const withTrips = hits.filter((s) => state.floats[s.id]);
      state.map.fitBounds(L.latLngBounds(hits.map((s) => [s.lat, s.lon])).pad(0.15));
      const rivers = [...new Set(hits.map((s) => (s.water?.type === 'river' ? s.water?.name : null)).filter((n) => n && state.rivers.get(n)?.tripSites.length))];
      listResults(hits, plural(hits.length, 'match', 'matches') + (withTrips.length ? ', ' + withTrips.length + ' with float trips' : '') + '.', rivers);
      if (hits.length === 1) select(hits[0].id, { pan: false });
    });
  }

  // A plain list of buttons for what a search or "Near me" finds, so the same choices the map
  // dots offer can be reached by keyboard and screen reader. Matching rivers come first.
  function listResults(list, note, rivers = []) {
    $('search-note').textContent = note;
    const sorted = [...list].sort((a, b) => (state.floats[b.id] ? 1 : 0) - (state.floats[a.id] ? 1 : 0));
    const shown = sorted.slice(0, 24);
    $('results').innerHTML = rivers.slice(0, 4).map((n) => `<li><button type="button" class="result river" data-river="${esc(n)}"><strong>${esc(n)}</strong><span>River · ${esc(plural(state.rivers.get(n).tripSites.length, 'launch', 'launches'))} with trips</span></button></li>`).join('')
      + shown.map((s) => `<li><button type="button" class="result" data-id="${esc(s.id)}"><strong>${esc(siteName(s))}</strong><span>${esc(s.water?.name || '')}${state.floats[s.id] ? ' · ' + esc(plural(state.floats[s.id].legs.length, 'trip')) : ''}</span></button></li>`).join('')
      + (sorted.length > shown.length ? `<li class="muted">${sorted.length - shown.length} more on the map</li>` : '');
    for (const b of $('results').querySelectorAll('.result')) b.addEventListener('click', () => (b.dataset.river ? openRiver(b.dataset.river) : select(b.dataset.id)));
  }

  function nearMe() {
    if (!navigator.geolocation) { $('search-note').textContent = 'This browser cannot share a location.'; return; }
    $('search-note').textContent = 'Finding launches near you…';
    navigator.geolocation.getCurrentPosition((p) => {
      const { latitude: lat, longitude: lon } = p.coords;
      const d = (s) => (s.lat - lat) ** 2 + ((s.lon - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
      const near = state.sites.filter(visible).sort((a, b) => d(a) - d(b)).slice(0, 12);
      if (!near.length) return;
      state.map.fitBounds(L.latLngBounds(near.map((s) => [s.lat, s.lon]).concat([[lat, lon]])).pad(0.2));
      listResults(near, 'The launches nearest you. Your location stays in your browser.');
      track('paddle_near_me');
    }, () => { $('search-note').textContent = 'Location was not shared. Search for a river instead.'; }, { timeout: 10000 });
  }

  async function start() {
    refreshTripLibrary();
    state.map = L.map('map', { preferCanvas: true, zoomControl: true }).setView([44.6, -85.4], 6);
    const pane = state.map.createPane('floatRoutePane'); pane.id = 'float-route-pane'; pane.style.zIndex = '390'; pane.style.pointerEvents = 'none';
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(state.map);
    state.layer = L.layerGroup().addTo(state.map);
    state.hazardLayer = L.layerGroup().addTo(state.map);
    state.map.on('moveend', drawHazards);
    $('map-statewide').addEventListener('click',()=>{state.map.setView([44.6,-85.4],6,{animate:false});});
    $('map-fit-trip').addEventListener('click',fitSelectedTrip);
    $('map-expand').addEventListener('click',()=>{
      const button=$('map-expand'),column=button.closest('.map-column'),expanded=button.getAttribute('aria-pressed')!=='true';
      column.classList.toggle('is-expanded',expanded);button.setAttribute('aria-pressed',String(expanded));button.textContent=expanded?'Restore map':'Expand map';
      requestAnimationFrame(()=>{state.map.invalidateSize({pan:false});if(state.takeOut)fitSelectedTrip();});
      if(expanded) column.scrollIntoView({block:'start',behavior:'auto'});
    });
    for(const img of document.querySelectorAll('.atlas-photo img')) {const fail=()=>{img.hidden=true;img.closest('figure').classList.add('photo-unavailable');};img.addEventListener('error',fail);if(img.complete&&!img.naturalWidth)fail();}

    for (const b of document.querySelectorAll('[data-filter]')) b.addEventListener('click', () => setFilter(b.dataset.filter));
    $('near').addEventListener('click', nearMe);
    $('see-rivers').addEventListener('click', () => { if (state.view !== 'rivers') showRivers(); $('panel').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    const [sites, floats, hazards, gauges, index] = await Promise.allSettled(['sites.json', 'floats.json', 'hazards.json', 'gauges.json', 'index.json'].map((f) => getJson(DATA + f)));
    if (sites.status !== 'fulfilled') {
      $('finder-status').textContent = 'Launch and float data could not load. Reload to try again.';
      $('answer-value').textContent = 'The launch list did not load';
      $('answer-sub').textContent = 'Reload the page in a minute. The data is hosted on GitHub.';
      return;
    }
    state.sites = sites.value.sites || [];
    for (const s of state.sites) state.byId[s.id] = s;
    state.floatsOk = floats.status === 'fulfilled';
    state.floats = state.floatsOk ? floats.value.floats || {} : {};
    state.hazards = hazards.status === 'fulfilled' ? hazards.value.hazards || [] : [];
    for (const g of (gauges.status === 'fulfilled' ? gauges.value.gauges : []) || []) state.gauges[g.id] = g;
    buildNames();
    buildRivers();
    const trips = Object.keys(state.floats).length;
    setFilter(trips ? 'trips' : 'paddle');
    if (!state.floatsOk) $('search-note').textContent = 'Float trips could not load right now, so launches show without them. Reload the page in a minute.';
    const gen = index.status === 'fulfilled' ? index.value.generatedAt : sites.value.generatedAt;
    state.updatedNote = `${state.sites.length.toLocaleString()} launches, ${trips.toLocaleString()} with float trips.` + (gen ? ' Launch list updated ' + new Date(gen).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '; river readings are live from USGS.' : '');
    buildSearch();
    setupFinder();
    // River guide entry points preselect the actual inventory river, not a generic statewide search.
    const requestedRiver=new URLSearchParams(location.search).get('river');
    if(requestedRiver&&state.rivers.has(requestedRiver)){const picker=$('finder-river');if(![...picker.options].some(o=>o.value===requestedRiver)){const o=document.createElement('option');o.value=requestedRiver;o.textContent=requestedRiver+' (0)';picker.append(o);}picker.value=requestedRiver;}

    const params = new URLSearchParams(location.search);
    const want = params.get('site');
    const wantRiver = params.get('river');
    if (want && state.byId[want]) select(want, { push: false, to: params.get('to') });
    else if (wantRiver && state.rivers.has(wantRiver)) openRiver(wantRiver, { scroll: false });
    else renderRivers();
    // A shared link lands on the launch or river itself, not on the page header.
    if ((want && state.byId[want]) || (wantRiver && state.rivers.has(wantRiver))) {
      if (!window.matchMedia('(max-width: 719px)').matches) document.querySelector('.explore').scrollIntoView({ block: 'start' });
    }
    renderMine(false);
    await loadBoard().catch(() => {
      $('answer-value').textContent = 'River gauges did not answer';
      $('answer-sub').textContent = 'Launches and float trips still work. Reload in a few minutes for the river levels.';
    });
    if (state.view === 'river') openRiver(state.river, { fit: false, scroll: false });
    // Keep the answer current: re-read the gauges and recompute trip times when the tab comes
    // back and every 10 minutes, so an old reading or a passed start time never lingers.
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - state.boardAt < LIVE_MS) return;
      await loadBoard(true).catch(() => null);
      if (state.view === 'launch' && state.selected) select(state.selected, { pan: false, push: false, scroll: false, to: state.takeOut });
      else if (state.view === 'river') openRiver(state.river, { fit: false, scroll: false });
    };
    document.addEventListener('visibilitychange', refresh);
    setInterval(refresh, LIVE_MS);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
