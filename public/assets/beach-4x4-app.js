(() => {
  'use strict';

  const DOMAIN = 'beach-driving';
  const BEACHES = [
    { id: 'obx-corolla-4x4', name: 'Outer Banks — Corolla / Carova', meta: 'NC · 4WD Mandatory · 15–18 PSI', requires4wd: true },
    { id: 'daytona-new-smyrna', name: 'Daytona & New Smyrna Beach', meta: 'FL · Hard-pack 2WD/4WD', requires4wd: false },
    { id: 'obx-cape-hatteras', name: 'Cape Hatteras ORV Ramps', meta: 'NC · NPS Permit · 4WD 15–18 PSI', requires4wd: true },
    { id: 'assateague-osv', name: 'Assateague Island OSV', meta: 'MD / VA · 4WD + Recovery Kit', requires4wd: true },
    { id: 'padre-island-tx', name: 'Padre Island & Port Aransas', meta: 'TX · 4WD Past Mile 5', requires4wd: true },
    { id: 'oceano-pismo-ca', name: 'Oceano Dunes / Pismo Beach', meta: 'CA · 4WD Advised · Creek Cross', requires4wd: true },
    { id: 'cape-cod-race-point', name: 'Cape Cod — Race Point ORV', meta: 'MA · 4WD · 12–15 PSI Gravel', requires4wd: true },
    { id: 'fort-fisher-freeman-nc', name: 'Fort Fisher & Freeman Park', meta: 'NC · Deep Ramp Sand · 4WD', requires4wd: true },
    { id: 'island-beach-nj', name: 'Island Beach State Park', meta: 'NJ · 4WD + Fishing Gear', requires4wd: true },
    { id: 'amelia-huguenot-fl', name: 'Amelia Island & Huguenot', meta: 'FL · 4WD Advised · Flats', requires4wd: false },
    { id: 'crystal-beach-galveston-tx', name: 'Crystal Beach / Bolivar', meta: 'TX · 2WD/4WD · Drift Pockets', requires4wd: false },
    { id: 'long-beach-peninsula-wa', name: 'Long Beach Peninsula', meta: 'WA · State Highway · Hard Sand', requires4wd: false },
  ];

  const railList = document.getElementById('bxRailList');
  const railFilter = document.getElementById('bxFilter');
  const vehBtns = [...document.querySelectorAll('[data-bx-veh]')];
  const alertEl = document.getElementById('bxAlert');
  const vehWarnEl = document.getElementById('bxVehWarn');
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
  const kitPsi = document.getElementById('bxKitPsi');
  const kitPermit = document.getElementById('bxKitPermit');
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

  let activeSpot = 'obx-corolla-4x4';
  let activeVeh = '4wd';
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

  function renderRail() {
    if (!railList) return;
    const q = String(railFilter?.value || '').trim().toLowerCase();
    railList.replaceChildren();
    BEACHES.filter((b) => !q || `${b.name} ${b.meta}`.toLowerCase().includes(q)).forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-item';
      btn.setAttribute('aria-pressed', b.id === activeSpot ? 'true' : 'false');
      btn.innerHTML = `<span class="rail-name">${esc(b.name)}</span><span class="rail-meta">${esc(b.meta)}</span>`;
      btn.addEventListener('click', () => {
        activeSpot = b.id;
        renderRail();
        loadSpot();
      });
      railList.append(btn);
    });
  }

  function updateVehicleWarning() {
    if (!vehWarnEl) return;
    const meta = BEACHES.find((b) => b.id === activeSpot);
    if (!meta) return;
    if (meta.requires4wd && activeVeh !== '4wd') {
      vehWarnEl.hidden = false;
      vehWarnEl.textContent = activeVeh === '2wd'
        ? `Vehicle warning: ${meta.name} has deep loose ramp sand where 2WD vehicles routinely bury to the frame. Do not enter without true 4WD.`
        : `Vehicle caution: AWD crossovers without low-range transfer cases frequently high-center and overheat clutches in deep ramp ruts at ${meta.name}. Air down to 15–18 PSI only if permitted, or park at the paved lot.`;
    } else if (!meta.requires4wd && activeVeh === '2wd') {
      vehWarnEl.hidden = false;
      vehWarnEl.textContent = `2WD tip for ${meta.name}: stay strictly on the firm, wet lower hard-pack driving lanes and avoid turning into dry loose drift sand near the dunes.`;
    } else {
      vehWarnEl.hidden = true;
    }
  }

  function drawCrossSection(data, pt) {
    if (!crossSvg || !pt) return;
    crossSvg.replaceChildren();
    const W = 500; const H = 215;
    crossSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefa' }));
    // Subtle sky gradient band
    crossSvg.append(mk('rect', { x: 0, y: 0, width: W, height: 120, fill: '#f4f7f8' }));
    // Dune & beach sand cross-section
    crossSvg.append(mk('polygon', { points: `0,54 74,62 146,120 430,164 500,185 500,${H} 0,${H}`, fill: '#d8c5a3' }));
    crossSvg.append(mk('polygon', { points: `74,62 146,120 198,128 198,${H} 74,${H}`, fill: '#e6d7bb' }));
    crossSvg.append(mk('path', { d: 'M0,54 Q38,40 74,62 L74,74 L0,74 Z', fill: '#5b7548' }));
    crossSvg.append(mk('text', { x: 12, y: 42, fill: '#3d542e', 'font-size': 10, 'font-weight': 700 }, 'DUNE LINE (PROTECTED)'));
    crossSvg.append(mk('text', { x: 118, y: 156, fill: '#6c583c', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }, 'Soft Dry Sand'));

    const benchFt = Math.max(0, Math.min(95, Number(pt.usableSandFt) || 0));
    const swashX = Math.round(182 + (benchFt / 95) * 230);
    const swashY = Math.round(126 + ((swashX - 146) / 284) * 38);

    const waterCol = pt.state === 'OVERWASH' ? 'rgba(150, 46, 36, 0.30)' : pt.state === 'PINCH' ? 'rgba(155, 88, 27, 0.28)' : 'rgba(28, 95, 123, 0.30)';
    const surfStroke = pt.state === 'OVERWASH' ? '#962e24' : pt.state === 'PINCH' ? '#9b581b' : '#1c5f7b';
    crossSvg.append(mk('polygon', { points: `${swashX},${swashY} 500,${swashY - 4} 500,${H} ${swashX},${H}`, fill: waterCol }));
    crossSvg.append(mk('line', { x1: swashX, y1: swashY, x2: 500, y2: swashY - 4, stroke: surfStroke, 'stroke-width': 2.6 }));
    crossSvg.append(mk('text', { x: Math.min(W - 10, swashX + 66), y: swashY - 12, fill: surfStroke, 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, `Surf edge (${pt.adjFt.toFixed(1)} ft)`));

    if (benchFt >= 10) {
      const yArr = 192;
      crossSvg.append(mk('line', { x1: 184, y1: yArr, x2: swashX - 4, y2: yArr, stroke: '#236342', 'stroke-width': 2.2 }));
      crossSvg.append(mk('text', { x: Math.round((184 + swashX) / 2), y: yArr - 6, fill: '#236342', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, `~${benchFt} ft usable hard-pack`));
    }

    const truckX = Math.max(192, Math.min(swashX - 54, 248));
    const truckY = Math.round(126 + ((truckX - 146) / 284) * 38);
    if (pt.state !== 'OVERWASH') {
      crossSvg.append(mk('rect', { x: truckX, y: truckY - 19, width: 44, height: 13, rx: 3, fill: '#2b231d' }));
      crossSvg.append(mk('rect', { x: truckX + 8, y: truckY - 28, width: 22, height: 10, rx: 2, fill: '#7c6b5a' }));
      crossSvg.append(mk('circle', { cx: truckX + 10, cy: truckY - 4, r: 5.5, fill: '#fffefa', stroke: '#2b231d', 'stroke-width': 2.2 }));
      crossSvg.append(mk('circle', { cx: truckX + 34, cy: truckY - 4, r: 5.5, fill: '#fffefa', stroke: '#2b231d', 'stroke-width': 2.2 }));
    } else {
      crossSvg.append(mk('text', { x: 335, y: 78, fill: '#962e24', 'font-family': 'Georgia, serif', 'font-size': 13, 'font-weight': 700, 'text-anchor': 'middle' }, 'Overwash — corridor flooded'));
    }

    if (crossMeta) crossMeta.textContent = `${pt.date} ${fmtHour(pt.hour)} · ~${benchFt} ft usable bench`;
  }

  function drawChart(data, idx) {
    if (!chartSvg || !data?.curve?.length) return;
    chartSvg.replaceChildren();
    const pts = data.curve;
    const W = 500; const H = 215; const padL = 44; const padR = 14; const padT = 18; const padB = 28;
    const ys = pts.map((p) => p.adjFt).concat([data.safeMaxFt, data.pinchMaxFt]);
    const minY = Math.min(...ys) - 0.5;
    const maxY = Math.max(...ys) + 0.7;
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - (v - minY) / Math.max(0.5, maxY - minY)) * (H - padT - padB);

    const yPinch = mapY(data.pinchMaxFt);
    const ySafe = mapY(data.safeMaxFt);

    chartSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefa' }));
    chartSvg.append(mk('rect', { x: padL, y: padT, width: W - padL - padR, height: Math.max(2, yPinch - padT), fill: 'rgba(150, 46, 36, 0.13)' }));
    chartSvg.append(mk('rect', { x: padL, y: yPinch, width: W - padL - padR, height: Math.max(2, ySafe - yPinch), fill: 'rgba(155, 88, 27, 0.12)' }));
    chartSvg.append(mk('rect', { x: padL, y: ySafe, width: W - padL - padR, height: Math.max(2, H - padB - ySafe), fill: 'rgba(35, 99, 66, 0.10)' }));

    chartSvg.append(mk('line', { x1: padL, y1: yPinch, x2: W - padR, y2: yPinch, stroke: '#962e24', 'stroke-width': 1.3, 'stroke-dasharray': '4 3' }));
    chartSvg.append(mk('line', { x1: padL, y1: ySafe, x2: W - padR, y2: ySafe, stroke: '#9b581b', 'stroke-width': 1.3, 'stroke-dasharray': '4 3' }));
    chartSvg.append(mk('text', { x: padL - 5, y: yPinch + 3, fill: '#962e24', 'font-size': 9.5, 'text-anchor': 'end' }, `${data.pinchMaxFt} ft`));
    chartSvg.append(mk('text', { x: padL - 5, y: ySafe + 3, fill: '#9b581b', 'font-size': 9.5, 'text-anchor': 'end' }, `${data.safeMaxFt} ft`));

    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.adjFt).toFixed(1)}`).join(' ');
    chartSvg.append(mk('path', { d, fill: 'none', stroke: '#1c5f7b', 'stroke-width': 2.6 }));

    for (let i = 0; i < pts.length; i += 10) {
      chartSvg.append(mk('text', { x: mapX(i), y: H - 8, fill: '#5a5147', 'font-size': 9.5, 'text-anchor': 'middle' }, `${pts[i].date.slice(5)} ${fmtHour(pts[i].hour).replace(':00 ', '')}`));
    }

    const curIdx = Math.max(0, Math.min(pts.length - 1, idx));
    const pt = pts[curIdx];
    const cx = mapX(curIdx);
    const cy = mapY(pt.adjFt);
    const col = pt.state === 'OVERWASH' ? '#962e24' : pt.state === 'PINCH' ? '#9b581b' : '#236342';
    chartSvg.append(mk('line', { x1: cx, y1: padT, x2: cx, y2: H - padB, stroke: '#241e19', 'stroke-width': 1.2, 'stroke-dasharray': '2 2' }));
    chartSvg.append(mk('circle', { cx, cy, r: 5.8, fill: col, stroke: '#fffefa', 'stroke-width': 2.2 }));

    if (chartMeta) chartMeta.textContent = `Live surge ${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt.toFixed(2)} ft · Overwash above ${data.pinchMaxFt} ft`;
    if (scrubOut) {
      scrubOut.textContent = `${pt.state === 'OVERWASH' ? 'Overwash' : pt.state === 'PINCH' ? 'Pinch zone' : 'Passable'} · ~${pt.usableSandFt} ft bench`;
      scrubOut.className = 'scrub-tag ' + (pt.state === 'OVERWASH' ? 'overwash' : pt.state === 'PINCH' ? 'pinch' : '');
    }
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const saved = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    if (!saved.length) {
      const s = document.createElement('span');
      s.style.cssText = 'font-size:0.83rem;color:#5a5147;';
      s.textContent = 'Save your favorite beach corridor to compare surge changes next time (stored on this device only).';
      savedWrap.append(s);
      return;
    }
    saved.forEach((item) => {
      const chip = document.createElement('span');
      chip.className = 'saved-chip';
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = item.label;
      go.addEventListener('click', () => { activeSpot = item.id; renderRail(); loadSpot(); });
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.setAttribute('aria-label', `Forget ${item.label}`);
      rm.textContent = '×';
      rm.addEventListener('click', () => {
        window.FieldStateKit.writeSaved(DOMAIN, saved.filter((x) => x.id !== item.id));
        renderSaved();
      });
      chip.append(go, rm);
      savedWrap.append(chip);
    });
  }

  async function loadSpot() {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    updateVehicleWarning();
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=${DOMAIN}&id=${encodeURIComponent(activeSpot)}`, { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;

      if (alertEl) {
        if (data.alerts?.length) {
          alertEl.hidden = false;
          alertEl.textContent = `Active National Weather Service marine alert: ${data.alerts.map((a) => a.event).join(' · ')} — confirm county or NPS beach ramp gates before driving onto the sand.`;
        } else alertEl.hidden = true;
      }

      if (verdictEl) verdictEl.setAttribute('data-status', data.status || 'GO');
      if (badgeEl) badgeEl.textContent = data.status === 'GO' ? 'Hard-pack sand passable' : data.status === 'CAUTION' ? 'Pinch / surf caution' : 'Overwash risk — stay off sand';
      if (stampEl) stampEl.textContent = `NOAA #${data.station} · ${data.observedAt || 'Live'}`;
      if (headlineEl) headlineEl.textContent = data.headline || '';
      if (subEl) subEl.textContent = `${data.permitNote || ''} Daylight ${data.sunrise} to ${data.sunset}.`;

      if (kitPsi) kitPsi.textContent = data.psiSpec || '4WD · 15–18 PSI';
      if (kitPermit) kitPermit.textContent = data.permitNote || 'Verify local park/county permit before entry';

      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, activeSpot, data.observedFt ?? data.curve?.[0]?.adjFt, 'ft');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; }
        else deltaEl.hidden = true;
      }

      if (exitVal) exitVal.textContent = data.mustExitBy || 'Clear next 48h';
      if (exitSub) exitSub.textContent = `Soft-sand pinch starts at ${data.safeMaxFt} ft · Overwash at ${data.pinchMaxFt} ft.`;
      if (benchMeter) benchMeter.textContent = `Current hard-pack width: ~${data.usableSandFt} ft · Live ocean surge: ${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt} ft`;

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
        errEl.hidden = false;
        errEl.textContent = `The live NOAA water-level gauge did not respond (${err.message}). Beach PSI and cutoff specs remain in the table below.`;
      }
    }
  }

  railFilter?.addEventListener('input', renderRail);
  vehBtns.forEach((b) => {
    b.addEventListener('click', () => {
      activeVeh = b.dataset.bxVeh || '4wd';
      vehBtns.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      updateVehicleWarning();
    });
  });
  scrubEl?.addEventListener('input', () => {
    activeIdx = Number(scrubEl.value) || 0;
    if (lastData?.curve?.[activeIdx]) {
      drawCrossSection(lastData, lastData.curve[activeIdx]);
      drawChart(lastData, activeIdx);
    }
  });
  saveBtn?.addEventListener('click', () => {
    if (!lastData || !window.FieldStateKit) return;
    const cur = window.FieldStateKit.readSaved(DOMAIN).filter((x) => x.id !== lastData.spotId);
    cur.unshift({ id: lastData.spotId, label: lastData.name });
    window.FieldStateKit.writeSaved(DOMAIN, cur.slice(0, 6));
    renderSaved();
  });
  icsBtn?.addEventListener('click', () => {
    if (!lastData || !window.FieldStateKit) return;
    const exitDate = lastData.mustExitT ? new Date(lastData.mustExitT.replace(' ', 'T')) : new Date(Date.now() + 7200000);
    const startDate = new Date(exitDate.getTime() - 1800000);
    window.FieldStateKit.downloadIcs({
      title: `Exit Beach Sand: ${lastData.name}`,
      description: `High-tide pinch/overwash cutoff near ${lastData.mustExitBy}. ${lastData.psiSpec}.`,
      location: `${lastData.name} (${lastData.state})`,
      startDate,
      durationMinutes: 45,
      filename: `beach-exit-${lastData.spotId}.ics`,
    });
  });

  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && BEACHES.some((b) => b.id === urlSpot)) activeSpot = urlSpot;
  renderRail();
  renderSaved();
  loadSpot();
})();
