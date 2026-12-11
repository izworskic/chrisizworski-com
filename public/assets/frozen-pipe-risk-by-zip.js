(() => {
  'use strict';

  const eng = window.FrozenPipeEngine;
  const expSel = document.getElementById('fpExposure');
  const thermIn = document.getElementById('fpThermostat');
  const statusEl = document.getElementById('fpStatus');
  const resultEl = document.getElementById('fpResult');
  const titleEl = document.getElementById('fpResultTitle');
  const minValEl = document.getElementById('fpMinVal');
  const hrs28El = document.getElementById('fpHrs28Val');
  const run28El = document.getElementById('fpRun28Val');
  const bannerEl = document.getElementById('fpBanner');
  const bannerHeadEl = document.getElementById('fpBannerHead');
  const bannerDetEl = document.getElementById('fpBannerDet');
  const hoursBody = document.getElementById('fpHoursBody');

  let lastPayload = null;
  let lastLabel = '';

  function renderVerdict() {
    if (!lastPayload || !eng) return;
    resultEl.hidden = false;
    titleEl.textContent = `${lastLabel || 'Your U.S. location'} — 72h NWS Freeze Window`;
    const s = lastPayload.summary || {};
    minValEl.textContent = s.minTempF !== null ? `${s.minTempF}°F (${s.minWindChillF}°F wc)` : '—';
    hrs28El.textContent = `${s.hoursAtOrBelow28 || 0} hrs ≤28°F`;
    run28El.textContent = `${s.maxConsecutiveBelow28 || 0} consec. hrs`;

    const risk = eng.classifyPipeRisk(s, {
      exposure: expSel?.value || 'exterior-wall',
      thermostatF: thermIn?.value || 66,
    });
    bannerEl.dataset.level = risk.level;
    bannerHeadEl.textContent = risk.headline;
    bannerDetEl.textContent = risk.action;

    hoursBody.replaceChildren();
    for (const h of lastPayload.hours || []) {
      const tr = document.createElement('tr');
      const when = new Date(h.startTime).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
      const cells = [when, `${h.tempF}°F`, `${h.windChillF}°F`, `${h.windMph} mph`, h.shortForecast];
      cells.forEach((val, idx) => {
        const cell = document.createElement(idx === 0 ? 'th' : 'td');
        if (idx === 0) cell.scope = 'row';
        cell.textContent = val;
        tr.appendChild(cell);
      });
      hoursBody.appendChild(tr);
    }
  }

  for (const el of [expSel, thermIn]) {
    el?.addEventListener('change', renderVerdict);
    el?.addEventListener('input', renderVerdict);
  }

  window.CizZipSpots?.bind({
    storageKey: 'ciz:frozen-pipe:spots:v1',
    form: document.getElementById('fpForm'),
    placeInput: document.getElementById('fpPlace'),
    locateBtn: document.getElementById('fpLocate'),
    statusEl,
    savedBox: document.getElementById('savedSpotsBox'),
    onResolve: async (label, lat, lon) => {
      statusEl.textContent = `Checking live 72-hour NWS freeze window for ${label}…`;
      try {
        const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
        const r = await fetch(`/api/frozen-pipe-risk?${q.toString()}`, { headers: { Accept: 'application/json' } });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Freeze forecast lookup failed');
        lastPayload = body;
        lastLabel = label;
        statusEl.textContent = '';
        renderVerdict();
        return true;
      } catch (err) {
        statusEl.textContent = err.message || 'NWS 72-hour forecast is temporarily unavailable.';
        return false;
      }
    },
  });
})();
