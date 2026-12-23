/* River Ship Watch: turn recent public AIS reports into tested passage windows for riverbank
 * viewpoints on any corridor model built by scripts/build-passage-model.mjs.
 *
 * Every window comes from the inline model: median travel times from NOAA passages plus
 * split-conformal half-widths for the (viewpoint, lead time) pairs that met the release bar on
 * held-out days. A ship gets a window only when its newest report is fresh and moving along the
 * channel, and only within a published lead time. Never a schedule or promise.
 * Optional: data-max-report-age-min on the board drops any window whose source report is older
 * than that many minutes (the Detroit page keeps its 10-minute freshness rule this way).
 * Emits 'rsw:data' and 'rsw:view' events on the board so an optional map (river-ship-map.js) can
 * draw the same reports without a second request.
 * Requires RiverPassage (river-passage.js), #rswModel and a #rswBoard with data-api. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RiverShipWatch = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const root = typeof self !== 'undefined' ? self : globalThis;
  const ZONE = 'America/Detroit';
  const COMMERCIAL = t => t === null || t === undefined || (t >= 60 && t <= 89);
  const bucketOf = h => h < 2 ? '0-2h' : h < 6 ? '2-6h' : h < 12 ? '6-12h' : '12h+';

  function forecasts(model, vessels, now, corridor, opts) {
    const out = [];
    const nowMs = now instanceof Date ? now.getTime() : now;
    const maxAgeMs = opts && Number.isFinite(opts.maxReportAgeMin) ? opts.maxReportAgeMin * 60000 : Infinity;
    for (const v of vessels || []) {
      const motion = v.motion || {};
      if (motion.approachEligible !== true) continue;
      if (!COMMERCIAL(v.shipType)) continue;
      if (Number.isFinite(v.lengthMeters) && v.lengthMeters < 50) continue;
      const seen = Date.parse(v.seen);
      if (!Number.isFinite(seen) || seen > nowMs || nowMs - seen > maxAgeMs) continue;
      const pr = corridor.project(v.lat, v.lon);
      if (!pr || pr.offsetKm > corridor.MAX_OFFSET_KM) continue;
      const course = Number.isFinite(motion.courseOverGround) ? motion.courseOverGround : v.course;
      const dir = corridor.directionFromCourse(pr.km, course);
      if (!dir) continue;
      for (const [vid, view] of Object.entries(model.viewpoints)) {
        const vkm = view.km;
        if (dir > 0 ? pr.km >= vkm - 0.5 : pr.km <= vkm + 0.5) continue;
        const c = Math.round(pr.km / model.checkpointKm) * model.checkpointKm;
        if (dir > 0 ? c >= vkm : c <= vkm) continue;
        const med = model.medians[(dir > 0 ? 'up' : 'down') + '|' + c + '|' + vid];
        if (!med) continue;
        const pace = med.m / Math.abs(vkm - c);
        const minutes = med.m + (dir > 0 ? c - pr.km : pr.km - c) * pace;
        if (!(minutes > 0)) continue;
        const bucket = bucketOf(minutes / 60);
        const w = model.windows[vid] && model.windows[vid][bucket];
        if (!w) continue;
        const median = seen + minutes * 60000;
        const earliest = median - w.halfWidthMin * 60000, latest = median + w.halfWidthMin * 60000;
        if (latest < nowMs) continue;
        out.push({ viewpoint: vid, mmsi: String(v.mmsi), name: v.name || null, dir, earliest, latest, median,
          reportSeen: seen, bucket, hitRate: w.hitRate, testPassages: w.testPassages,
          lengthFt: Number.isFinite(v.lengthMeters) ? Math.round(v.lengthMeters * 3.28084) : null });
      }
    }
    return out.sort((a, b) => a.earliest - b.earliest);
  }

  const clock = ms => new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
  function windowText(f) {
    const a = clock(f.earliest), b = clock(f.latest);
    const [ah, ap] = a.split(' '), [bh, bp] = b.split(' ');
    return ap === bp ? ah + '–' + bh + ' ' + bp : a + ' – ' + b;
  }
  function relative(f, nowMs) {
    if (f.earliest <= nowMs) return 'Could be passing now';
    const m = Math.round((f.earliest - nowMs) / 60000);
    if (m < 1) return 'Any minute now';
    if (m < 60) return 'In about ' + m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    return 'In about ' + h + ' h' + (r ? ' ' + r + ' min' : '');
  }
  const horizonHours = (model, vid) => (model.windows[vid] && model.windows[vid]['2-6h']) ? 6 : 2;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function renderList(rows, nowMs, labels) {
    return rows.map((f, i) => '<li class="rsw-pass' + (i === 0 ? ' is-next' : '') + '">' +
      '<p class="rsw-when"><strong>' + esc(windowText(f)) + '</strong><span>' + esc(relative(f, nowMs)) + '</span></p>' +
      '<p class="rsw-ship">' + esc(f.name || 'Unnamed vessel (MMSI ' + f.mmsi + ')') + '</p>' +
      '<p class="rsw-meta">' + esc(f.dir > 0 ? labels.positive : labels.negative) + (f.lengthFt ? ' · ' + f.lengthFt + ' ft' : '') +
      ' · from its ' + esc(clock(f.reportSeen)) + ' report</p>' +
      '<p class="rsw-basis">' + Math.round(f.hitRate * 100) + '% of ' + f.testPassages + ' tested 2025 passages fell inside a window like this.</p></li>').join('');
  }

  // Compare only estimates already published for the same voyage and report.
  function routeWindows(rows, lead) {
    if (!lead || !/^\d{9}$/.test(lead.mmsi)) return [];
    return rows.filter(r => r.mmsi === lead.mmsi && r.dir === lead.dir && r.reportSeen === lead.reportSeen)
      .sort((a, b) => a.median - b.median);
  }

  const localDay = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'short', day: 'numeric' });
  function dayLabel(f, now) {
    const first = localDay.format(f.earliest), last = localDay.format(f.latest);
    if (first !== last) return first + ' – ' + last;
    return first === localDay.format(now) ? 'Today' : first;
  }

  function renderTown(rows, now, labels) {
    const lead = rows[0];
    if (!lead) return '';
    const direction = f => f.dir > 0 ? labels.positive : labels.negative;
    const name = f => esc(f.name || 'MMSI ' + f.mmsi);
    const other = rows.slice(1).map(f => `<li><strong>${name(f)}</strong> · ${esc(direction(f))}
      <span>${dayLabel(f, now)} · ${windowText(f)} ET</span></li>`).join('');
    return `<li class="next-ship"><div class="ship-id"><strong>${name(lead)}</strong>
      <span>${esc(direction(lead))}${lead.lengthFt ? ' · ' + lead.lengthFt + ' ft' : ''}</span></div>
      <p class="pass-time">${windowText(lead)}</p>
      <p class="pass-date">${dayLabel(lead, now)} · Eastern time <b>${relative(lead, now)}</b></p>
      <details class="estimate-info"><summary>Estimate from the ${clock(lead.reportSeen)} report</summary>
      <p>In 2025, ${Math.round(lead.hitRate * 100)}% of ${lead.testPassages} comparable test passages fell within this window. Stops, ice or changes in speed can shift it.</p></details>
      ${other ? '<details class="other-ships"><summary>' + (rows.length - 1) + ' more ' + (rows.length === 2 ? 'ship' : 'ships') + ' at this spot</summary><ol>' + other + '</ol></details>' : ''}
    </li>`;
  }

  function mount(doc, opts) {
    const o = Object.assign({ fetch: root.fetch && root.fetch.bind(root), now: () => Date.now(), refreshMs: 180000 }, opts || {});
    const el = doc.getElementById('rswBoard'), holder = doc.getElementById('rswModel');
    if (!el || !holder || !root.RiverPassage) return null;
    let model;
    try { model = JSON.parse(holder.textContent); } catch (_) { return null; }
    const corridor = root.RiverPassage.create({ channel: model.geometry.channel, viewpoints: model.geometry.viewpoints, refLat: model.geometry.refLat, maxOffsetKm: model.geometry.maxOffsetKm });
    const labels = { positive: model.geometry.positiveLabel, negative: model.geometry.negativeLabel };
    el.setAttribute('data-js', '');
    const list = el.querySelector('[data-rsw-list]'), status = el.querySelector('[data-rsw-status]');
    const tabs = Array.from(el.querySelectorAll('[data-rsw-view]'));
    const stops = Array.from(el.querySelectorAll('[data-rsw-stop]'));
    const route = el.querySelector('[data-route]');
    const jump = el.querySelector('[data-map-jump]');
    const heading = el.querySelector('[data-town-title]');
    const checked = el.querySelector('[data-checked]');
    const checkLabel = el.querySelector('[data-check-label]');
    const town = id => tabs.find(t => t.dataset.rswView === id)?.querySelector('strong')?.textContent || '';
    const first = tabs[0] && tabs[0].dataset.rswView;
    const asked = new URL(root.location.href).searchParams.get('view');
    let view = tabs.some(t => t.dataset.rswView === asked) && model.viewpoints[asked] ? asked : first;
    const maxAge = Number(el.dataset.maxReportAgeMin);
    const ageOpts = Number.isFinite(maxAge) && maxAge > 0 ? { maxReportAgeMin: maxAge } : null;
    const fresh = (r, nowMs) => !ageOpts || nowMs - r.reportSeen <= ageOpts.maxReportAgeMin * 60000;
    let latest = null, timer = null, request = 0, lastHtml = '', lastRoute = '';
    function paintTown(now) {
      heading.textContent = town(view);
      if (!latest) {
        status.textContent = 'Checking ship reports…';
        return;
      }
      const eligible = latest.rows.filter(r => r.latest >= now && fresh(r, now));
      const rows = eligible.filter(r => r.viewpoint === view);
      const lead = rows[0];
      const state = latest.error ? 'error' : lead ? 'windows' : 'empty';
      el.dataset.state = state;
      jump.dataset.mapJump = lead?.mmsi || '';
      jump.textContent = lead ? 'Show ship on map ↓' : 'View river map ↓';
      checked.textContent = latest.error ? 'Retry' : 'Checked ' + clock(latest.checkedAt);
      checkLabel.textContent = lead ? 'Next ship · Estimated' : 'Next ship';
      const hours = horizonHours(model, view);
      const message = latest.error ? 'Ship reports are unavailable. Try again or check the river camera.'
        : lead ? town(view) + ' · ' + (lead.name || 'Ship') + ' · ' + dayLabel(lead, now) + ', ' + windowText(lead) + ' Eastern.'
        : 'No passage estimate for ' + town(view) + ' in the next ' + hours + ' hours. A ship may still pass without a recent report.';
      if (status.textContent !== message) status.textContent = message;
      const open = [...list.querySelectorAll('details[open]')].map(d => d.className);
      const nextHtml = renderTown(rows, now, labels);
      if (nextHtml !== lastHtml) {
        lastHtml = nextHtml;
        const focus = list.contains(doc.activeElement) && doc.activeElement.closest('details')?.className;
        list.innerHTML = nextHtml;
        list.querySelectorAll('details').forEach(d => {
          d.open = open.includes(d.className);
          if (focus === d.className) d.querySelector('summary').focus({ preventScroll: true });
        });
      }
      const windows = routeWindows(eligible, lead);
      route.hidden = windows.length < 2;
      const compare = route.hidden ? '' : `<h3>Follow ${esc(lead.name || lead.mmsi)} ${lead.dir > 0 ? 'downriver' : 'upriver'}</h3>
        <p>Estimated times at each town · Eastern</p>
        <ol>${windows.map(r => `<li${r.viewpoint === view ? ' aria-current="location"' : ''}><strong>${esc(town(r.viewpoint))}</strong>
          <span>${windowText(r)}</span><small>${dayLabel(r, now)}</small></li>`).join('')}</ol>`;
      if (compare !== lastRoute) { lastRoute = compare; route.innerHTML = compare; }
    }

    const emit = (type, detail) => { if (type === 'rsw:data') el.rswData = detail; try { el.dispatchEvent(new root.CustomEvent(type, { detail })); } catch (_) { /* map is optional */ } };
    function paint() {
      tabs.forEach(t => t.setAttribute('aria-pressed', String(t.dataset.rswView === view)));
      stops.forEach(stop => { stop.hidden = stop.dataset.rswStop !== view; });
      el.setAttribute('data-view', view);
      emit('rsw:view', { view });
      if (route) return paintTown(o.now());
      if (!latest) return;
      const nowMs = o.now();
      if (latest.error) {
        list.innerHTML = '';
        el.setAttribute('data-state', 'error');
        status.textContent = 'Ship reports are unavailable right now, so no window can be shown. Try again in a few minutes.';
        return;
      }
      const rows = latest.rows.filter(r => r.viewpoint === view && r.latest >= nowMs && fresh(r, nowMs));
      const horizon = 'the next ' + horizonHours(model, view) + ' hours';
      list.innerHTML = renderList(rows, nowMs, labels);
      if (rows.length) {
        el.setAttribute('data-state', 'windows');
        status.textContent = rows.length + (rows.length === 1 ? ' ship' : ' ships') + ' forecast within ' + horizon + '. Checked ' + clock(latest.checkedAt) + '.';
      } else {
        el.setAttribute('data-state', 'empty');
        status.textContent = 'No ship is forecast to pass within ' + horizon + ' from the reports received at ' + clock(latest.checkedAt) +
          (ageOpts ? ' (only reports from the last ' + ageOpts.maxReportAgeMin + ' minutes count)' : '') +
          '. A ship can still appear: one may be anchored, out of receiver range, or not yet reporting a steady course.';
      }
    }
    async function load() {
      const id = ++request;
      if (checked) {
        if (latest) paintTown(o.now());
        checked.textContent = 'Checking…';
      } else status.textContent = 'Checking recent ship reports…';
      try {
        const res = await o.fetch(el.dataset.api, { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (id !== request) return;
        if (!data || data.ok === false || !Array.isArray(data.vessels)) throw new Error('unavailable');
        latest = { rows: forecasts(model, data.vessels, o.now(), corridor, ageOpts), checkedAt: Date.parse(data.checkedAt || data.generatedAt) || o.now(), vessels: data.vessels };
      } catch (_) {
        if (id !== request) return;
        latest = { error: true, rows: [], checkedAt: o.now(), vessels: [] };
      }
      emit('rsw:data', { vessels: latest.vessels, rows: latest.rows, checkedAt: latest.checkedAt, error: !!latest.error, view, maxReportAgeMin: ageOpts ? ageOpts.maxReportAgeMin : null });
      paint();
    }
    tabs.forEach(t => t.addEventListener('click', () => {
      if (route && view !== t.dataset.rswView) { lastHtml = ''; list.innerHTML = ''; }
      view = t.dataset.rswView;
      const u = new URL(root.location.href);
      if (view === first) u.searchParams.delete('view'); else u.searchParams.set('view', view);
      root.history.replaceState(null, '', u);
      paint();
    }));
    const refresh = el.querySelector('[data-rsw-refresh]');
    if (refresh) refresh.addEventListener('click', load);
    const schedule = () => { clearInterval(timer); if (o.refreshMs && doc.visibilityState !== 'hidden') timer = setInterval(load, o.refreshMs); };
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') load(); schedule(); });
    // Between fetches, expire stale reports and update times on the selected river watch.
    if (route && o.refreshMs) setInterval(() => {
      if (!latest || doc.visibilityState === 'hidden') return;
      const previousLead = jump.dataset.mapJump;
      paintTown(o.now());
      if (jump.dataset.mapJump !== previousLead) emit('rsw:view', { view });
    }, 30000);
    paint(); load(); schedule();
    return { load, paint, get view() { return view; }, get latest() { return latest; } };
  }

  if (typeof document !== 'undefined') {
    const run = () => { try { mount(document); } catch (_) { /* static explanation stays */ } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }
  return { forecasts, windowText, relative, horizonHours, mount, dayLabel, routeWindows };
});
