/* Snorkel Today, West Hawaii: page script. Reads one data file published every three hours
 * on the big-island-snorkel-data branch, refreshes NWS alerts live from the browser, and
 * makes the call with SnorkelEngine. No server function. */
(function () {
  'use strict';
  const E = window.SnorkelEngine;
  const DATA_URL = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/big-island-snorkel-data/big-island-snorkel/west-hawaii.json';
  const ALERTS_URL = 'https://api.weather.gov/alerts/active?area=HI';
  const STALE_HOURS = 12;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const state = { data: null, alertsLive: false, ymd: null, skill: 'all', selected: null, open: null, base: null };
  const baseById = Object.fromEntries(E.BASES.map((b) => [b.id, b]));
  const fmtMi = (mi) => mi < 1 ? 'under a mile' : `${Math.round(mi)} ${Math.round(mi) === 1 ? 'mile' : 'miles'}`;

  const fmtTime = (ms) => new Date(ms).toLocaleTimeString('en-US', { timeZone: 'Pacific/Honolulu', hour: 'numeric', minute: '2-digit' });
  const fmtDay = (ymd, i) => i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
  const ago = (iso) => { const h = (Date.now() - Date.parse(iso)) / 3600000; return !Number.isFinite(h) ? 'unknown' : h < 1 ? `${Math.max(1, Math.round(h * 60))} min ago` : `${Math.round(h)} h ago`; };

  // Sunrise for Kailua-Kona (NOAA simplified solar position; good to about a minute).
  function sunrise(ymd, lat = 19.64, lon = -155.99) {
    const d = new Date(`${ymd}T12:00:00Z`);
    const n = Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000) + 1;
    const g = (2 * Math.PI / 365) * (n - 1);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const r = Math.PI / 180;
    const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(decl)) - Math.tan(lat * r) * Math.tan(decl)) / r;
    const minutesUtc = 720 - 4 * (lon + ha) - eq;
    return Date.parse(`${ymd}T00:00:00Z`) + minutesUtc * 60000;
  }

  function inputsFor(id, ymd) {
    const s = state.data?.spots?.[id] || {};
    const swan = (s.swan || []).map(([ms, hs, per, dir]) => ({ ms, hs, per, dir }));
    const wind = (s.wind || []).map(([ms, mph, dir]) => ({ ms, mph, dir }));
    const tides = (state.data?.tides?.[s.tideStation?.id] || []).map(([ms, ft, type]) => ({ ms, ft, type }));
    return { swan, wind, tides, srf: s.srf?.[ymd] || null, alerts: state.data?.alerts || [] };
  }

  function dayList() {
    const today = E.hstYmd(Date.now());
    return [0, 1, 2, 3, 4].map((i) => E.addDays(today, i));
  }

  function renderDays() {
    const box = $('days');
    box.innerHTML = dayList().map((ymd, i) => `<button type="button" class="chip" data-ymd="${ymd}" aria-pressed="${ymd === state.ymd}">${esc(fmtDay(ymd, i).replace(/^(\w{3}), \w{3} (\d+)$/, '$1 $2'))}</button>`).join('');
  }

  function hourBar(call) {
    return `<div class="bar" role="img" aria-label="Hour by hour from 7 am to 5 pm: ${esc(call.hours.map((h) => `${E.hourLabel(h.hour)} ${h.level === 0 ? 'calm' : h.level === 1 ? 'choppy' : h.level === 2 ? 'rough' : 'no reading'}`).join(', '))}">${call.hours.map((h) => `<span class="cell ${h.level === null ? 'lx' : 'l' + h.level}" title="${esc(E.hourLabel(h.hour))}"></span>`).join('')}</div><div class="bar-scale" aria-hidden="true"><span>7am</span><span>noon</span><span>5pm</span></div>`;
  }

  const ORDER = E.SPOTS.map((s) => s.id); // north to south, the order of the coast
  const COLOR = { GO: '#1f8a5b', GO_EARLY: '#4aa77d', EXPERIENCED: '#c98a12', SKIP: '#b8432f', NO_CALL: '#8a9aa1' };
  const skillText = (spot) => spot.skill === 'beginner' ? 'Good for beginners' : spot.skill === 'experienced' ? 'Experienced snorkelers' : 'Confident swimmers';

  function miniBar(call) {
    return `<span class="mini" aria-hidden="true">${call.hours.map((h) => `<span class="cell ${h.level === null ? 'lx' : 'l' + h.level}"></span>`).join('')}</span>`;
  }

  // Photos: Wikimedia Commons, licenses checked 2026-12-13 (see docs/BIG_ISLAND_SNORKEL_PHOTO_CREDITS.md).
  // Spots without a rights-clear photo of the place itself have none.
  const PHOTOS = {
   "spencer": {
    "w": 800,
    "h": 450,
    "alt": "Sandy beach at Spencer Beach Park with a lifeguard tower and shade trees",
    "author": "Robert Linsdell from St. Andrews, Canada",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0/",
    "page": "https://commons.wikimedia.org/wiki/File:Spencer_Beach,_Samuel_M._Spencer_Beach_Park,_Waimea_(504685)_(24178609306).jpg"
   },
   "hapuna": {
    "w": 800,
    "h": 599,
    "alt": "Clear water over lava rock at the edge of Hāpuna Beach",
    "author": "Laika ac from UK",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/",
    "page": "https://commons.wikimedia.org/wiki/File:Hapuna_Beach_(26172337253).jpg"
   },
   "abay": {
    "w": 800,
    "h": 600,
    "alt": "Driftwood and turquoise water at ʻAnaehoʻomalu Bay, with boats moored offshore",
    "author": "AlaskaDave",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
    "page": "https://commons.wikimedia.org/wiki/File:View_of_Anaeho%27omalu_Bay.JPG"
   },
   "kiholo": {
    "w": 800,
    "h": 598,
    "alt": "Black sand and palms along Kīholo Bay",
    "author": "Heather Harvey",
    "license": "CC BY-SA 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0/",
    "page": "https://commons.wikimedia.org/wiki/File:Kiholo_Bay_Palms.jpg"
   },
   "kamakahonu": {
    "w": 800,
    "h": 552,
    "alt": "Kamakahonu cove beside Kailua Pier, with the restored ʻAhuʻena Heiau",
    "author": "W Nowicki",
    "license": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0/",
    "page": "https://commons.wikimedia.org/wiki/File:Kamakahonu,_Kona.jpg"
   },
   "kahaluu": {
    "w": 800,
    "h": 542,
    "alt": "Kahaluʻu Beach Park entrance sign and pavilion",
    "author": "W Nowicki",
    "license": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0/",
    "page": "https://commons.wikimedia.org/wiki/File:Kahaluu_Beach_Park.jpg"
   },
   "kealakekua": {
    "w": 800,
    "h": 532,
    "alt": "The white Captain Cook monument at Kaʻawaloa, seen from Kealakekua Bay",
    "author": "Eric Marshall",
    "license": "CC BY 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/3.0/",
    "page": "https://commons.wikimedia.org/wiki/File:Captain_James_Cook%27s_Monument_-_panoramio.jpg"
   },
   "twostep": {
    "w": 800,
    "h": 450,
    "alt": "Lava shelf and blue water at Hōnaunau Bay, with an outrigger canoe offshore",
    "author": "Robert Linsdell from St. Andrews, Canada",
    "license": "CC BY 2.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.0/",
    "page": "https://commons.wikimedia.org/wiki/File:Honaunau_Bay,_Captain_Cook_(504626)_(23471462844).jpg"
   }
  };
  function photo(spot) {
    const p = PHOTOS[spot.id];
    if (!p) return '';
    return `<figure class="photo"><img src="/big-island-snorkel/img/${esc(spot.id)}.jpg" width="${p.w}" height="${p.h}" loading="lazy" decoding="async" alt="${esc(p.alt)}"><figcaption>Photo: <a href="${esc(p.page)}" rel="noopener" target="_blank">${esc(p.author)}</a>, <a href="${esc(p.licenseUrl)}" rel="noopener license" target="_blank">${esc(p.license)}</a>, via Wikimedia Commons</figcaption></figure>`;
  }

  // The next five days for one spot: the day with the best call is the reason to come back.
  function week(spot) {
    const days = dayList();
    const calls = days.map((ymd) => ({ ymd, call: E.decideSpot(spot, ymd, inputsFor(spot.id, ymd)) }));
    return `<div class="week" role="group" aria-label="${esc(spot.name)}, next five days">${calls.map(({ ymd, call }, i) => `<button type="button" class="wk v-${call.verdict.toLowerCase()}" data-ymd="${ymd}" data-id="${esc(spot.id)}" aria-pressed="${ymd === state.ymd}"><span class="wk-day">${esc(i === 0 ? 'Today' : fmtDay(ymd, 2).replace(/^(\w{3}), \w{3} (\d+)$/, '$1 $2'))}</span><span class="wk-call">${esc(call.label)}</span></button>`).join('')}</div>`;
  }

  function detail(call, spot) {
    const tide = call.tides.find((t) => t.shallow) || call.tides[0];
    const tideLine = tide ? `<p class="tide${tide.shallow ? ' warn' : ''}">Low tide ${esc(fmtTime(tide.ms))} (${tide.ft.toFixed(1)} ft)${tide.shallow ? ': the reef gets very shallow, so float and don’t stand on coral.' : '.'}</p>` : '';
    const chips = [skillText(spot), spot.entry, spot.lifeguard ? 'Lifeguards' : null].filter(Boolean);
    const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${spot.name.replace(/\s*\(.*\)/, '')}, Hawaii`)}`;
    const src = spot.source ? `<a class="link" href="${esc(spot.source[1])}" rel="noopener" target="_blank">${esc(spot.source[0])}</a>` : '';
    return `${week(spot)}${photo(spot)}${hourBar(call)}
<ul class="why">${call.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
${tideLine}
<p class="about">${esc(spot.note)}</p>
<p class="chips">${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</p>
<p class="links"><a class="btn" href="${maps}" rel="noopener" target="_blank">Directions in Google Maps</a><button type="button" class="btn ghost share" data-id="${esc(spot.id)}">Share this spot and day</button>${src}</p>`;
  }

  function row(call, spot) {
    const open = state.open === spot.id;
    const sel = state.selected === spot.id;
    const when = call.verdict === 'GO' || call.verdict === 'GO_EARLY' ? `Calm ${esc(E.windowText(call.window))}` : call.verdict === 'EXPERIENCED' ? (call.window ? `Strong swimmers ${esc(E.windowText(call.window))}` : 'Strong swimmers only') : call.verdict === 'SKIP' ? 'Rough all day' : 'No reading';
    return `<article class="spot v-${call.verdict.toLowerCase()}${sel ? ' selected' : ''}" id="spot-${esc(spot.id)}" data-id="${esc(spot.id)}">
<h3><button type="button" class="row" aria-expanded="${open}" aria-controls="d-${esc(spot.id)}" data-id="${esc(spot.id)}">
<span class="verdict">${esc(call.label)}</span>
<span class="name"><strong>${esc(spot.name)}</strong><span class="area">${esc(spot.area)}${spot.skill === 'beginner' ? ' · beginners' : ''}${spot.lifeguard ? ' · lifeguards' : ''}${state.base ? ` · ${esc(fmtMi(E.miles(baseById[state.base], spot)))} away` : ''}</span></span>
<span class="hours"><span class="hours-text">${when}</span>${miniBar(call)}</span>
</button></h3>
<div class="detail" id="d-${esc(spot.id)}"${open ? '' : ' hidden'}>${detail(call, spot)}</div>
</article>`;
  }

  // Map: Leaflet with OpenStreetMap tiles, one marker per spot in the color of its call.
  // The board below is the full accessible alternative, so a failed map never hides a spot.
  const map = { ready: false, markers: {} };
  function mapNote(text) { const n = $('map-note'); if (n) { n.textContent = text; n.hidden = false; } }
  function initMap() {
    const el = $('map');
    if (!el) return;
    if (!window.L) { el.hidden = true; mapNote('The map did not load. Every spot is in the list.'); return; }
    const m = L.map(el, { scrollWheelZoom: false, zoomSnap: 1, attributionControl: true });
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(m);
    tiles.on('load', () => { el.dataset.tiles = 'loaded'; });
    let errors = 0;
    tiles.on('tileerror', () => { errors += 1; if (errors === 6) mapNote('Map tiles are not loading right now. The spots and their calls are still correct, and every spot is in the list.'); });
    m.fitBounds(L.latLngBounds(E.SPOTS.map((s) => [s.lat, s.lon])), { padding: [24, 24] });
    E.SPOTS.forEach((s) => {
      // Div markers are real focusable elements: Tab reaches them and Enter opens the spot.
      const mk = L.marker([s.lat, s.lon], { keyboard: true, title: s.name, alt: s.name, riseOnHover: true,
        icon: L.divIcon({ className: `mk mk-${s.id} v-no_call`, html: '<span></span>', iconSize: [22, 22] }) }).addTo(m);
      mk.bindTooltip(s.name, { direction: 'left', offset: [-12, 0] });
      mk.on('click', () => select(s.id, { open: true, scroll: true }));
      mk.getElement()?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(s.id, { open: true, scroll: true }); } });
      map.markers[s.id] = mk;
    });
    map.m = m; map.ready = true;
  }
  function paintBase() {
    if (!map.ready) return;
    if (map.base) { map.base.remove(); map.base = null; }
    const b = state.base ? baseById[state.base] : null;
    if (!b) return;
    map.base = L.marker([b.lat, b.lon], { keyboard: false, interactive: false, icon: L.divIcon({ className: 'base-pin', html: '<span></span>', iconSize: [18, 18] }) })
      .bindTooltip(`You: ${b.name}`, { permanent: true, direction: 'right', offset: [10, 0], className: 'base-tip' }).addTo(map.m);
  }
  function paintMap(callsById) {
    if (!map.ready) return;
    Object.entries(map.markers).forEach(([id, mk]) => {
      const c = callsById[id];
      const shown = !!c;
      const sel = id === state.selected;
      const name = E.SPOTS.find((s) => s.id === id).name;
      const el = mk.getElement();
      if (el) {
        el.className = el.className.replace(/\bv-\S+/g, '').replace(/\b(sel|dim)\b/g, '').trim() + ` v-${(c?.verdict || 'NO_CALL').toLowerCase()}${sel ? ' sel' : ''}${shown ? '' : ' dim'}`;
        el.setAttribute('aria-label', c ? `${name}: ${c.label}` : name);
        el.setAttribute('role', 'button');
      }
      mk.setZIndexOffset(sel ? 1000 : 0);
      mk.setTooltipContent(c ? `${name}: ${c.label}` : name);
      if (sel) mk.openTooltip(); else mk.closeTooltip();
    });
  }

  // Shareable state: ?day=YYYY-MM-DD&spot=id&from=base. Read once on load, kept current with replaceState.
  function linkFor(id) {
    const u = new URL(location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('day', state.ymd);
    if (id) u.searchParams.set('spot', id);
    if (state.base) u.searchParams.set('from', state.base);
    return u.toString();
  }
  function syncUrl() {
    try { history.replaceState(null, '', linkFor(state.selected)); } catch (e) { /* file: or sandboxed frames */ }
  }
  function readUrl() {
    const q = new URLSearchParams(location.search);
    const day = q.get('day'), spot = q.get('spot'), from = q.get('from');
    if (day && dayList().includes(day)) state.ymd = day;
    if (spot && E.SPOTS.some((s) => s.id === spot)) { state.selected = spot; state.open = spot; state.fromLink = true; }
    if (from && baseById[from]) state.base = from;
    else { try { const saved = localStorage.getItem('snorkel-base'); if (saved && baseById[saved]) state.base = saved; } catch (e) { /* storage off */ } }
  }
  async function share(id) {
    const spot = E.SPOTS.find((s) => s.id === id);
    const url = linkFor(id);
    const btn = document.querySelector(`.share[data-id="${id}"]`);
    if (navigator.share) {
      try { await navigator.share({ title: `${spot.name}: Snorkel Today`, text: `Snorkel call for ${spot.name}`, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); if (btn) btn.textContent = 'Link copied'; }
    catch (e) { if (btn) { btn.textContent = 'Copy failed'; } window.prompt('Copy this link', url); }
  }

  function select(id, opts = {}) {
    state.selected = id;
    if (opts.open) state.open = id;
    render();
    if (opts.scroll) document.getElementById(`spot-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }

  // The easiest of the calm spots: beginner entry with lifeguards first.
  function easiest(calls, byId) {
    const good = calls.filter((c) => c.verdict === 'GO' || c.verdict === 'GO_EARLY');
    const score = (c) => (byId[c.id].skill === 'beginner' ? 0 : 2) + (byId[c.id].lifeguard ? 0 : 1);
    return good.slice().sort((a, b) => score(a) - score(b) || calls.indexOf(a) - calls.indexOf(b))[0];
  }

  function render() {
    if (!state.data) return;
    const ymd = state.ymd;
    const spots = E.SPOTS.filter((s) => state.skill === 'all' || s.skill === 'beginner');
    const calls = E.rank(spots.map((s) => E.decideSpot(s, ymd, inputsFor(s.id, ymd))));
    const byId = Object.fromEntries(E.SPOTS.map((s) => [s.id, s]));
    const callsById = Object.fromEntries(calls.map((c) => [c.id, c]));
    const good = calls.filter((c) => c.verdict === 'GO' || c.verdict === 'GO_EARLY');
    const base = state.base ? baseById[state.base] : null;
    const near = base ? E.nearestCalm(calls, base) : null;
    const pick = near?.call || easiest(calls, byId) || calls[0];
    if (!state.selected || !callsById[state.selected]) { state.selected = pick?.id || null; state.open = state.selected; }

    $('spots').innerHTML = ORDER.filter((id) => callsById[id]).map((id) => row(callsById[id], byId[id])).join('');
    paintMap(callsById);
    paintBase();
    syncUrl();

    const answerGo = $('answer-go'), answerImg = $('answer-photo');
    if (pick && callsById[pick.id] && (pick.verdict !== 'NO_CALL')) {
      answerGo.hidden = false; answerGo.dataset.id = pick.id; answerGo.textContent = `Open ${byId[pick.id].name}`;
      const ph = PHOTOS[pick.id];
      if (ph) { answerImg.src = `/big-island-snorkel/img/${pick.id}.jpg`; answerImg.alt = ph.alt; answerImg.hidden = false; } else { answerImg.hidden = true; answerImg.removeAttribute('src'); }
    } else { answerGo.hidden = true; answerImg.hidden = true; }
    const dayIndex = dayList().indexOf(ymd);
    const when = dayIndex === 0 ? 'today' : dayIndex === 1 ? 'tomorrow' : `on ${fmtDay(ymd, dayIndex)}`;
    const total = calls.length;
    const value = $('answer-value'), sub = $('answer-sub');
    if (good.length > 1) {
      const allDay = good.every((c) => c.verdict === 'GO');
      const early = good.every((c) => c.verdict === 'GO_EARLY');
      value.textContent = `Calm at ${good.length} of ${total} spots${allDay ? '' : early ? ', mornings only' : ''}`;
      const kohala = good.filter((c) => byId[c.id].coast === 'kohala').length, kohalaAll = calls.filter((c) => byId[c.id].coast === 'kohala').length;
      const kona = good.length - kohala, konaAll = total - kohalaAll;
      const split = kohalaAll && konaAll && Math.abs(kohala / kohalaAll - kona / konaAll) >= 0.5 ? (kohala / kohalaAll > kona / konaAll ? ' Kohala is calmer than Kona.' : ' Kona is calmer than Kohala.') : '';
      sub.textContent = near
        ? `Nearest calm spot to ${base.name} ${when}: ${byId[pick.id].name}, ${fmtMi(near.mi)} away in a straight line, ${E.windowText(pick.window)}.${split}`
        : `Easiest ${when}: ${byId[pick.id].name}, ${E.windowText(pick.window)}${byId[pick.id].lifeguard ? ', with lifeguards' : ''}.${split}`;
    } else if (good.length === 1) {
      value.textContent = `Only ${byId[pick.id].name} looks calm`;
      sub.textContent = `${pick.label} ${when}: ${E.windowText(pick.window)}${base ? `, ${fmtMi(E.miles(base, byId[pick.id]))} from ${base.name} in a straight line` : ''}.`;
    } else if (calls[0] && calls[0].verdict === 'EXPERIENCED') {
      value.textContent = 'No easy spot';
      sub.textContent = `${byId[calls[0].id].name} is the best of a choppy day ${when}, for strong swimmers only.`;
      state.selected = state.selected || calls[0].id;
    } else if (calls[0] && calls[0].verdict === 'SKIP') {
      value.textContent = 'Stay out of the water';
      sub.textContent = `Every spot shown is rough ${when}.`;
    } else {
      value.textContent = 'No call yet';
      sub.textContent = 'The data for this day is missing. Check back after the next refresh.';
    }

    const notes = [];
    notes.push(`Sunrise ${fmtTime(sunrise(ymd))}. Mornings are usually calmer and parking fills early at the popular spots.`);
    if (E.boxJellyWindow(ymd)) notes.push('Box jellyfish window: 8 to 10 days after a full moon. The timing was studied on Oʻahu, and box jellies were reported at Spencer and other West Hawaii beaches in January 2022. Watch for warning signs, and ask a lifeguard.');
    const flood = (state.data.alerts || []).find((a) => /flood/i.test(a.event || '') && (a.ugc || []).some((u) => u === 'HIC001' || /^HIZ0(2[3-8]|5[0-4])$/.test(u)));
    if (flood) notes.push(`NWS ${flood.event} on the island. Runoff can cloud the water and carry bacteria for a few days after heavy rain. Check state Health Department advisories before going in near stream mouths or harbors.`);
    $('notes').innerHTML = notes.map((n) => `<p>${esc(n)}</p>`).join('');
  }

  function renderSources() {
    const d = state.data, s = d?.sources || {};
    const stale = d && (Date.now() - Date.parse(d.generatedAt)) / 3600000 > STALE_HOURS;
    const items = [
      `Data refreshed ${d?.generatedAt ? ago(d.generatedAt) : 'not available'}${stale ? ' (older than expected, so treat today’s call with care)' : ''}.`,
      `PacIOOS SWAN wave model: ${s.swan?.ok ? `${s.swan.spots} of ${s.swan.of} spots` : 'not available'}.`,
      `NWS surf forecast: ${s.srf?.ok && d.srfIssued ? `issued ${ago(d.srfIssued)}` : 'not available; calls use the wave model and wind'}.`,
      `NWS alerts: ${state.alertsLive ? 'checked live just now' : s.alerts?.ok ? `as of the refresh` : 'not available'}.`,
      `NWS hourly wind: ${s.wind?.ok ? `${s.wind.spots} of ${s.wind.of} spots` : 'not available'}.`,
      `NOAA tide predictions: ${s.tides?.ok ? `${s.tides.stations} stations` : 'not available'}.`
    ];
    $('sources').innerHTML = items.map((i) => `<li>${esc(i)}</li>`).join('');
  }

  async function liveAlerts() {
    try {
      const res = await fetch(ALERTS_URL, { headers: { Accept: 'application/geo+json' } });
      if (!res.ok) return;
      const j = await res.json();
      state.data.alerts = (j.features || []).map((f) => f.properties || {}).filter((p) => /surf|hazard|rip|coastal|tsunami|flood/i.test(p.event || ''))
        .map((p) => ({ event: p.event, headline: p.headline, ugc: p.geocode?.UGC || [], onset: p.onset, effective: p.effective, ends: p.ends, expires: p.expires }));
      state.alertsLive = true;
      render(); renderSources();
    } catch (e) { /* keep the alerts from the last refresh */ }
  }

  function bind() {
    $('answer-go').addEventListener('click', (e) => select(e.currentTarget.dataset.id, { open: true, scroll: true }));
    const sel = $('base');
    sel.insertAdjacentHTML('beforeend', E.BASES.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join(''));
    sel.value = state.base || '';
    sel.addEventListener('change', () => {
      state.base = sel.value || null; state.selected = null;
      try { if (state.base) localStorage.setItem('snorkel-base', state.base); else localStorage.removeItem('snorkel-base'); } catch (e) { /* storage off */ }
      render();
    });
    // A photo that fails to load leaves no empty frame; the spot's answer is unaffected.
    $('spots').addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.closest('figure')?.remove(); }, true);
    $('spots').addEventListener('click', (e) => {
      const sh = e.target.closest('button.share'); if (sh) { share(sh.dataset.id); return; }
      const wk = e.target.closest('button.wk');
      if (wk) { state.ymd = wk.dataset.ymd; state.selected = wk.dataset.id; state.open = wk.dataset.id; renderDays(); render(); document.querySelector(`#spot-${wk.dataset.id} button.wk[data-ymd="${wk.dataset.ymd}"]`)?.focus(); return; }
      const b = e.target.closest('button.row'); if (!b) return;
      const id = b.dataset.id;
      const opening = state.open !== id;
      state.open = opening ? id : null;
      state.selected = id;
      render();
      const again = document.querySelector(`#spot-${id} button.row`); if (again) again.focus();
    });
    $('days').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ymd]'); if (!b) return;
      state.ymd = b.dataset.ymd; state.selected = null; renderDays(); render();
    });
    document.querySelector('.skill').addEventListener('click', (e) => {
      const b = e.target.closest('[data-skill]'); if (!b) return;
      state.skill = b.dataset.skill; state.selected = null;
      document.querySelectorAll('.skill [data-skill]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      render();
    });
  }

  async function start() {
    // After 4 pm Hawaii time, open on tomorrow.
    const days = dayList();
    state.ymd = E.hstHour(Date.now()) >= 16 ? days[1] : days[0];
    readUrl();
    renderDays(); bind(); initMap();
    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(String(res.status));
      state.data = await res.json();
    } catch (e) {
      state.data = { spots: {}, tides: {}, alerts: [], sources: {}, generatedAt: null };
    }
    render(); renderSources();
    if (state.fromLink) document.getElementById(`spot-${state.selected}`)?.scrollIntoView({ block: 'center' });
    liveAlerts();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
