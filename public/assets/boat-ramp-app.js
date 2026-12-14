(() => {
  'use strict';

  const DOMAIN = 'reservoir';
  const selSpot = document.getElementById('brSpot');
  const draftBtns = [...document.querySelectorAll('[data-br-draft]')];
  const errEl = document.getElementById('brErr');
  const verdictEl = document.getElementById('brVerdict');
  const badgeEl = document.getElementById('brBadge');
  const updatedEl = document.getElementById('brUpdated');
  const headlineEl = document.getElementById('brHeadline');
  const subEl = document.getElementById('brSub');
  const deltaEl = document.getElementById('brDelta');
  const xsecTitle = document.getElementById('brXsecTitle');
  const xsecMeta = document.getElementById('brXsecMeta');
  const xsecSvg = document.getElementById('brXsecSvg');
  const sparkSvg = document.getElementById('brSparkSvg');
  const sparkMeta = document.getElementById('brSparkMeta');
  const statsEl = document.getElementById('brStats');
  const rampGrid = document.getElementById('brRampGrid');
  const authLink = document.getElementById('brAuthLink');
  const saveBtn = document.getElementById('brSave');
  const icsBtn = document.getElementById('brIcs');
  const savedWrap = document.getElementById('brSaved');

  let activeDraft = 'bass';
  let lastData = null;
  let activeRampIdx = 0;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mk = (tag, attrs = {}, text = null) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== null) el.textContent = String(text);
    return el;
  };

  function drawCrossSection(data, ramp) {
    if (!xsecSvg || !ramp) return;
    xsecSvg.replaceChildren();
    if (xsecTitle) xsecTitle.textContent = `${ramp.name} — Concrete Apron Cross-Section`;
    if (xsecMeta) xsecMeta.textContent = `Concrete end: ${ramp.concreteEndFt} ft · Water over end: ${ramp.waterOverEndFt >= 0 ? '+' : ''}${ramp.waterOverEndFt.toFixed(1)} ft`;

    const W = 540; const H = 220;
    // Ramp slab goes from (20, 44) down-right to concrete end (340, 152), then drops off to lakebed (356, 186 -> 530, 194)
    const endX = 340; const endY = 152;
    // Map waterOverEndFt (-6..+18 ft) to water surface Y (above endY if positive, below if high & dry)
    const clampedDepth = Math.max(-4, Math.min(18, ramp.waterOverEndFt));
    const pxPerFt = 6.2;
    const waterY = Math.max(36, Math.min(182, endY - clampedDepth * pxPerFt));

    // Sky / air
    xsecSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#071928' }));
    // Water fill
    const waterCol = ramp.verdict === 'OPEN' ? 'rgba(14,165,233,0.34)' : ramp.verdict === 'CAUTION' ? 'rgba(245,158,11,0.34)' : 'rgba(239,68,68,0.28)';
    const strokeCol = ramp.verdict === 'OPEN' ? '#38bdf8' : ramp.verdict === 'CAUTION' ? '#fbbf24' : '#f87171';
    xsecSvg.append(mk('rect', { x: 0, y: waterY, width: W, height: H - waterY, fill: waterCol }));
    xsecSvg.append(mk('line', { x1: 0, y1: waterY, x2: W, y2: waterY, stroke: strokeCol, 'stroke-width': 2.5 }));
    xsecSvg.append(mk('text', { x: W - 10, y: waterY - 7, fill: strokeCol, 'font-size': 11, 'font-weight': 700, 'text-anchor': 'end' }, `Live USGS: ${data.elevationFt.toFixed(2)} ft`));

    // Concrete ramp polygon + drop-off lakebed
    xsecSvg.append(mk('polygon', { points: `0,38 340,152 340,220 0,220`, fill: '#64748b' }));
    xsecSvg.append(mk('line', { x1: 0, y1: 38, x2: 340, y2: 152, stroke: '#e2e8f0', 'stroke-width': 5 }));
    xsecSvg.append(mk('polygon', { points: `340,152 356,184 540,192 540,220 340,220`, fill: '#334155' }));
    xsecSvg.append(mk('circle', { cx: endX, cy: endY, r: 5.5, fill: '#f97316', stroke: '#fff', 'stroke-width': 2 }));
    xsecSvg.append(mk('text', { x: endX + 10, y: endY + 14, fill: '#fed7aa', 'font-size': 10.5, 'font-weight': 700 }, `Concrete End (${ramp.concreteEndFt} ft)`));
    xsecSvg.append(mk('text', { x: endX + 10, y: endY + 28, fill: '#94a3b8', 'font-size': 9.5 }, 'Drop-off ledge (no concrete)'));

    // Required draft clearance dashed guide above concrete end
    const reqY = endY - data.requiredClearanceFt * pxPerFt;
    xsecSvg.append(mk('line', { x1: endX - 65, y1: reqY, x2: endX + 35, y2: reqY, stroke: '#10b981', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
    xsecSvg.append(mk('text', { x: endX - 70, y: reqY + 4, fill: '#6ee7b7', 'font-size': 10, 'text-anchor': 'end' }, `Min ${data.requiredClearanceFt} ft draft`));

    // Simple trailer/hull icon positioned where water meets ramp
    const hitX = Math.max(55, Math.min(305, ((waterY - 38) / (152 - 38)) * 340));
    const hitY = 38 + (hitX / 340) * (152 - 38);
    xsecSvg.append(mk('rect', { x: hitX - 34, y: hitY - 22, width: 52, height: 12, rx: 4, fill: '#f8fafc', transform: `rotate(18.5 ${hitX} ${hitY})` }));
    xsecSvg.append(mk('circle', { cx: hitX - 8, cy: hitY - 4, r: 5, fill: '#0f172a', stroke: '#38bdf8', 'stroke-width': 2 }));

    // Bottom readout pill inside diagram
    const summary = ramp.waterOverEndFt > 0
      ? `~${ramp.submergedConcreteFt} ft submerged concrete run · Trailer margin ${ramp.marginFt >= 0 ? '+' : ''}${ramp.marginFt.toFixed(1)} ft${ramp.daysToClosure ? ` · ~${ramp.daysToClosure}d to closure at current drawdown` : ''}`
      : `Ramp apron is ${Math.abs(ramp.waterOverEndFt).toFixed(1)} ft above water — HIGH & DRY`;
    xsecSvg.append(mk('text', { x: 12, y: H - 10, fill: '#f8fafc', 'font-size': 11, 'font-weight': 700 }, summary));
  }

  function drawSpark(data) {
    if (!sparkSvg || !data.history?.length) return;
    sparkSvg.replaceChildren();
    const pts = data.history;
    const vals = pts.map((p) => p.elevFt);
    const minV = Math.min(...vals); const maxV = Math.max(...vals);
    const pad = Math.max(0.15, (maxV - minV) * 0.25);
    const lo = minV - pad; const hi = maxV + pad;
    const W = 320; const H = 76;
    const mapX = (i) => 12 + (i / Math.max(1, pts.length - 1)) * (W - 24);
    const mapY = (v) => 12 + (1 - (v - lo) / Math.max(0.05, hi - lo)) * (H - 24);
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.elevFt).toFixed(1)}`).join(' ');
    sparkSvg.append(mk('path', { d, fill: 'none', stroke: '#38bdf8', 'stroke-width': 2.5 }));
    sparkSvg.append(mk('circle', { cx: mapX(pts.length - 1), cy: mapY(vals[vals.length - 1]), r: 3.5, fill: '#fff', stroke: '#38bdf8', 'stroke-width': 2 }));
    if (sparkMeta) {
      const rateTxt = data.trend30dFt !== null ? `30d: ${data.trend30dFt >= 0 ? '+' : ''}${data.trend30dFt.toFixed(2)} ft (${data.dailyRateFt >= 0 ? '+' : ''}${data.dailyRateFt.toFixed(2)} ft/day)` : `7d: ${data.trend7dFt >= 0 ? '+' : ''}${data.trend7dFt.toFixed(2)} ft`;
      sparkMeta.textContent = rateTxt;
    }
  }

  function renderRamps(data) {
    if (!rampGrid) return;
    rampGrid.replaceChildren();
    const ramps = data.ramps || [];
    activeRampIdx = Math.min(activeRampIdx, Math.max(0, ramps.length - 1));
    ramps.forEach((r, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'br-ramp-card';
      btn.setAttribute('aria-pressed', idx === activeRampIdx ? 'true' : 'false');
      const cls = r.verdict === 'OPEN' ? 'open' : r.verdict === 'CAUTION' ? 'caution' : 'closed';
      const fillCol = r.verdict === 'OPEN' ? '#10b981' : r.verdict === 'CAUTION' ? '#f59e0b' : '#ef4444';
      const pct = Math.max(4, Math.min(100, Math.round(((r.waterOverEndFt + 4) / 24) * 100)));
      btn.innerHTML = `<div class="br-ramp-top"><strong>${esc(r.name)}</strong><span class="br-tag ${cls}">${esc(r.badge)}</span></div>
        <div style="font-size:0.82rem;color:#334155;">${r.waterOverEndFt >= 0 ? '+' : ''}${r.waterOverEndFt.toFixed(1)} ft over concrete end (${r.lanes} lanes)${r.daysToClosure ? ` · ~${r.daysToClosure}d left` : ''}</div>
        <div class="br-bar-track"><div class="br-bar-fill" style="width:${pct}%;background:${fillCol}"></div></div>
        <div style="font-size:0.77rem;color:#64748b;">${esc(r.note)}</div>`;
      btn.addEventListener('click', () => {
        activeRampIdx = idx;
        renderRamps(data);
      });
      rampGrid.append(btn);
    });
    drawCrossSection(data, ramps[activeRampIdx]);
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const list = window.FieldStateKit.readSaved(DOMAIN);
    if (!list.length) {
      savedWrap.innerHTML = '<span style="font-size:0.82rem;color:#64748b;">Save your home lake to track elevation changes since your last check (device-only).</span>';
      return;
    }
    savedWrap.replaceChildren();
    for (const item of list) {
      const chip = document.createElement('span');
      chip.className = 'br-chip';
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = item.label;
      go.addEventListener('click', () => { if (selSpot) selSpot.value = item.id; load(); });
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

  async function load() {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    const id = selSpot?.value || 'lake-powell';
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=reservoir&id=${encodeURIComponent(id)}&draft=${encodeURIComponent(activeDraft)}`);
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;
      activeRampIdx = 0;

      if (verdictEl) verdictEl.setAttribute('data-status', data.status);
      if (badgeEl) badgeEl.textContent = data.isStale ? 'CAUTION · STALE GAUGE' : data.status === 'GO' ? 'GO · RAMPS LAUNCHABLE' : data.status === 'NO-GO' ? 'NO-GO · DRAWDOWN CLOSED' : 'CAUTION · CHECK CLEARANCE';
      if (headlineEl) headlineEl.textContent = data.headline;
      if (updatedEl) updatedEl.textContent = data.observedAt ? `USGS ${data.usgsSite} · ${String(data.observedAt).slice(0, 16).replace('T', ' ')}` : `USGS ${data.usgsSite}`;
      if (subEl) subEl.textContent = `${data.name} (${data.state}) · Tap any ramp card below to inspect its exact concrete-end cross-section.`;
      if (authLink && data.authorityUrl) authLink.href = data.authorityUrl;

      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, data.reservoirId, data.elevationFt, 'ft');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; } else deltaEl.hidden = true;
      }

      if (statsEl) {
        statsEl.innerHTML = [
          ['Live Elevation', `${data.elevationFt.toFixed(2)} ft`],
          ['Vs. Full Pool', `${data.diffFromFullFt >= 0 ? '+' : ''}${data.diffFromFullFt.toFixed(1)} ft`],
          ['7-Day Change', `${data.trend7dFt >= 0 ? '+' : ''}${data.trend7dFt.toFixed(2)} ft (${data.trendDir})`],
          ['Launchable', `${data.openCount} Open · ${data.closedCount} Closed`],
        ].map(([k, v]) => `<div class="br-stat"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('');
      }
      drawSpark(data);
      renderRamps(data);
    } catch (e) {
      if (errEl) { errEl.hidden = false; errEl.textContent = `Live USGS reservoir stream temporarily unavailable (${e.message}). Reference concrete-end elevations below remain active.`; }
    }
  }

  selSpot?.addEventListener('change', load);
  for (const b of draftBtns) {
    b.addEventListener('click', () => {
      activeDraft = b.dataset.brDraft;
      for (const x of draftBtns) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
      load();
    });
  }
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
    const nextSat = new Date(Date.now() + 86400000);
    nextSat.setHours(8, 0, 0, 0);
    window.FieldStateKit.downloadIcs({
      title: `Check ${lastData.name} Boat Ramp Water Level`,
      description: `Recheck USGS ${lastData.usgsSite} before trailering (${lastData.elevationFt} ft last check). https://chrisizworski.com/boat-ramp-water-level-usability/?spot=${lastData.reservoirId}`,
      location: `${lastData.name}, ${lastData.state}`,
      startDate: nextSat,
      durationMinutes: 30,
      filename: `${lastData.reservoirId}-ramp-check.ics`,
    });
  });

  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && selSpot && [...selSpot.options].some((o) => o.value === urlSpot)) selSpot.value = urlSpot;
  renderSaved();
  load();
})();
