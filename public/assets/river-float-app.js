(() => {
  'use strict';

  const DOMAIN = 'river';
  const selSpot = document.getElementById('rfSpot');
  const craftBtns = [...document.querySelectorAll('[data-rf-craft]')];
  const milesSlider = document.getElementById('rfMiles');
  const milesOut = document.getElementById('rfMilesOut');
  const launchSlider = document.getElementById('rfLaunch');
  const launchOut = document.getElementById('rfLaunchOut');
  const alertEl = document.getElementById('rfAlert');
  const errEl = document.getElementById('rfErr');
  const verdictEl = document.getElementById('rfVerdict');
  const headlineEl = document.getElementById('rfHeadline');
  const subEl = document.getElementById('rfSub');
  const deltaEl = document.getElementById('rfDelta');
  const updatedEl = document.getElementById('rfUpdated');
  const sunsetSvg = document.getElementById('rfSunsetSvg');
  const sunsetTxt = document.getElementById('rfSunsetTxt');
  const hydroSvg = document.getElementById('rfHydroSvg');
  const hydroMeta = document.getElementById('rfHydroMeta');
  const authLink = document.getElementById('rfAuthLink');
  const saveBtn = document.getElementById('rfSave');
  const icsBtn = document.getElementById('rfIcs');
  const savedWrap = document.getElementById('rfSaved');

  let activeCraft = 'tube';
  let lastData = null;

  const fmtH = (h) => {
    const mins = Math.round(h * 60) % 1440;
    const hh = Math.floor(mins / 60);
    const mm = mins % 60;
    const ap = hh >= 12 ? 'PM' : 'AM';
    return `${hh % 12 === 0 ? 12 : hh % 12}:${String(mm).padStart(2, '0')} ${ap}`;
  };
  const mk = (tag, attrs = {}, text = null) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== null) el.textContent = String(text);
    return el;
  };

  function updateSunsetRace() {
    if (!lastData || !sunsetSvg) return;
    const miles = Number(milesSlider?.value) || lastData.defaultMiles || 4.5;
    const launchH = Number(launchSlider?.value) || 11;
    if (milesOut) milesOut.textContent = `${miles.toFixed(1)} mi`;
    if (launchOut) launchOut.textContent = fmtH(launchH);

    const spd = activeCraft === 'kayak' ? lastData.kayakSpeedMph : activeCraft === 'wade' ? 0 : lastData.tubeSpeedMph;
    const durH = spd > 0 ? miles / spd : 0;
    const finishH = launchH + durH;
    const sunsetH = lastData.sunsetH || 19.5;
    const safeCutoff = sunsetH - 0.5;
    const ok = activeCraft === 'wade' || finishH <= safeCutoff;

    sunsetSvg.replaceChildren();
    const W = 680; const H = 88; const minH = 6; const maxH = 22;
    const xOf = (hr) => 28 + ((Math.max(minH, Math.min(maxH, hr)) - minH) / (maxH - minH)) * (W - 56);

    // Base daylight track + twilight shade after sunset
    sunsetSvg.append(mk('rect', { x: 28, y: 28, width: W - 56, height: 22, rx: 11, fill: '#134e4a' }));
    const sunX = xOf(sunsetH);
    sunsetSvg.append(mk('rect', { x: sunX, y: 28, width: Math.max(0, W - 28 - sunX), height: 22, rx: 6, fill: '#1e1b4b' }));
    sunsetSvg.append(mk('line', { x1: sunX, y1: 14, x2: sunX, y2: 60, stroke: '#fbbf24', 'stroke-width': 2.5, 'stroke-dasharray': '4 3' }));
    sunsetSvg.append(mk('text', { x: sunX, y: 12, fill: '#fde68a', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, `Sunset ${lastData.sunset}`));

    if (spd > 0) {
      const lx = xOf(launchH);
      const fx = xOf(Math.min(maxH, finishH));
      sunsetSvg.append(mk('rect', { x: lx, y: 31, width: Math.max(10, fx - lx), height: 16, rx: 8, fill: ok ? '#10b981' : '#ef4444' }));
      sunsetSvg.append(mk('circle', { cx: lx, cy: 39, r: 6, fill: '#fff', stroke: '#0f766e', 'stroke-width': 2 }));
      sunsetSvg.append(mk('circle', { cx: fx, cy: 39, r: 6, fill: ok ? '#6ee7b7' : '#fca5a5', stroke: '#fff', 'stroke-width': 2 }));
    }

    for (const tick of [6, 9, 12, 15, 18, 21]) {
      sunsetSvg.append(mk('text', { x: xOf(tick), y: 76, fill: '#99f6e4', 'font-size': 10, 'text-anchor': 'middle' }, fmtH(tick).replace(':00 ', '')));
    }

    if (sunsetTxt) {
      if (activeCraft === 'wade') {
        sunsetTxt.textContent = `Wading mode: Sunset is ${lastData.sunset}. Current live flow: ${Math.round(lastData.cfs).toLocaleString()} cfs (${lastData.surgePct >= 0 ? '+' : ''}${lastData.surgePct}% in 6h).`;
      } else {
        const mins = Math.round(durH * 60);
        sunsetTxt.textContent = `${ok ? 'ON TIME' : 'LATE TAKE-OUT WARNING'}: Launching at ${fmtH(launchH)} for ${miles.toFixed(1)} mi (~${spd.toFixed(1)} mph -> ${Math.floor(mins / 60)}h ${mins % 60}m) puts you at the take-out around ${fmtH(finishH)} (sunset ${lastData.sunset}).`;
      }
    }
  }

  function drawHydro(data) {
    if (!hydroSvg || !data.hydrograph?.length) return;
    hydroSvg.replaceChildren();
    const pts = data.hydrograph;
    const W = 680; const H = 175; const padL = 52; const padR = 16; const padT = 18; const padB = 26;
    const maxQ = Math.max(...pts.map((p) => p.cfs), data.tubeMaxCfs * 1.05, 150);
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - Math.min(maxQ, Math.max(0, v)) / maxQ) * (H - padT - padB);

    // Prime tubing band
    const yTop = mapY(data.tubePrimeMax);
    const yBot = mapY(data.tubePrimeMin);
    hydroSvg.append(mk('rect', { x: padL, y: yTop, width: W - padL - padR, height: Math.max(4, yBot - yTop), fill: 'rgba(16,185,129,0.18)' }));
    hydroSvg.append(mk('text', { x: padL + 8, y: yTop + 13, fill: '#6ee7b7', 'font-size': 10, 'font-weight': 700 }, `PRIME TUBE BAND (${data.tubePrimeMin}–${data.tubePrimeMax} cfs)`));

    // Max tube ceiling
    const yMax = mapY(data.tubeMaxCfs);
    hydroSvg.append(mk('line', { x1: padL, y1: yMax, x2: W - padR, y2: yMax, stroke: '#ef4444', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
    hydroSvg.append(mk('text', { x: padL - 5, y: yMax + 3, fill: '#fca5a5', 'font-size': 9.5, 'text-anchor': 'end' }, `${data.tubeMaxCfs}`));

    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.cfs).toFixed(1)}`).join(' ');
    hydroSvg.append(mk('path', { d, fill: 'none', stroke: '#2dd4bf', 'stroke-width': 3 }));

    const step = Math.max(1, Math.floor(pts.length / 6));
    pts.forEach((p, i) => {
      if (i % step === 0 || i === pts.length - 1) {
        hydroSvg.append(mk('circle', { cx: mapX(i), cy: mapY(p.cfs), r: 3.5, fill: '#fff', stroke: '#2dd4bf', 'stroke-width': 2 }));
        hydroSvg.append(mk('text', { x: mapX(i), y: H - 7, fill: '#94a3b8', 'font-size': 10, 'text-anchor': 'middle' }, i === pts.length - 1 ? 'Now' : String(p.t).slice(11, 16)));
      }
    });
    if (hydroMeta) {
      hydroMeta.textContent = `Live: ${Math.round(data.cfs).toLocaleString()} cfs · 6h Surge: ${data.surgePct >= 0 ? '+' : ''}${data.surgePct}% · Water Temp: ${data.waterTempF !== null ? `${data.waterTempF}°F` : 'No sensor'}`;
    }
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const list = window.FieldStateKit.readSaved(DOMAIN);
    if (!list.length) {
      savedWrap.innerHTML = '<span style="font-size:0.82rem;color:#64748b;">Save your home river to track cfs changes since your last check (device-only).</span>';
      return;
    }
    savedWrap.replaceChildren();
    for (const item of list) {
      const chip = document.createElement('span');
      chip.className = 'rf-chip';
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = item.label;
      go.addEventListener('click', () => { if (selSpot) selSpot.value = item.id; load(true); });
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.setAttribute('aria-label', `Remove ${item.label}`);
      rm.textContent = '×';
      rm.addEventListener('click', () => {
        window.FieldStateKit.writeSaved(DOMAIN, list.filter((x) => x.id !== item.id));
        renderSaved();
      });
      chip.append(go, rm);
      savedWrap.append(chip);
    }
  }

  async function load(resetMiles = false) {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    const id = selSpot?.value || 'guadalupe-tx';
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=river&id=${encodeURIComponent(id)}&craft=${encodeURIComponent(activeCraft)}`);
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;
      if (resetMiles && milesSlider) milesSlider.value = String(data.defaultMiles || 4.5);

      if (alertEl) {
        if (data.alerts?.length) {
          alertEl.hidden = false;
          alertEl.textContent = `ACTIVE NWS HAZARD: ${data.alerts.map((a) => a.event).join(' · ')}`;
        } else alertEl.hidden = true;
      }

      // Update simultaneous 3-craft dispatch badges
      for (const b of craftBtns) {
        const c = b.dataset.rfCraft;
        const badge = b.querySelector('.rf-pill-badge');
        const st = data.craftMatrix?.[c] || 'CAUTION';
        if (badge) { badge.setAttribute('data-st', st); badge.textContent = st; }
      }

      if (verdictEl) verdictEl.setAttribute('data-status', data.status);
      if (headlineEl) headlineEl.textContent = data.headline;
      if (updatedEl) updatedEl.textContent = `USGS ${data.usgsSite} · ${data.gageFt ? `${data.gageFt} ft · ` : ''}${String(data.observedAt || '').slice(0, 16).replace('T', ' ')}`;
      if (subEl) subEl.textContent = `${data.name} (${data.reachName}). ${data.note}`;
      if (authLink && data.authorityUrl) authLink.href = data.authorityUrl;

      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, data.riverId, Math.round(data.cfs), 'cfs');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; } else deltaEl.hidden = true;
      }

      updateSunsetRace();
      drawHydro(data);
    } catch (e) {
      if (errEl) { errEl.hidden = false; errEl.textContent = `Live USGS river stream temporarily unavailable (${e.message}). Reference flow cutoffs below remain active.`; }
    }
  }

  selSpot?.addEventListener('change', () => load(true));
  for (const b of craftBtns) {
    b.addEventListener('click', () => {
      activeCraft = b.dataset.rfCraft;
      for (const x of craftBtns) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
      load(false);
    });
  }
  milesSlider?.addEventListener('input', updateSunsetRace);
  launchSlider?.addEventListener('input', updateSunsetRace);

  saveBtn?.addEventListener('click', () => {
    if (!window.FieldStateKit || !selSpot) return;
    const list = window.FieldStateKit.readSaved(DOMAIN);
    const id = selSpot.value;
    const label = selSpot.options[selSpot.selectedIndex]?.text || id;
    if (!list.some((x) => x.id === id)) {
      list.unshift({ id, label });
      window.FieldStateKit.writeSaved(DOMAIN, list.slice(0, 6));
      renderSaved();
    }
  });
  icsBtn?.addEventListener('click', () => {
    if (!window.FieldStateKit || !lastData) return;
    const dt = new Date();
    dt.setDate(dt.getDate() + 1);
    const lh = Number(launchSlider?.value) || 11;
    dt.setHours(Math.floor(lh), Math.round((lh % 1) * 60), 0, 0);
    window.FieldStateKit.downloadIcs({
      title: `River Float Launch: ${lastData.name}`,
      description: `Recheck USGS ${lastData.usgsSite} flow & dam surges before putting in. https://chrisizworski.com/river-tubing-float-conditions/?spot=${lastData.riverId}`,
      location: `${lastData.name} — ${lastData.reachName}`,
      startDate: dt,
      durationMinutes: 180,
      filename: `${lastData.riverId}-float-launch.ics`,
    });
  });

  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && selSpot && [...selSpot.options].some((o) => o.value === urlSpot)) selSpot.value = urlSpot;
  renderSaved();
  load(true);
})();
