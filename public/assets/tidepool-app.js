(() => {
  'use strict';

  const DOMAIN = 'tidepool';
  const selSpot = document.getElementById('tpSpot');
  const classPill = document.getElementById('tpClassPill');
  const errEl = document.getElementById('tpErr');
  const verdictEl = document.getElementById('tpVerdict');
  const badgeEl = document.getElementById('tpBadge');
  const stampEl = document.getElementById('tpStamp');
  const headlineEl = document.getElementById('tpHeadline');
  const subEl = document.getElementById('tpSub');
  const deltaEl = document.getElementById('tpDelta');
  const safetyBox = document.getElementById('tpSafety');
  const safetyK = document.getElementById('tpSafetyK');
  const safetyVal = document.getElementById('tpSafetyVal');
  const safetyNote = document.getElementById('tpSafetyNote');
  const surgeRow = document.getElementById('tpSurgeRow');
  const stageTitle = document.getElementById('tpStageTitle');
  const stageReadout = document.getElementById('tpStageReadout');
  const waveSvg = document.getElementById('tpWaveSvg');
  const scrubEl = document.getElementById('tpScrub');
  const scrubPill = document.getElementById('tpScrubPill');
  const calGrid = document.getElementById('tpCalGrid');
  const authLink = document.getElementById('tpAuthLink');
  const saveBtn = document.getElementById('tpSave');
  const icsBtn = document.getElementById('tpIcs');
  const savedWrap = document.getElementById('tpSaved');

  let lastData = null;
  let activeIdx = 0;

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

  function drawWave(data, idx) {
    if (!waveSvg || !data?.curve?.length) return;
    waveSvg.replaceChildren();
    const pts = data.curve;
    const curIdx = Math.max(0, Math.min(pts.length - 1, idx));
    const curPt = pts[curIdx];
    const W = 720; const H = 225; const padL = 48; const padR = 16; const padT = 20; const padB = 30;
    const ys = pts.map((p) => p.adjFt).concat([data.exposeFt, data.primeFt]);
    const minY = Math.min(...ys) - 0.7;
    const maxY = Math.max(...ys) + 0.7;
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - (v - minY) / Math.max(0.5, maxY - minY)) * (H - padT - padB);

    // Daylight vs night bands
    pts.forEach((p, i) => {
      if (i === pts.length - 1) return;
      const x1 = mapX(i);
      const x2 = mapX(i + 1);
      if (p.isDaylight) {
        waveSvg.append(mk('rect', { x: x1, y: padT, width: x2 - x1 + 0.6, height: H - padT - padB, fill: 'rgba(254, 243, 199, 0.11)' }));
      }
      if (p.isDaylight && p.exposed) {
        const yExp = mapY(data.exposeFt);
        waveSvg.append(mk('rect', { x: x1, y: yExp, width: x2 - x1 + 0.6, height: Math.max(2, H - padB - yExp), fill: p.prime ? 'rgba(16, 185, 129, 0.30)' : 'rgba(56, 189, 248, 0.22)' }));
      }
    });

    // Expose threshold & prime threshold guides
    const yExp = mapY(data.exposeFt);
    const yPrime = mapY(data.primeFt);
    waveSvg.append(mk('line', { x1: padL, y1: yExp, x2: W - padR, y2: yExp, stroke: '#10b981', 'stroke-width': 1.6, 'stroke-dasharray': '5 4' }));
    waveSvg.append(mk('text', { x: padL - 5, y: yExp + 3, fill: '#6ee7b7', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'end' }, `${data.exposeFt} ft`));
    waveSvg.append(mk('line', { x1: padL, y1: yPrime, x2: W - padR, y2: yPrime, stroke: '#f59e0b', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }));
    waveSvg.append(mk('text', { x: W - padR - 4, y: yPrime - 5, fill: '#fde68a', 'font-size': 9.5, 'text-anchor': 'end' }, `Prime minus <= ${data.primeFt} ft`));

    // Predicted astronomical line (dashed faint) + Surge-adjusted tide wave (bright cyan)
    const dPred = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.predFt).toFixed(1)}`).join(' ');
    const dAdj = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.adjFt).toFixed(1)}`).join(' ');
    waveSvg.append(mk('path', { d: dPred, fill: 'none', stroke: 'rgba(148,163,184,0.45)', 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }));
    waveSvg.append(mk('path', { d: dAdj, fill: 'none', stroke: '#38bdf8', 'stroke-width': 3 }));

    // X-axis time ticks every 8h
    for (let i = 0; i < pts.length; i += 8) {
      waveSvg.append(mk('text', { x: mapX(i), y: H - 8, fill: '#94a3b8', 'font-size': 10, 'text-anchor': 'middle' }, `${pts[i].date.slice(5)} ${fmtHour(pts[i].hour).replace(':00 ', '')}`));
    }

    // Active scrubber vertical crosshair + glowing point
    const cx = mapX(curIdx);
    const cy = mapY(curPt.adjFt);
    const ptCol = curPt.isDaylight && curPt.prime ? '#10b981' : curPt.isDaylight && curPt.exposed ? '#38bdf8' : '#f59e0b';
    waveSvg.append(mk('line', { x1: cx, y1: padT, x2: cx, y2: H - padB, stroke: '#fff', 'stroke-width': 1.5, 'stroke-dasharray': '2 2' }));
    waveSvg.append(mk('circle', { cx, cy, r: 6.5, fill: ptCol, stroke: '#fff', 'stroke-width': 2.5 }));

    // Update scrubber readout & pill
    const stateLabel = curPt.prime && curPt.isDaylight
      ? 'PRIME MINUS EXPOSED'
      : curPt.exposed && curPt.isDaylight
        ? 'REEF EXPOSED (DAYLIGHT)'
        : curPt.exposed
          ? 'LOW TIDE (DARK — HEADLAMP)'
          : 'REEF SUBMERGED';
    if (stageReadout) {
      stageReadout.textContent = `${curPt.date} ${fmtHour(curPt.hour)} · Adj ${curPt.adjFt.toFixed(2)} ft MLLW (Astron ${curPt.predFt.toFixed(2)} ft) · ${curPt.isDaylight ? 'Daylight' : 'Night'}`;
    }
    if (scrubPill) {
      scrubPill.textContent = stateLabel;
      scrubPill.className = 'tp-scrub-pill ' + (curPt.prime && curPt.isDaylight ? 'prime' : curPt.exposed && curPt.isDaylight ? '' : 'sub');
    }
  }

  function renderCalendar(data) {
    if (!calGrid) return;
    calGrid.replaceChildren();
    const rows = data.calendar || [];
    if (!rows.length) {
      const p = document.createElement('p');
      p.style.margin = '0';
      p.style.color = '#475569';
      p.textContent = 'No daylight reef-exposing lows in the next 14-day NOAA harmonic window (neap cycle).';
      calGrid.append(p);
      return;
    }
    rows.forEach((r) => {
      const card = document.createElement('div');
      card.className = 'tp-cal-card' + (r.tier === 'PRIME MINUS' ? ' prime' : '');
      card.innerHTML = `<div class="tp-cal-date">${esc(r.date)}</div><div class="tp-cal-time">${esc(r.time)}</div><div class="tp-cal-ft">${Number(r.predictedFt).toFixed(2)} ft MLLW</div><span class="tp-cal-tag">${esc(r.tier)}</span>`;
      calGrid.append(card);
    });
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const saved = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    saved.forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tp-chip';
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

      if (classPill) {
        classPill.textContent = `${data.tideClass || 'TIDAL CYCLE'} · ${Number(data.maxRangeFt || 0).toFixed(1)} ft range`;
        classPill.className = 'tp-class-pill' + (/KING|SPRING/i.test(data.tideClass || '') ? '' : ' calm');
      }
      if (verdictEl) verdictEl.setAttribute('data-status', data.status || 'GO');
      if (badgeEl) badgeEl.textContent = data.status === 'GO' ? 'EXPOSED / PRIME' : data.status === 'CAUTION' ? 'CHECK WINDOW' : 'SUBMERGED';
      if (stampEl) stampEl.textContent = `NOAA #${data.station} · Obs ${data.observedAt || 'Live'}`;
      if (headlineEl) headlineEl.textContent = data.headline || '';
      if (subEl) subEl.textContent = `${data.name} (${data.state}) · Sunrise ${data.sunrise} · Sunset ${data.sunset} · Reef exposes <= ${data.exposeFt} ft MLLW`;

      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, spotId, data.observedFt ?? data.curve?.[0]?.adjFt, 'ft MLLW');
        if (d) { deltaEl.textContent = d.text; deltaEl.style.display = 'inline-block'; }
        else deltaEl.style.display = 'none';
      }

      if (safetyBox) safetyBox.className = 'tp-safety' + (data.trapRisk ? ' trap' : '');
      if (safetyK) safetyK.textContent = data.trapRisk ? 'HIGH CUTOFF / TRAP RISK — TURN BACK BY' : 'NEXT DAYLIGHT TURN-BACK CUTOFF';
      if (safetyVal) safetyVal.textContent = data.nextWindow ? `${data.nextWindow.turnBackBy} (${data.nextWindow.date})` : 'No 48h daylight exposure';
      if (safetyNote) safetyNote.textContent = data.note || '';
      if (surgeRow) {
        const anom = Number(data.anomalyFt || 0);
        surgeRow.textContent = `Live surge: ${anom >= 0 ? '+' : ''}${anom.toFixed(2)} ft vs. chart · Water: ${data.waterTempF !== null ? `${data.waterTempF}°F` : 'N/A'}`;
      }

      if (stageTitle) stageTitle.textContent = `48-Hour Daylight & Surge-Adjusted Reef Exposure — ${data.name}`;

      // Snap scrubber to the start of the next daylight exposure window if available, else index 0
      const bestIdx = data.curve?.findIndex((p) => p.isDaylight && p.exposed);
      activeIdx = bestIdx >= 0 ? bestIdx : 0;
      if (scrubEl && data.curve?.length) {
        scrubEl.max = String(data.curve.length - 1);
        scrubEl.value = String(activeIdx);
      }
      drawWave(data, activeIdx);
      renderCalendar(data);
      if (authLink && data.authorityUrl) authLink.href = data.authorityUrl;
    } catch (err) {
      if (errEl) {
        errEl.textContent = `Live NOAA tide feed temporarily unreachable (${err.message}). Official reef exposure thresholds remain in the reference table below.`;
        errEl.style.display = 'block';
      }
    }
  }

  selSpot?.addEventListener('change', loadSpot);
  scrubEl?.addEventListener('input', () => {
    activeIdx = Number(scrubEl.value) || 0;
    if (lastData) drawWave(lastData, activeIdx);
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
    const startDate = lastData.nextWindow?.startT ? new Date(lastData.nextWindow.startT.replace(' ', 'T')) : new Date(Date.now() + 3600000);
    window.FieldStateKit.downloadIcs({
      title: `Tidepool Window: ${lastData.name}`,
      description: `${lastData.headline}. Turn back before ${lastData.nextWindow?.turnBackBy || 'rising tide'}. Live surge: ${lastData.anomalyFt} ft.`,
      location: `${lastData.name} (${lastData.state})`,
      startDate,
      durationMinutes: 120,
      filename: `tidepool-${lastData.spotId}.ics`,
    });
  });

  renderSaved();
  loadSpot();
})();
