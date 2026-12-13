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
  const state = { data: null, alertsLive: false, ymd: null, skill: 'all' };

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
    box.innerHTML = dayList().map((ymd, i) => `<button type="button" class="chip" data-ymd="${ymd}" aria-pressed="${ymd === state.ymd}">${esc(fmtDay(ymd, i))}</button>`).join('');
  }

  function hourBar(call) {
    return `<div class="bar" role="img" aria-label="Hour by hour, 7 am to 4 pm: ${esc(call.hours.map((h) => `${E.hourLabel(h.hour)} ${h.level === 0 ? 'calm' : h.level === 1 ? 'choppy' : h.level === 2 ? 'rough' : 'no reading'}`).join(', '))}">${call.hours.map((h) => `<span class="cell ${h.level === null ? 'lx' : 'l' + h.level}" title="${esc(E.hourLabel(h.hour))}"></span>`).join('')}</div><div class="bar-scale" aria-hidden="true"><span>7am</span><span>noon</span><span>4pm</span></div>`;
  }

  function card(call, spot) {
    const tide = call.tides.find((t) => t.shallow) || call.tides[0];
    const tideLine = tide ? `<p class="tide${tide.shallow ? ' warn' : ''}">Low tide ${esc(fmtTime(tide.ms))} (${tide.ft.toFixed(1)} ft)${tide.shallow ? ': the reef gets very shallow, so float and don’t stand on coral.' : '.'}</p>` : '';
    const when = call.window ? `<p class="when">${call.verdict === 'EXPERIENCED' ? 'Best hours for strong swimmers' : 'Calm'}: <strong>${esc(E.windowText(call.window))}</strong></p>` : '';
    const chips = [spot.skill === 'beginner' ? 'Good for beginners' : spot.skill === 'experienced' ? 'Experienced snorkelers' : 'Confident swimmers', spot.entry, spot.lifeguard ? 'Lifeguards' : null].filter(Boolean);
    const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${spot.name.replace(/\s*\(.*\)/, '')}, Hawaii`)}`;
    const src = spot.source ? ` · <a href="${esc(spot.source[1])}" rel="noopener" target="_blank">${esc(spot.source[0])}</a>` : '';
    return `<article class="spot v-${call.verdict.toLowerCase()}" id="spot-${esc(spot.id)}">
<header><span class="verdict">${esc(call.label)}</span><h3>${esc(spot.name)}</h3><p class="area">${esc(spot.area)}</p></header>
${when}${hourBar(call)}
<ul class="why">${call.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
${tideLine}
<p class="about">${esc(spot.note)}</p>
<p class="chips">${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</p>
<p class="links"><a href="${maps}" rel="noopener" target="_blank">Find it on Google Maps</a>${src}</p>
</article>`;
  }

  function render() {
    if (!state.data) return;
    const ymd = state.ymd;
    const spots = E.SPOTS.filter((s) => state.skill === 'all' || s.skill === 'beginner');
    const calls = E.rank(spots.map((s) => E.decideSpot(s, ymd, inputsFor(s.id, ymd))));
    const byId = Object.fromEntries(E.SPOTS.map((s) => [s.id, s]));
    $('spots').innerHTML = calls.map((c) => card(c, byId[c.id])).join('');

    const best = calls[0];
    const dayIndex = dayList().indexOf(ymd);
    if (best && (best.verdict === 'GO' || best.verdict === 'GO_EARLY')) {
      $('answer-value').textContent = `${byId[best.id].name}, ${E.windowText(best.window)}`;
      const others = calls.slice(1).filter((c) => c.verdict === 'GO' || c.verdict === 'GO_EARLY').length;
      $('answer-sub').textContent = `${best.label} ${dayIndex === 0 ? 'today' : 'on ' + fmtDay(ymd, dayIndex)}.${others ? ` ${others} more ${others === 1 ? 'spot looks' : 'spots look'} calm too.` : ' It is the only spot that looks calm.'}`;
    } else if (best && best.verdict === 'EXPERIENCED') {
      $('answer-value').textContent = 'No easy spot this day';
      $('answer-sub').textContent = `${byId[best.id].name} is the best of a choppy day, for strong swimmers only.`;
    } else if (best && best.verdict === 'SKIP') {
      $('answer-value').textContent = 'Stay out of the water';
      $('answer-sub').textContent = 'Every spot shown is rough on this day.';
    } else {
      $('answer-value').textContent = 'No call yet';
      $('answer-sub').textContent = 'The data for this day is missing. Check back after the next refresh.';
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
    $('days').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ymd]'); if (!b) return;
      state.ymd = b.dataset.ymd; renderDays(); render();
    });
    document.querySelector('.skill').addEventListener('click', (e) => {
      const b = e.target.closest('[data-skill]'); if (!b) return;
      state.skill = b.dataset.skill;
      document.querySelectorAll('.skill [data-skill]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      render();
    });
  }

  async function start() {
    // After 4 pm Hawaii time, open on tomorrow.
    const days = dayList();
    state.ymd = E.hstHour(Date.now()) >= 16 ? days[1] : days[0];
    renderDays(); bind();
    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(String(res.status));
      state.data = await res.json();
    } catch (e) {
      state.data = { spots: {}, tides: {}, alerts: [], sources: {}, generatedAt: null };
    }
    render(); renderSources();
    liveAlerts();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
