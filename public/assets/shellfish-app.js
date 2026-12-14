(() => {
  'use strict';

  const DOMAIN = 'shellfish';
  const selSpot = document.getElementById('sfSpot');
  const modeBtns = [...document.querySelectorAll('[data-sf-mode]')];
  const errEl = document.getElementById('sfErr');
  const ringSvg = document.getElementById('sfRingSvg');
  const ringLbl = document.getElementById('sfRingLbl');
  const verdictEl = document.getElementById('sfVerdict');
  const badgeEl = document.getElementById('sfBadge');
  const stampEl = document.getElementById('sfStamp');
  const headlineEl = document.getElementById('sfHeadline');
  const subEl = document.getElementById('sfSub');
  const deltaEl = document.getElementById('sfDelta');
  const tempLbl = document.getElementById('sfTempLbl');
  const tempVal = document.getElementById('sfTempVal');
  const tempPin = document.getElementById('sfTempPin');
  const tempZones = document.getElementById('sfTempZones');
  const stageTitle = document.getElementById('sfStageTitle');
  const stageMeta = document.getElementById('sfStageMeta');
  const velSvg = document.getElementById('sfVelSvg');
  const slackGrid = document.getElementById('sfSlackGrid');
  const bioLink = document.getElementById('sfBioLink');
  const saveBtn = document.getElementById('sfSave');
  const icsBtn = document.getElementById('sfIcs');
  const savedWrap = document.getElementById('sfSaved');

  let activeMode = 'crab';
  let lastData = null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mk = (tag, attrs = {}, text = null) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== null) el.textContent = String(text);
    return el;
  };
  const fmtHour = (h) => {
    const mins = Math.round(h * 60) % 1440;
    const hh = Math.floor(mins / 60);
    const mm = mins % 60;
    const ap = hh >= 12 ? 'PM' : 'AM';
    return `${hh % 12 === 0 ? 12 : hh % 12}:${String(mm).padStart(2, '0')} ${ap}`;
  };

  function drawDropRing(score) {
    if (!ringSvg) return;
    ringSvg.replaceChildren();
    const s = Math.max(0, Math.min(100, Number(score) || 0));
    const r = 48;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - s / 100);
    const strokeCol = s >= 75 ? '#14b8a6' : s >= 50 ? '#f59e0b' : '#ef4444';
    ringSvg.append(mk('circle', { cx: 63, cy: 63, r, fill: 'none', stroke: '#1e3a4c', 'stroke-width': 11 }));
    ringSvg.append(mk('circle', {
      cx: 63, cy: 63, r, fill: 'none', stroke: strokeCol, 'stroke-width': 11,
      'stroke-dasharray': circ.toFixed(1), 'stroke-dashoffset': offset.toFixed(1),
      'stroke-linecap': 'round', transform: 'rotate(-90 63 63)',
    }));
    ringSvg.append(mk('text', { x: 63, y: 61, fill: '#fff', 'font-size': 28, 'font-weight': 900, 'text-anchor': 'middle' }, `${s}`));
    ringSvg.append(mk('text', { x: 63, y: 78, fill: '#94a3b8', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle' }, 'OUT OF 100'));
    if (ringLbl) ringLbl.textContent = s >= 75 ? 'PRIME DROP WINDOW' : s >= 50 ? 'FAIR DROP SCORE' : 'SLOW / STRONG CURRENT';
  }

  function updateThermometer(data) {
    const t = data.waterTempF;
    const warm = Number(data.warmMinF) || 46;
    const prime = Number(data.primeMinF) || 54;
    if (tempLbl) tempLbl.textContent = data.tempTier || 'NOAA water temperature sensor';
    if (tempVal) tempVal.textContent = Number.isFinite(t) ? `${t.toFixed(1)}°F` : 'Sensor offline';
    if (tempZones) tempZones.textContent = `Dormant < ${warm}°F  |  Active ${warm}–${prime}°F  |  Prime >= ${prime}°F`;
    if (tempPin) {
      if (!Number.isFinite(t)) {
        tempPin.style.display = 'none';
      } else {
        const minScale = warm - 10;
        const maxScale = prime + 14;
        const pct = Math.max(4, Math.min(96, ((t - minScale) / Math.max(10, maxScale - minScale)) * 100));
        tempPin.style.display = 'block';
        tempPin.style.left = `${pct.toFixed(1)}%`;
      }
    }
  }

  function drawVelocityChart(data) {
    if (!velSvg || !data?.curve?.length) return;
    velSvg.replaceChildren();
    const pts = data.curve;
    const W = 720; const H = 225; const padL = 48; const padR = 46; const padT = 20; const padB = 28;
    const hs = pts.map((p) => p.adjFt).concat([data.clamFlatFt]);
    const minH = Math.min(...hs) - 0.6;
    const maxH = Math.max(...hs) + 0.6;
    const maxVel = Math.max(...pts.map((p) => p.absRate), data.slackThreshFtHr * 2, 0.8);
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - (v - minH) / Math.max(0.5, maxH - minH)) * (H - padT - padB);
    const mapV = (v) => padT + (1 - Math.min(maxVel, v) / maxVel) * (H - padT - padB);

    // Highlight slack-water bands (crab mode) OR daylight exposed clam flat bands (clam mode)
    pts.forEach((p, i) => {
      if (i === pts.length - 1) return;
      const x1 = mapX(i);
      const x2 = mapX(i + 1);
      if (activeMode === 'crab' && p.isSlack) {
        velSvg.append(mk('rect', { x: x1, y: padT, width: x2 - x1 + 0.8, height: H - padT - padB, fill: 'rgba(20, 184, 166, 0.25)' }));
      } else if (activeMode === 'clam' && p.clamExposed) {
        velSvg.append(mk('rect', { x: x1, y: padT, width: x2 - x1 + 0.8, height: H - padT - padB, fill: 'rgba(245, 158, 11, 0.28)' }));
      }
    });

    // Clam flat threshold line if clam mode
    if (activeMode === 'clam') {
      const yClam = mapY(data.clamFlatFt);
      velSvg.append(mk('line', { x1: padL, y1: yClam, x2: W - padR, y2: yClam, stroke: '#fbbf24', 'stroke-width': 1.6, 'stroke-dasharray': '5 4' }));
      velSvg.append(mk('text', { x: padL + 6, y: yClam - 5, fill: '#fde68a', 'font-size': 10, 'font-weight': 700 }, `Clam Flats Expose <= ${data.clamFlatFt} ft MLLW`));
    }

    // Tidal velocity bars |dh/dt| along bottom
    const barW = Math.max(4, (W - padL - padR) / pts.length - 2);
    pts.forEach((p, i) => {
      const yv = mapV(p.absRate);
      const bh = Math.max(2, H - padB - yv);
      velSvg.append(mk('rect', {
        x: mapX(i) - barW / 2, y: yv, width: barW, height: bh, rx: 1.5,
        fill: p.isSlack ? 'rgba(20, 184, 166, 0.55)' : 'rgba(148, 163, 184, 0.28)',
      }));
    });

    // Tide height line
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.adjFt).toFixed(1)}`).join(' ');
    velSvg.append(mk('path', { d, fill: 'none', stroke: '#38bdf8', 'stroke-width': 3 }));

    // Axis labels
    velSvg.append(mk('text', { x: padL - 5, y: padT + 10, fill: '#7dd3fc', 'font-size': 9.5, 'text-anchor': 'end' }, `${maxH.toFixed(1)} ft`));
    velSvg.append(mk('text', { x: padL - 5, y: H - padB, fill: '#7dd3fc', 'font-size': 9.5, 'text-anchor': 'end' }, `${minH.toFixed(1)} ft`));
    velSvg.append(mk('text', { x: W - padR + 5, y: padT + 10, fill: '#94a3b8', 'font-size': 9.5 }, `${maxVel.toFixed(1)}`));
    velSvg.append(mk('text', { x: W - padR + 5, y: padT + 22, fill: '#94a3b8', 'font-size': 8.5 }, 'ft/hr'));

    for (let i = 0; i < pts.length; i += 8) {
      velSvg.append(mk('text', { x: mapX(i), y: H - 8, fill: '#94a3b8', 'font-size': 10, 'text-anchor': 'middle' }, `${pts[i].date.slice(5)} ${fmtHour(pts[i].hour).replace(':00 ', '')}`));
    }

    if (stageTitle) {
      stageTitle.textContent = activeMode === 'crab'
        ? `48-Hour Tide Height & Slack-Water Velocity — ${data.name}`
        : `48-Hour Daylight Clam-Flat Exposure & Ebb Rate — ${data.name}`;
    }
    if (stageMeta) {
      stageMeta.textContent = activeMode === 'crab'
        ? `Green bands = Slack Water (|dh/dt| <= ${data.slackThreshFtHr} ft/hr) · Now: ${data.currentRateFtHr >= 0 ? '+' : ''}${data.currentRateFtHr} ft/hr`
        : `Gold bands = Daylight Clam Flats Exposed (<= ${data.clamFlatFt} ft MLLW)`;
    }
  }

  function renderSlackCards(data) {
    if (!slackGrid) return;
    slackGrid.replaceChildren();
    const list = data.slackWindows || [];
    list.forEach((w) => {
      const isHi = w.type === 'H';
      const match = (activeMode === 'crab' && isHi) || (activeMode === 'clam' && !isHi);
      const card = document.createElement('div');
      card.className = `sf-slack-card ${isHi ? 'hi' : 'lo'}${match ? ' match' : ''}`;
      card.innerHTML = `<div class="sf-sk-date">${esc(w.date)} · Peak ${esc(w.peakTime)} (${Number(w.adjFt).toFixed(1)} ft)</div><div class="sf-sk-win">${esc(w.window)}</div><div class="sf-sk-kind">${esc(w.kind)}</div>`;
      slackGrid.append(card);
    });
  }

  function renderModeView() {
    if (!lastData) return;
    const data = lastData;
    drawDropRing(data.dropScore);
    updateThermometer(data);
    drawVelocityChart(data);
    renderSlackCards(data);

    const clamCount = (data.curve || []).filter((p) => p.clamExposed).length;
    if (verdictEl) verdictEl.setAttribute('data-status', data.status || 'GO');
    if (badgeEl) badgeEl.textContent = activeMode === 'crab' ? `CRAB DROP: ${data.status}` : clamCount > 0 ? 'CLAM FLATS OPEN' : 'FLATS COVERED';
    if (headlineEl) {
      headlineEl.textContent = activeMode === 'crab'
        ? data.headline
        : clamCount > 0
          ? `${clamCount} daylight clam-dig hours in next 48h (flats expose <= ${data.clamFlatFt} ft MLLW)`
          : `Clam flats stay submerged above ${data.clamFlatFt} ft MLLW during daylight in next 48h — try crabbing high slack`;
    }
    if (subEl) subEl.textContent = `Target: ${data.target} · Live current: ${data.currentRateFtHr >= 0 ? '+' : ''}${data.currentRateFtHr} ft/hr · Surge: ${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt} ft · Sunrise ${data.sunrise} / Sunset ${data.sunset}`;
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const saved = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    saved.forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sf-chip';
      b.textContent = `★ ${item.label}`;
      b.addEventListener('click', () => {
        if (selSpot) selSpot.value = item.id;
        loadSpot();
      });
      savedWrap.append(b);
    });
  }

  async function loadSpot() {
    if (!selSpot) return;
    if (errEl) errEl.style.display = 'none';
    const spotId = selSpot.value;
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=${DOMAIN}&id=${encodeURIComponent(spotId)}`, { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;
      if (stampEl) stampEl.textContent = `NOAA #${data.station} · Obs ${data.observedAt || 'Live'}`;
      if (bioLink && data.biotoxinUrl) bioLink.href = data.biotoxinUrl;
      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, spotId, data.waterTempF ?? data.dropScore, data.waterTempF !== null ? '°F water' : 'pts');
        if (d) { deltaEl.textContent = d.text; deltaEl.style.display = 'inline-block'; }
        else deltaEl.style.display = 'none';
      }
      renderModeView();
    } catch (err) {
      if (errEl) {
        errEl.textContent = `Live NOAA estuary stream temporarily unreachable (${err.message}). Official biotoxin closure links and thresholds remain below.`;
        errEl.style.display = 'block';
      }
    }
  }

  selSpot?.addEventListener('change', loadSpot);
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.sfMode || 'crab';
      modeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      renderModeView();
    });
  });
  saveBtn?.addEventListener('click', () => {
    if (!selSpot || !window.FieldStateKit) return;
    const id = selSpot.value;
    const label = selSpot.options[selSpot.selectedIndex]?.textContent || id;
    const cur = window.FieldStateKit.readSaved(DOMAIN).filter((x) => x.id !== id);
    cur.unshift({ id, label });
    window.FieldStateKit.writeSaved(DOMAIN, cur.slice(0, 8));
    renderSaved();
  });
  icsBtn?.addEventListener('click', () => {
    if (!lastData || !window.FieldStateKit) return;
    const targetWin = (lastData.slackWindows || []).find((w) => (activeMode === 'crab' ? w.type === 'H' : w.type === 'L')) || lastData.slackWindows?.[0];
    const peakDate = targetWin?.peakT ? new Date(targetWin.peakT.replace(' ', 'T')) : new Date(Date.now() + 3600000);
    const startDate = new Date(peakDate.getTime() - 3600000);
    window.FieldStateKit.downloadIcs({
      title: `${activeMode === 'crab' ? 'Crabbing Slack Window' : 'Clamming Low-Slack'}: ${lastData.name}`,
      description: `${targetWin ? targetWin.kind + ' (' + targetWin.window + ')' : lastData.headline}. Always confirm state biotoxin harvest closures first.`,
      location: `${lastData.name} (${lastData.state})`,
      startDate,
      durationMinutes: 120,
      filename: `shellfish-${lastData.spotId}.ics`,
    });
  });

  renderSaved();
  loadSpot();
})();
