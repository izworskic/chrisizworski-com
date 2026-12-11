(() => {
  'use strict';

  const eng = window.FrozenPipeEngine;
  const expBtns = [...document.querySelectorAll('[data-exp-btn]')];
  const thermIn = document.getElementById('fpThermostat');
  const thermDown = document.getElementById('fpThermDown');
  const thermUp = document.getElementById('fpThermUp');
  const sampleBtn = document.getElementById('fpLoadSampleBtn');

  const statusEl = document.getElementById('fpStatus');
  const titleEl = document.getElementById('fpResultTitle');
  const modePillEl = document.getElementById('fpModePill');
  const minValEl = document.getElementById('fpMinVal');
  const hrs28El = document.getElementById('fpHrs28Val');
  const run28El = document.getElementById('fpRun28Val');
  const bannerEl = document.getElementById('fpBanner');
  const bannerHeadEl = document.getElementById('fpBannerHead');
  const bannerDetEl = document.getElementById('fpBannerDet');
  const checklistEl = document.getElementById('fpChecklist');
  const svgEl = document.getElementById('fpTimelineSvg');
  const hoursBody = document.getElementById('fpHoursBody');

  let activeExposure = 'exterior-wall';
  let currentMode = 'sample';
  let activeLabel = 'Illustrative 14°F Cold-Snap Preview';
  let activePayload = {
    summary: eng.summarizeFreezeWindow(eng.SAMPLE_COLD_SNAP_HOURS),
    hours: eng.SAMPLE_COLD_SNAP_HOURS,
  };

  function renderSvgTimeline(hours) {
    if (!svgEl || !Array.isArray(hours) || !hours.length) return;
    const w = 680;
    const h = 190;
    const padL = 38;
    const padR = 14;
    const padT = 16;
    const padB = 26;
    const temps = hours.map((x) => x.tempF);
    const minY = Math.min(0, Math.min(...temps) - 6);
    const maxY = Math.max(40, Math.max(...temps) + 6);
    const yFor = (t) => padT + ((maxY - t) / (maxY - minY)) * (h - padT - padB);
    const xFor = (i) => padL + (i / Math.max(1, hours.length - 1)) * (w - padL - padR);

    const y28 = yFor(28);
    const y20 = yFor(20);
    const pts = hours.map((pt, i) => `${xFor(i).toFixed(1)},${yFor(pt.tempF).toFixed(1)}`).join(' ');
    const wcPts = hours.map((pt, i) => `${xFor(i).toFixed(1)},${yFor(pt.windChillF ?? pt.tempF).toFixed(1)}`).join(' ');

    const svgNs = 'http://www.w3.org/2000/svg';
    svgEl.replaceChildren();
    const mk = (tag, attrs) => {
      const el = document.createElementNS(svgNs, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      return el;
    };

    svgEl.append(
      mk('rect', { x: padL, y: y20, width: w - padL - padR, height: Math.max(0, h - padB - y20), fill: 'rgba(220,38,38,0.22)' }),
      mk('rect', { x: padL, y: y28, width: w - padL - padR, height: Math.max(0, y20 - y28), fill: 'rgba(245,158,11,0.18)' }),
      mk('line', { x1: padL, y1: y28, x2: w - padR, y2: y28, stroke: '#fbbf24', 'stroke-dasharray': '5 4', 'stroke-width': 1.5 }),
      mk('line', { x1: padL, y1: y20, x2: w - padR, y2: y20, stroke: '#f87171', 'stroke-dasharray': '5 4', 'stroke-width': 1.5 }),
      mk('polyline', { fill: 'none', stroke: '#93c5fd', 'stroke-width': 1.8, 'stroke-dasharray': '3 3', points: wcPts }),
      mk('polyline', { fill: 'none', stroke: '#38bdf8', 'stroke-width': 3.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', points: pts })
    );

    const lbl28 = mk('text', { x: 4, y: Math.max(12, y28 + 4), fill: '#fcd34d', 'font-size': '11', 'font-weight': '700' });
    lbl28.textContent = '28°F';
    const lbl20 = mk('text', { x: 4, y: Math.min(h - padB, y20 + 4), fill: '#fca5a5', 'font-size': '11', 'font-weight': '700' });
    lbl20.textContent = '20°F';
    svgEl.append(lbl28, lbl20);

    hours.forEach((pt, i) => {
      if (i % Math.max(1, Math.floor(hours.length / 6)) === 0 || i === hours.length - 1) {
        svgEl.append(mk('circle', { cx: xFor(i).toFixed(1), cy: yFor(pt.tempF).toFixed(1), r: 3.5, fill: '#ffffff', stroke: '#0284c7', 'stroke-width': 2 }));
        const t = mk('text', { x: xFor(i).toFixed(1), y: h - 7, fill: '#cbd5e1', 'font-size': '10', 'text-anchor': i === 0 ? 'start' : i === hours.length - 1 ? 'end' : 'middle' });
        t.textContent = currentMode === 'sample' ? `+${i * 2}h` : new Date(pt.startTime).toLocaleTimeString([], { hour: 'numeric' });
        svgEl.append(t);
      }
    });
  }

  function renderAll() {
    if (!eng || !activePayload) return;
    const s = activePayload.summary || {};
    const therm = Number(thermIn?.value) || 66;
    const risk = eng.classifyPipeRisk(s, { exposure: activeExposure, thermostatF: therm });
    const list = eng.buildActionChecklist(s, risk, { exposure: activeExposure, thermostatF: therm });

    titleEl.textContent = activeLabel;
    modePillEl.textContent = currentMode === 'live' ? 'LIVE NOAA NWS FORECAST' : 'ILLUSTRATIVE COLD-SNAP PREVIEW';
    minValEl.textContent = s.minTempF !== null ? `${s.minTempF}°F (${s.minWindChillF}°F wc)` : '—';
    hrs28El.textContent = `${s.hoursAtOrBelow28 || 0} hrs ≤28°F`;
    run28El.textContent = `${s.maxConsecutiveBelow28 || 0} consec. hrs`;

    bannerEl.dataset.level = risk.level;
    bannerHeadEl.textContent = risk.headline;
    bannerDetEl.textContent = risk.action;

    checklistEl.replaceChildren();
    for (const item of list) {
      const li = document.createElement('li');
      li.dataset.priority = item.priority;
      li.textContent = item.text;
      checklistEl.appendChild(li);
    }

    renderSvgTimeline(activePayload.hours);

    hoursBody.replaceChildren();
    for (const h of activePayload.hours || []) {
      const tr = document.createElement('tr');
      const when = currentMode === 'sample'
        ? `Sample ${new Date(h.startTime).toLocaleTimeString([], { hour: 'numeric' })}`
        : new Date(h.startTime).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
      [when, `${h.tempF}°F`, `${h.windChillF}°F`, `${h.windMph} mph`, h.shortForecast].forEach((val, idx) => {
        const cell = document.createElement(idx === 0 ? 'th' : 'td');
        if (idx === 0) cell.scope = 'row';
        cell.textContent = val;
        tr.appendChild(cell);
      });
      hoursBody.appendChild(tr);
    }
  }

  for (const btn of expBtns) {
    btn.addEventListener('click', () => {
      activeExposure = btn.dataset.expBtn;
      for (const b of expBtns) b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      renderAll();
    });
  }

  thermDown?.addEventListener('click', () => {
    thermIn.value = String(Math.max(45, (Number(thermIn.value) || 66) - 2));
    renderAll();
  });
  thermUp?.addEventListener('click', () => {
    thermIn.value = String(Math.min(80, (Number(thermIn.value) || 66) + 2));
    renderAll();
  });
  thermIn?.addEventListener('input', renderAll);

  sampleBtn?.addEventListener('click', () => {
    currentMode = 'sample';
    activeLabel = 'Illustrative 14°F Cold-Snap Preview';
    activePayload = { summary: eng.summarizeFreezeWindow(eng.SAMPLE_COLD_SNAP_HOURS), hours: eng.SAMPLE_COLD_SNAP_HOURS };
    statusEl.textContent = 'Showing illustrative 14°F cold-snap preview. Enter your U.S. ZIP or city for live NWS hourly temperatures.';
    renderAll();
  });

  renderAll();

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
        currentMode = 'live';
        activeLabel = `${label || 'Your U.S. location'} — Live 72h NWS Window`;
        activePayload = body;
        statusEl.textContent = `Loaded live NWS hourly freeze forecast for ${label}.`;
        renderAll();
        return true;
      } catch (err) {
        statusEl.textContent = `${err.message || 'NWS forecast temporarily unavailable.'} Showing ${currentMode === 'sample' ? 'illustrative cold-snap guide' : 'last forecast'} — check weather.gov for official advisories.`;
        return false;
      }
    },
  });
})();
