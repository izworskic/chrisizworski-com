/* Michigan Paddling Map: launches, take-outs, the river today and float trips downstream.
   Reads the weekly paddle data (GitHub data branch) and live USGS readings in the browser.
   No server function. */
(function () {
  'use strict';
  const RR = window.PaddleRiverRead;
  const FP = window.PaddleFloatPlanner;
  const DATA = RR.DATA;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KIND = {
    'carry-down': 'Carry-down launch for canoes and kayaks',
    'put-in-take-out': 'Canoe and kayak access',
    'put-in': 'Put-in only',
    'take-out': 'Take-out only',
    ramp: 'Boat ramp',
  };
  const ACCESS = { yes: 'Public access', customers: 'Customers only (livery or campground)', unknown: 'Access not stated; check before you go' };
  const HAZ = { dam: 'Dam', weir: 'Weir', waterfall: 'Waterfall' };
  const clock = (d) => d ? d.toLocaleTimeString('en-US', { timeZone: 'America/Detroit', hour: 'numeric', minute: '2-digit' }) : '';
  const hrs = (h) => (h < 1 ? Math.round(h * 60) + ' min' : h.toFixed(1).replace(/\.0$/, '') + ' h');
  const siteName = (s) => s?.name || 'Unnamed ' + (s?.kind === 'ramp' ? 'boat ramp' : 'launch');

  const state = { sites: [], byId: {}, floats: {}, hazards: [], gauges: {}, filter: 'trips', selected: null, markers: new Map(), layer: null, hazardLayer: null, map: null, sourceNotes: [] };

  async function getJson(url) {
    const r = await fetch(url, { cache: 'default' });
    if (!r.ok) throw new Error(url.split('/').pop() + ': HTTP ' + r.status);
    return r.json();
  }

  function colorFor(s) {
    if (state.floats[s.id]) return '#0a6c86';
    if (s.carryDown || s.kind === 'carry-down' || s.kind === 'put-in-take-out' || s.kind === 'put-in') return '#1f8a5b';
    return s.water?.type === 'river' ? '#6b7f88' : '#9aa9b0';
  }

  function visible(s) {
    if (state.filter === 'trips') return !!state.floats[s.id];
    if (state.filter === 'paddle') return s.kind !== 'ramp' || s.carryDown;
    if (state.filter === 'river') return s.water?.type === 'river';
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

  async function readFor(site) {
    const gid = site.gauge?.id;
    if (!gid) return null;
    const [live, normals] = await Promise.allSettled([getJson(RR.latestUrl([gid])), getJson(RR.normalsFileUrl(gid))]);
    let liveRead = null;
    if (live.status === 'fulfilled') { try { liveRead = RR.parseLatest(live.value)[gid] ?? null; } catch (_) { liveRead = null; } }
    const read = RR.readGauge({ live: liveRead ? { ...liveRead, gaugeId: gid } : null, normals: normals.status === 'fulfilled' ? normals.value : null });
    read.gaugeId = gid;
    return read;
  }

  function readHtml(site, read) {
    if (!site.gauge) return '<p class="muted">No river gauge on this water, so there is no flow read. ' + (site.water?.type === 'river' ? 'Check the river before you launch.' : '') + '</p>';
    if (!read) return '<p class="muted">Reading the gauge&hellip;</p>';
    const g = state.gauges[site.gauge.id];
    const pct = read.band.percentOfMedian != null ? ` (${read.band.percentOfMedian}% of the usual for ${esc(read.date)})` : '';
    const cfs = read.flow.cfs != null ? `${Math.round(read.flow.cfs).toLocaleString()} cubic feet per second` : '';
    const when = read.flow.at ? ' at ' + clock(new Date(read.flow.at)) : '';
    return `<div class="read band-${esc(read.band.key)}">
      <p class="read-band"><strong>${esc(read.band.label)}</strong>${esc(pct)}</p>
      ${read.band.paddle ? `<p>${esc(read.band.paddle)}</p>` : ''}
      ${cfs ? `<p class="muted">${esc(cfs)}${esc(when)}${read.range?.shortRecord ? ' · short gauge record, so the normal range is rough' : ''}</p>` : ''}
      <p><strong>Cold water:</strong> ${esc(read.coldWater.label)}</p>
      <p><strong>Trout:</strong> ${esc(read.trout.label)}</p>
      <p class="muted">USGS gauge ${esc(site.gauge.id)}${g?.name ? ' · ' + esc(g.name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/, Mi$/, ', MI')) : ''} · ${esc(site.gauge.distanceKm)} km from this site · <a href="https://waterdata.usgs.gov/monitoring-location/USGS-${encodeURIComponent(site.gauge.id)}/" rel="noopener">gauge page</a></p>
    </div>`;
  }

  function tripsHtml(site, read) {
    const entry = state.floats[site.id];
    if (!entry) return site.water?.type === 'river' ? '<p class="muted">No mapped take-out downstream within 60 km of this site.</p>' : '';
    const plan = FP.planFloats({ putIn: site, entry, sitesById: state.byId, read });
    const rows = plan.legs.map((l) => {
      const haz = l.hazards.map((h) => `<li class="haz">${esc(HAZ[h.kind] || 'Hazard')}${h.name ? ' (' + esc(h.name) + ')' : ''} at mile ${esc(h.miles)}: ${esc(h.advice)}</li>`).join('');
      const access = l.publicAccess !== 'yes' ? `<li class="muted">${esc(ACCESS[l.publicAccess] || ACCESS.unknown)}</li>` : '';
      const late = l.latestStart ? (l.fitsDaylight ? `Start by ${clock(l.latestStart)} to finish before sunset` : 'Too late today to finish before sunset') : '';
      return `<li class="trip"><button type="button" class="trip-to" data-to="${esc(l.to)}"><span class="trip-name">${esc(l.name || 'Unnamed take-out')}</span><span class="trip-miles">${esc(l.miles)} mi</span></button>
        <p class="trip-time">${hrs(l.hours.fast)} to ${hrs(l.hours.slow)} · ${esc(late)}</p>${haz || access ? `<ul>${haz}${access}</ul>` : ''}</li>`;
    }).join('');
    return `<p class="muted">${esc(plan.flowNote)} Sunset ${esc(clock(plan.sunset))}. Times assume ${esc(plan.pace)}.</p><ol class="trips">${rows}</ol><p class="fine">${esc(plan.disclaimer)}</p>`;
  }

  function detailsHtml(s) {
    const d = s.details || {};
    const bits = [];
    if (d.rampLanes) bits.push(d.rampLanes + ' ramp lane' + (d.rampLanes > 1 ? 's' : ''));
    if (d.trailerParking) bits.push(d.trailerParking + ' trailer spaces');
    if (d.carParking) bits.push(d.carParking + ' car spaces');
    if (d.toilets) bits.push('toilets');
    if (d.recreationPassport === 'Yes') bits.push('Recreation Passport required');
    if (d.accessiblePier === 'Yes') bits.push('accessible pier');
    return bits.length ? `<p class="muted">${esc(bits.join(' · '))}</p>` : '';
  }

  function renderPanel(s, read) {
    const src = (s.sources || []).map((x) => (x === 'dnr' ? 'Michigan DNR' : 'OpenStreetMap')).join(' and ');
    $('panel').innerHTML = `<article class="site">
      <p class="eyebrow">${esc(KIND[s.kind] || 'Launch')}${s.carryDown && s.kind === 'ramp' ? ' · carry-down too' : ''}</p>
      <h2>${esc(siteName(s))}</h2>
      <p class="water">${esc(s.water?.name || 'Water not named')}${s.water?.type ? ' · ' + esc({ river: 'river', lake: 'inland lake', 'great-lake': 'Great Lakes' }[s.water.type] || s.water.type) : ''}</p>
      <p>${esc(ACCESS[s.publicAccess] || ACCESS.unknown)} · <a href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}" rel="noopener">Directions</a></p>
      ${detailsHtml(s)}
      <h3>The river today</h3>${readHtml(s, read)}
      ${state.floats[s.id] || s.water?.type === 'river' ? `<h3>Float trips from here</h3>${tripsHtml(s, read)}` : ''}
      <p class="fine">Listed by ${esc(src || 'an open dataset')}.</p>
    </article>`;
    for (const b of $('panel').querySelectorAll('.trip-to')) b.addEventListener('click', () => showTakeOut(b.dataset.to));
  }

  let takeOutMarker = null;
  function showTakeOut(id) {
    const t = state.byId[id];
    if (!t) return;
    if (takeOutMarker) takeOutMarker.remove();
    takeOutMarker = L.circleMarker([t.lat, t.lon], { radius: 9, weight: 3, color: '#c98a12', fillColor: '#fff', fillOpacity: 0.6 }).addTo(state.map).bindTooltip('Take-out: ' + esc(siteName(t))).openTooltip();
    const s = state.byId[state.selected];
    state.map.fitBounds(L.latLngBounds([[s.lat, s.lon], [t.lat, t.lon]]).pad(0.3));
  }

  async function select(id, { pan = true, push = true } = {}) {
    const s = state.byId[id];
    if (!s) return;
    state.selected = id;
    if (takeOutMarker) { takeOutMarker.remove(); takeOutMarker = null; }
    if (!state.markers.has(id)) setFilter('all');
    for (const [mid, m] of state.markers) m.setStyle({ radius: mid === id ? 9 : 5, weight: mid === id ? 3 : 1, color: mid === id ? '#0b2a3a' : '#fff' });
    if (pan) state.map.setView([s.lat, s.lon], Math.max(state.map.getZoom(), 12));
    if (push) history.replaceState(null, '', '?site=' + encodeURIComponent(id));
    $('answer-value').textContent = siteName(s);
    $('answer-sub').textContent = (s.water?.name || '') + (state.floats[id] ? ' · ' + state.floats[id].legs.length + ' take-outs downstream' : '');
    renderPanel(s, null);
    const read = await readFor(s).catch(() => null);
    if (state.selected !== id) return;
    if (read) {
      $('answer-sub').textContent = read.band.label + (state.floats[id] ? ' · ' + state.floats[id].legs.length + ' take-outs downstream' : '');
    }
    renderPanel(s, read ?? (s.gauge ? RR.readGauge({ live: null, normals: null }) : null));
    if (window.matchMedia('(max-width: 719px)').matches) $('panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildSearch() {
    const rivers = new Map();
    for (const s of state.sites) if (s.water?.name && state.floats[s.id]) rivers.set(s.water.name, (rivers.get(s.water.name) || 0) + 1);
    const opts = [...rivers.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    $('rivers').innerHTML = opts.map(([r]) => `<option value="${esc(r)}"></option>`).join('');
    $('search-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('q').value.trim().toLowerCase();
      if (!q) return;
      const hits = state.sites.filter((s) => (s.water?.name || '').toLowerCase() === q || (s.name || '').toLowerCase().includes(q));
      if (!hits.length) { $('search-note').textContent = 'No launch or river by that name. Try a shorter name, such as "Au Sable".'; return; }
      $('search-note').textContent = hits.length + ' match' + (hits.length > 1 ? 'es' : '') + '.';
      const withTrips = hits.filter((s) => state.floats[s.id]);
      state.map.fitBounds(L.latLngBounds(hits.map((s) => [s.lat, s.lon])).pad(0.15));
      if (hits.length === 1 || withTrips.length === 1) select((withTrips[0] || hits[0]).id, { pan: false });
    });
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
      $('search-note').textContent = 'Showing the launches nearest you. Your location stays in your browser.';
    }, () => { $('search-note').textContent = 'Location was not shared. Search for a river instead.'; }, { timeout: 10000 });
  }

  async function start() {
    state.map = L.map('map', { preferCanvas: true, zoomControl: true }).setView([44.6, -85.4], 6);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(state.map);
    state.layer = L.layerGroup().addTo(state.map);
    state.hazardLayer = L.layerGroup().addTo(state.map);
    state.map.on('moveend', drawHazards);
    for (const b of document.querySelectorAll('[data-filter]')) b.addEventListener('click', () => setFilter(b.dataset.filter));
    $('near').addEventListener('click', nearMe);
    const [sites, floats, hazards, gauges, index] = await Promise.allSettled(['sites.json', 'floats.json', 'hazards.json', 'gauges.json', 'index.json'].map((f) => getJson(DATA + f)));
    if (sites.status !== 'fulfilled') {
      $('answer-value').textContent = 'The launch list did not load';
      $('answer-sub').textContent = 'Reload the page in a minute. The data is hosted on GitHub.';
      return;
    }
    state.sites = sites.value.sites || [];
    for (const s of state.sites) state.byId[s.id] = s;
    state.floats = floats.status === 'fulfilled' ? floats.value.floats || {} : {};
    state.hazards = hazards.status === 'fulfilled' ? hazards.value.hazards || [] : [];
    for (const g of (gauges.status === 'fulfilled' ? gauges.value.gauges : []) || []) state.gauges[g.id] = g;
    const trips = Object.keys(state.floats).length;
    if (!trips) setFilter('paddle'); else setFilter('trips');
    $('answer-value').textContent = `${state.sites.length.toLocaleString()} launches, ${trips.toLocaleString()} with float trips`;
    $('answer-sub').textContent = 'Tap a launch for the river today and every take-out downstream.';
    const gen = index.status === 'fulfilled' ? index.value.generatedAt : sites.value.generatedAt;
    $('updated').textContent = gen ? 'Launch data updated ' + new Date(gen).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '. River readings are live from USGS.' : '';
    buildSearch();
    const want = new URLSearchParams(location.search).get('site');
    if (want && state.byId[want]) select(want, { push: false });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
