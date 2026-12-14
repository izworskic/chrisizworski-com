(() => {
  'use strict';

  const DOMAIN = 'beach-driving';
  const selSpot = document.getElementById('bxSpot');
  const psiBadge = document.getElementById('bxPsiBadge');
  const alertEl = document.getElementById('bxAlert');
  const errEl = document.getElementById('bxErr');
  const verdictEl = document.getElementById('bxVerdict');
  const badgeEl = document.getElementById('bxBadge');
  const stampEl = document.getElementById('bxStamp');
  const headlineEl = document.getElementById('bxHeadline');
  const subEl = document.getElementById('bxSub');
  const deltaEl = document.getElementById('bxDelta');
  const exitVal = document.getElementById('bxExitVal');
  const exitSub = document.getElementById('bxExitSub');
  const benchMeter = document.getElementById('bxBenchMeter');
  const crossSvg = document.getElementById('bxCrossSvg');
  const crossMeta = document.getElementById('bxCrossMeta');
  const chartSvg = document.getElementById('bxChartSvg');
  const chartMeta = document.getElementById('bxChartMeta');
  const scrubEl = document.getElementById('bxScrub');
  const scrubOut = document.getElementById('bxScrubOut');
  const authLink = document.getElementById('bxAuthLink');
  const saveBtn = document.getElementById('bxSave');
  const icsBtn = document.getElementById('bxIcs');
  const savedWrap = document.getElementById('bxSaved');

  let lastData = null;
  let activeIdx = 0;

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

  function drawCrossSection(data, pt) {
    if (!crossSvg || !pt) return;
    crossSvg.replaceChildren();
    const W = 520; const H = 220;
    // Sky
    crossSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#171412' }));
    // Dune silhouette (left) sloping into dry soft sand (x: 0..165) then hard-pack bench (x: 165..430) then ocean trough
    crossSvg.append(mk('polygon', { points: `0,54 78,62 150,120 440,164 520,185 520,220 0,220`, fill: '#a18661' }));
    // Soft dry sand zone tint
    crossSvg.append(mk('polygon', { points: `78,62 150,120 205,129 205,220 78,220`, fill: '#c8ab7c' }));
    // Vegetated dune grass cap
    crossSvg.append(mk('path', { d: 'M0,54 Q40,42 78,62 L78,74 L0,74 Z', fill: '#3f6212' }));
    crossSvg.append(mk('text', { x: 14, y: 44, fill: '#bef264', 'font-size': 10, 'font-weight': 700 }, 'DUNE LINE (NO DRIVE)'));
    crossSvg.append(mk('text', { x: 118, y: 152, fill: '#fef3c7', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }, 'Soft Dry Sand'));

    // Map usableSandFt (0..95 ft) to surf swash X position: 0 ft -> swash reaches x=188 (dune toe pinch), 95 ft -> swash retreats to x=425
    const benchFt = Math.max(0, Math.min(95, Number(pt.usableSandFt) || 0));
    const swashX = Math.round(188 + (benchFt / 95) * 235);
    const swashY = Math.round(126 + ((swashX - 150) / 290) * 38);

    // Ocean water & surf swash polygon
    const waterCol = pt.state === 'OVERWASH' ? 'rgba(220, 38, 38, 0.50)' : pt.state === 'PINCH' ? 'rgba(245, 158, 11, 0.44)' : 'rgba(2, 132, 199, 0.50)';
    const surfStroke = pt.state === 'OVERWASH' ? '#f87171' : pt.state === 'PINCH' ? '#fbbf24' : '#38bdf8';
    crossSvg.append(mk('polygon', { points: `${swashX},${swashY} 520,${swashY - 4} 520,220 ${swashX},220`, fill: waterCol }));
    crossSvg.append(mk('line', { x1: swashX, y1: swashY, x2: 520, y2: swashY - 4, stroke: surfStroke, 'stroke-width': 3 }));
    crossSvg.append(mk('text', { x: Math.min(W - 10, swashX + 68), y: swashY - 12, fill: surfStroke, 'font-size': 10.5, 'font-weight': 800, 'text-anchor': 'middle' }, `Surf Edge (${pt.adjFt.toFixed(1)} ft)`));

    // Usable hard-pack driving bench double-arrow
    if (benchFt >= 10) {
      const yArr = 192;
      crossSvg.append(mk('line', { x1: 190, y1: yArr, x2: swashX - 4, y2: yArr, stroke: '#4ade80', 'stroke-width': 2.5 }));
      crossSvg.append(mk('text', { x: Math.round((190 + swashX) / 2), y: yArr - 6, fill: '#bbf7d0', 'font-size': 10.5, 'font-weight': 800, 'text-anchor': 'middle' }, `~${benchFt} ft usable bench`));
    }

    // 4x4 truck silhouette positioned on the bench (or warning icon if overwash)
    const truckX = Math.max(198, Math.min(swashX - 58, 255));
    const truckY = Math.round(126 + ((truckX - 150) / 290) * 38);
    if (pt.state !== 'OVERWASH') {
      crossSvg.append(mk('rect', { x: truckX, y: truckY - 19, width: 44, height: 13, rx: 3, fill: '#f59e0b' }));
      crossSvg.append(mk('rect', { x: truckX + 8, y: truckY - 28, width: 22, height: 10, rx: 2, fill: '#fde68a' }));
      crossSvg.append(mk('circle', { cx: truckX + 10, cy: truckY - 4, r: 5.5, fill: '#1c1917', stroke: '#fafaf9', 'stroke-width': 2 }));
      crossSvg.append(mk('circle', { cx: truckX + 34, cy: truckY - 4, r: 5.5, fill: '#1c1917', stroke: '#fafaf9', 'stroke-width': 2 }));
    } else {
      crossSvg.append(mk('text', { x: 345, y: 84, fill: '#fca5a5', 'font-size': 12.5, 'font-weight': 900, 'text-anchor': 'middle' }, 'OVERWASH — CORRIDOR FLOODED'));
    }

    if (crossMeta) {
      crossMeta.textContent = `${pt.date} ${fmtHour(pt.hour)} · ~${benchFt} ft hard-pack bench`;
    }
  }

  function drawChart(data, idx) {
    if (!chartSvg || !data?.curve?.length) return;
    chartSvg.replaceChildren();
    const pts = data.curve;
    const W = 520; const H = 220; const padL = 44; const padR = 14; const padT = 18; const padB = 28;
    const ys = pts.map((p) => p.adjFt).concat([data.safeMaxFt, data.pinchMaxFt]);
    const minY = Math.min(...ys) - 0.5;
    const maxY = Math.max(...ys) + 0.7;
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - (v - minY) / Math.max(0.5, maxY - minY)) * (H - padT - padB);

    const yPinch = mapY(data.pinchMaxFt);
    const ySafe = mapY(data.safeMaxFt);

    // 3 safety bands: Red Overwash (top), Amber Pinch (mid), Green Passable (bottom)
    chartSvg.append(mk('rect', { x: padL, y: padT, width: W - padL - padR, height: Math.max(2, yPinch - padT), fill: 'rgba(220, 38, 38, 0.25)' }));
    chartSvg.append(mk('rect', { x: padL, y: yPinch, width: W - padL - padR, height: Math.max(2, ySafe - yPinch), fill: 'rgba(245, 158, 11, 0.22)' }));
    chartSvg.append(mk('rect', { x: padL, y: ySafe, width: W - padL - padR, height: Math.max(2, H - padB - ySafe), fill: 'rgba(21, 128, 61, 0.20)' }));

    chartSvg.append(mk('line', { x1: padL, y1: yPinch, x2: W - padR, y2: yPinch, stroke: '#f87171', 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }));
    chartSvg.append(mk('line', { x1: padL, y1: ySafe, x2: W - padR, y2: ySafe, stroke: '#fbbf24', 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }));
    chartSvg.append(mk('text', { x: padL - 5, y: yPinch + 3, fill: '#fca5a5', 'font-size': 9.5, 'text-anchor': 'end' }, `${data.pinchMaxFt} ft`));
    chartSvg.append(mk('text', { x: padL - 5, y: ySafe + 3, fill: '#fde68a', 'font-size': 9.5, 'text-anchor': 'end' }, `${data.safeMaxFt} ft`));

    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.adjFt).toFixed(1)}`).join(' ');
    chartSvg.append(mk('path', { d, fill: 'none', stroke: '#38bdf8', 'stroke-width': 3 }));

    for (let i = 0; i < pts.length; i += 10) {
      chartSvg.append(mk('text', { x: mapX(i), y: H - 8, fill: '#a8a29e', 'font-size': 9.5, 'text-anchor': 'middle' }, `${pts[i].date.slice(5)} ${fmtHour(pts[i].hour).replace(':00 ', '')}`));
    }

    const curIdx = Math.max(0, Math.min(pts.length - 1, idx));
    const pt = pts[curIdx];
    const cx = mapX(curIdx);
    const cy = mapY(pt.adjFt);
    const col = pt.state === 'OVERWASH' ? '#ef4444' : pt.state === 'PINCH' ? '#f59e0b' : '#22c55e';
    chartSvg.append(mk('line', { x1: cx, y1: padT, x2: cx, y2: H - padB, stroke: '#fff', 'stroke-width': 1.5, 'stroke-dasharray': '2 2' }));
    chartSvg.append(mk('circle', { cx, cy, r: 6, fill: col, stroke: '#fff', 'stroke-width': 2.5 }));

    if (chartMeta) {
      chartMeta.textContent = `Live surge: ${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt.toFixed(2)} ft · Overwash >= ${data.pinchMaxFt} ft`;
    }
    if (scrubOut) {
      scrubOut.textContent = `${pt.state} · ${pt.adjFt.toFixed(1)} ft (~${pt.usableSandFt} ft sand)`;
      scrubOut.className = 'bx-scrub-out ' + (pt.state === 'OVERWASH' ? 'overwash' : pt.state === 'PINCH' ? 'pinch' : '');
    }
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const saved = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    saved.forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bx-chip';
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

      if (psiBadge) psiBadge.textContent = data.psiSpec || '4WD · Air down 15–18 PSI';
      if (alertEl) {
        if (data.alerts?.length) {
          alertEl.textContent = `LIVE NWS MARINE ALERT: ${data.alerts.map((a) => a.event).join(' · ')} — check official park/county beach gate status before driving.`;
          alertEl.style.display = 'block';
        } else {
          alertEl.style.display = 'none';
        }
      }

      if (verdictEl) verdictEl.setAttribute('data-status', data.status || 'GO');
      if (badgeEl) badgeEl.textContent = data.status === 'GO' ? 'PASSABLE NOW' : data.status === 'CAUTION' ? 'PINCH / CAUTION' : 'DO NOT DRIVE';
      if (stampEl) stampEl.textContent = `NOAA #${data.station} · Obs ${data.observedAt || 'Live'}`;
      if (headlineEl) headlineEl.textContent = data.headline || '';
      if (subEl) subEl.textContent = `${data.permitNote || ''} · Sunrise ${data.sunrise} / Sunset ${data.sunset}`;

      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, spotId, data.observedFt ?? data.curve?.[0]?.adjFt, 'ft MLLW');
        if (d) { deltaEl.textContent = d.text; deltaEl.style.display = 'inline-block'; }
        else deltaEl.style.display = 'none';
      }

      if (exitVal) exitVal.textContent = data.mustExitBy || 'Clear next 48h';
      if (exitSub) exitSub.textContent = `Pinch starts >= ${data.safeMaxFt} ft · Overwash >= ${data.pinchMaxFt} ft MLLW`;
      if (benchMeter) benchMeter.textContent = `Current usable hard-pack: ~${data.usableSandFt} ft · Surge: ${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt} ft`;

      const nowIdx = Math.max(0, (data.curve || []).findIndex((p) => data.observedAt && p.t.startsWith(data.observedAt.slice(0, 13))));
      activeIdx = nowIdx;
      if (scrubEl && data.curve?.length) {
        scrubEl.max = String(data.curve.length - 1);
        scrubEl.value = String(activeIdx);
      }
      if (data.curve?.[activeIdx]) {
        drawCrossSection(data, data.curve[activeIdx]);
        drawChart(data, activeIdx);
      }
      if (authLink && data.authorityUrl) authLink.href = data.authorityUrl;
    } catch (err) {
      if (errEl) {
        errEl.textContent = `Live NOAA coastal level temporarily unreachable (${err.message}). Corridor PSI & permit specifications remain below.`;
        errEl.style.display = 'block';
      }
    }
  }

  selSpot?.addEventListener('change', loadSpot);
  scrubEl?.addEventListener('input', () => {
    activeIdx = Number(scrubEl.value) || 0;
    if (lastData?.curve?.[activeIdx]) {
      drawCrossSection(lastData, lastData.curve[activeIdx]);
      drawChart(lastData, activeIdx);
    }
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
    const exitDate = lastData.mustExitT ? new Date(lastData.mustExitT.replace(' ', 'T')) : new Date(Date.now() + 7200000);
    // Schedule reminder 30 minutes BEFORE must-exit cutoff
    const startDate = new Date(exitDate.getTime() - 1800000);
    window.FieldStateKit.downloadIcs({
      title: `EXIT BEACH SAND: ${lastData.name}`,
      description: `High-tide pinch/overwash cutoff at ${lastData.mustExitBy}. ${lastData.psiSpec}.`,
      location: `${lastData.name} (${lastData.state})`,
      startDate,
      durationMinutes: 45,
      filename: `beach-exit-${lastData.spotId}.ics`,
    });
  });

  renderSaved();
  loadSpot();
})();
