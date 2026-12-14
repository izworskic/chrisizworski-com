(() => {
  'use strict';

  const DOMAIN = 'reservoir';
  const LAKES = [
    { id: 'lake-powell', name: 'Lake Powell', state: 'UT / AZ', ramps: '5 public ramps' },
    { id: 'lake-travis', name: 'Lake Travis', state: 'Austin, TX', ramps: '5 public ramps' },
    { id: 'lake-lanier', name: 'Lake Lanier', state: 'Atlanta, GA', ramps: '4 public ramps' },
    { id: 'lake-tahoe', name: 'Lake Tahoe', state: 'CA / NV', ramps: '3 public ramps' },
    { id: 'lake-murray', name: 'Lake Murray', state: 'Columbia, SC', ramps: '3 public ramps' },
    { id: 'lake-allatoona', name: 'Lake Allatoona', state: 'North GA', ramps: '3 public ramps' },
    { id: 'lake-fork', name: 'Lake Fork', state: 'East TX', ramps: '3 public ramps' },
    { id: 'lake-conroe', name: 'Lake Conroe', state: 'Houston, TX', ramps: '3 public ramps' },
    { id: 'lake-ray-hubbard', name: 'Lake Ray Hubbard', state: 'Dallas, TX', ramps: '3 public ramps' },
    { id: 'lake-buchanan', name: 'Lake Buchanan', state: 'Hill Country, TX', ramps: '3 public ramps' },
    { id: 'canyon-lake-tx', name: 'Canyon Lake', state: 'New Braunfels, TX', ramps: '3 public ramps' },
    { id: 'lewisville-lake', name: 'Lewisville Lake', state: 'DFW, TX', ramps: '3 public ramps' },
    { id: 'sam-rayburn', name: 'Sam Rayburn', state: 'East TX', ramps: '3 public ramps' },
    { id: 'possum-kingdom', name: 'Possum Kingdom', state: 'Brazos, TX', ramps: '3 public ramps' },
    { id: 'lake-whitney', name: 'Lake Whitney', state: 'Central TX', ramps: '3 public ramps' },
    { id: 'lake-champlain', name: 'Lake Champlain', state: 'VT / NY', ramps: '3 public ramps' },
  ];

  const railList = document.getElementById('brRailList');
  const railFilter = document.getElementById('brFilter');
  const draftBtns = [...document.querySelectorAll('[data-br-draft]')];
  const errEl = document.getElementById('brErr');
  const verdictEl = document.getElementById('brVerdict');
  const badgeEl = document.getElementById('brBadge');
  const updatedEl = document.getElementById('brUpdated');
  const headlineEl = document.getElementById('brHeadline');
  const proseEl = document.getElementById('brProse');
  const deltaEl = document.getElementById('brDelta');
  const readingsEl = document.getElementById('brReadings');
  const xsecTitle = document.getElementById('brXsecTitle');
  const xsecSub = document.getElementById('brXsecSub');
  const xsecSvg = document.getElementById('brXsecSvg');
  const whatIfSlider = document.getElementById('brWhatIf');
  const whatIfOut = document.getElementById('brWhatIfOut');
  const sparkSvg = document.getElementById('brSparkSvg');
  const trendTitle = document.getElementById('brTrendTitle');
  const trendCopy = document.getElementById('brTrendCopy');
  const rampGrid = document.getElementById('brRampGrid');
  const authLink = document.getElementById('brAuthLink');
  const saveBtn = document.getElementById('brSave');
  const icsBtn = document.getElementById('brIcs');
  const savedWrap = document.getElementById('brSaved');

  let activeSpot = 'lake-powell';
  let activeDraft = 'bass';
  let activeRampIdx = 0;
  let whatIfOffsetFt = 0;
  let lastData = null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mk = (tag, attrs = {}, text = null) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== null) el.textContent = String(text);
    return el;
  };

  function renderRail() {
    if (!railList) return;
    const q = String(railFilter?.value || '').trim().toLowerCase();
    railList.replaceChildren();
    LAKES.filter((l) => !q || `${l.name} ${l.state}`.toLowerCase().includes(q)).forEach((lake) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-item';
      btn.setAttribute('aria-pressed', lake.id === activeSpot ? 'true' : 'false');
      btn.innerHTML = `<span class="rail-name">${esc(lake.name)}</span><span class="rail-meta">${esc(lake.state)} · ${esc(lake.ramps)}</span>`;
      btn.addEventListener('click', () => {
        activeSpot = lake.id;
        whatIfOffsetFt = 0;
        if (whatIfSlider) whatIfSlider.value = '0';
        renderRail();
        load();
      });
      railList.append(btn);
    });
  }

  function evalRampWithOffset(data, ramp) {
    const simElev = data.elevationFt + whatIfOffsetFt;
    const waterOverEndFt = Math.round((simElev - ramp.concreteEndFt) * 100) / 100;
    const marginFt = Math.round((waterOverEndFt - data.requiredClearanceFt) * 100) / 100;
    let verdict = 'OPEN';
    let label = 'Launchable';
    if (waterOverEndFt < data.requiredClearanceFt) {
      verdict = 'CLOSED';
      label = waterOverEndFt <= 0 ? 'High & Dry' : 'Too Shallow';
    } else if (marginFt < 2.0) {
      verdict = 'CAUTION';
      label = 'Tight Margin';
    }
    const submergedConcreteFt = waterOverEndFt > 0 ? Math.round(waterOverEndFt / 0.12) : 0;
    return { ...ramp, simElev, waterOverEndFt, marginFt, verdict, label, submergedConcreteFt };
  }

  function drawCrossSection(data, simRamp) {
    if (!xsecSvg || !simRamp) return;
    xsecSvg.replaceChildren();
    if (xsecTitle) xsecTitle.textContent = `${simRamp.name} — Concrete Apron Profile`;
    if (xsecSub) {
      const simTag = whatIfOffsetFt === 0 ? 'Live USGS elevation' : `Simulated (${whatIfOffsetFt > 0 ? '+' : ''}${whatIfOffsetFt} ft scenario)`;
      xsecSub.textContent = `${simTag}: ${simRamp.simElev.toFixed(2)} ft · Concrete ends at ${simRamp.concreteEndFt} ft`;
    }

    const W = 620; const H = 225;
    const endX = 390; const endY = 152;
    const pxPerFt = 6.2;
    const clampedDepth = Math.max(-4.5, Math.min(18, simRamp.waterOverEndFt));
    const waterY = Math.max(36, Math.min(186, endY - clampedDepth * pxPerFt));

    // Archival nautical chart backdrop with subtle elevation hairlines
    xsecSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefb' }));
    for (let y = 40; y <= 185; y += 36) {
      xsecSvg.append(mk('line', { x1: 0, y1: y, x2: W, y2: y, stroke: '#edf0ed', 'stroke-width': 1 }));
    }

    // Water fill (calm archival lake teal / amber / brick tint)
    const waterFill = simRamp.verdict === 'OPEN' ? 'rgba(29, 95, 122, 0.22)' : simRamp.verdict === 'CAUTION' ? 'rgba(156, 98, 34, 0.22)' : 'rgba(150, 47, 38, 0.17)';
    const waterLine = simRamp.verdict === 'OPEN' ? '#1d5f7a' : simRamp.verdict === 'CAUTION' ? '#9c6222' : '#962f26';
    xsecSvg.append(mk('rect', { x: 0, y: waterY, width: W, height: H - waterY, fill: waterFill }));
    xsecSvg.append(mk('line', { x1: 0, y1: waterY, x2: W, y2: waterY, stroke: waterLine, 'stroke-width': 2.2 }));
    xsecSvg.append(mk('text', { x: W - 12, y: waterY - 7, fill: waterLine, 'font-size': 11, 'font-weight': 700, 'text-anchor': 'end' }, `Water surface: ${simRamp.simElev.toFixed(2)} ft`));

    // Concrete ramp slab + drop-off lakebed
    xsecSvg.append(mk('polygon', { points: `0,36 ${endX},${endY} ${endX},${H} 0,${H}`, fill: '#d6d4cc' }));
    xsecSvg.append(mk('line', { x1: 0, y1: 36, x2: endX, y2: endY, stroke: '#4a555b', 'stroke-width': 4 }));
    xsecSvg.append(mk('polygon', { points: `${endX},${endY} ${endX + 18},186 ${W},194 ${W},${H} ${endX},${H}`, fill: '#bfb9ad' }));

    // Concrete end marker
    xsecSvg.append(mk('circle', { cx: endX, cy: endY, r: 5.5, fill: '#9c6222', stroke: '#fffefb', 'stroke-width': 2 }));
    xsecSvg.append(mk('text', { x: endX + 12, y: endY + 12, fill: '#162c38', 'font-size': 11, 'font-weight': 700 }, `Concrete apron ends (${simRamp.concreteEndFt} ft)`));
    xsecSvg.append(mk('text', { x: endX + 12, y: endY + 26, fill: '#5b676e', 'font-size': 10 }, 'Unpaved mud / rock drop-off beyond here'));

    // Minimum required draft line
    const reqY = endY - data.requiredClearanceFt * pxPerFt;
    xsecSvg.append(mk('line', { x1: endX - 80, y1: reqY, x2: endX + 35, y2: reqY, stroke: '#1f6848', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
    xsecSvg.append(mk('text', { x: endX - 85, y: reqY + 4, fill: '#1f6848', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'end' }, `Min ${data.requiredClearanceFt} ft needed for your boat`));

    // Boat trailer silhouette sitting cleanly on the ramp slope at the waterline
    const hitX = Math.max(60, Math.min(endX - 36, ((waterY - 36) / (endY - 36)) * endX));
    const hitY = 36 + (hitX / endX) * (endY - 36);
    xsecSvg.append(mk('rect', { x: hitX - 38, y: hitY - 22, width: 56, height: 12, rx: 3, fill: '#16374a', transform: `rotate(16.5 ${hitX} ${hitY})` }));
    xsecSvg.append(mk('circle', { cx: hitX - 10, cy: hitY - 3, r: 5, fill: '#fffefb', stroke: '#16374a', 'stroke-width': 2.2 }));

    // Plain-English bottom caption bar
    const caption = simRamp.waterOverEndFt > 0
      ? `About ${simRamp.submergedConcreteFt} ft of concrete stays underwater ahead of the drop-off (${simRamp.marginFt >= 0 ? `+${simRamp.marginFt.toFixed(1)} ft safety margin` : `${Math.abs(simRamp.marginFt).toFixed(1)} ft short of your boat’s clearance`}).`
      : `Water sits ${Math.abs(simRamp.waterOverEndFt).toFixed(1)} ft below the bottom of the concrete slab — this ramp is out of the water.`;
    xsecSvg.append(mk('rect', { x: 0, y: H - 26, width: W, height: 26, fill: 'rgba(246, 245, 240, 0.92)' }));
    xsecSvg.append(mk('text', { x: 12, y: H - 9, fill: '#162c38', 'font-size': 11, 'font-weight': 600 }, caption));
  }

  function drawSpark(data) {
    if (!sparkSvg || !data.history?.length) return;
    sparkSvg.replaceChildren();
    const pts = data.history;
    const vals = pts.map((p) => p.elevFt);
    const minV = Math.min(...vals); const maxV = Math.max(...vals);
    const pad = Math.max(0.15, (maxV - minV) * 0.25);
    const lo = minV - pad; const hi = maxV + pad;
    const W = 280; const H = 68;
    const mapX = (i) => 10 + (i / Math.max(1, pts.length - 1)) * (W - 20);
    const mapY = (v) => 10 + (1 - (v - lo) / Math.max(0.05, hi - lo)) * (H - 20);
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.elevFt).toFixed(1)}`).join(' ');
    sparkSvg.append(mk('path', { d, fill: 'none', stroke: '#1d5f7a', 'stroke-width': 2.4 }));
    sparkSvg.append(mk('circle', { cx: mapX(pts.length - 1), cy: mapY(vals[vals.length - 1]), r: 3.5, fill: '#fffefb', stroke: '#1d5f7a', 'stroke-width': 2 }));

    if (trendTitle) {
      trendTitle.textContent = data.trend30dFt !== null
        ? `30-day lake trend: ${data.trend30dFt >= 0 ? 'up' : 'down'} ${Math.abs(data.trend30dFt).toFixed(2)} ft`
        : `7-day lake trend: ${data.trend7dFt >= 0 ? 'up' : 'down'} ${Math.abs(data.trend7dFt).toFixed(2)} ft`;
    }
    if (trendCopy) {
      const rate = data.dailyRateFt;
      trendCopy.textContent = Number.isFinite(rate)
        ? Math.abs(rate) < 0.02
          ? 'Water elevation has been holding steady over the past month.'
          : rate < 0
            ? `Drawing down roughly ${Math.abs(rate).toFixed(2)} ft per day — double-check tight ramps before weekend trips.`
            : `Rising roughly +${rate.toFixed(2)} ft per day from recent inflows.`
        : 'Live 7-day USGS elevation curve.';
    }
  }

  function renderSimulatedView() {
    if (!lastData) return;
    const data = lastData;
    const simRamps = (data.ramps || []).map((r) => evalRampWithOffset(data, r));
    activeRampIdx = Math.min(activeRampIdx, Math.max(0, simRamps.length - 1));

    const openRamps = simRamps.filter((r) => r.verdict === 'OPEN');
    const cautionRamps = simRamps.filter((r) => r.verdict === 'CAUTION');
    const bestRamp = [...simRamps].sort((a, b) => b.waterOverEndFt - a.waterOverEndFt)[0];

    let simStatus = openRamps.length ? 'GO' : cautionRamps.length ? 'CAUTION' : 'NO-GO';
    if (data.isStale && simStatus === 'GO') simStatus = 'CAUTION';

    if (verdictEl) verdictEl.setAttribute('data-status', simStatus);
    if (badgeEl) {
      badgeEl.textContent = whatIfOffsetFt !== 0
        ? `What-if scenario (${whatIfOffsetFt > 0 ? '+' : ''}${whatIfOffsetFt} ft)`
        : data.isStale ? 'Gauge delayed — confirm locally'
          : simStatus === 'GO' ? 'Ramps launchable today'
            : simStatus === 'CAUTION' ? 'Tight clearance — choose ramp carefully'
              : 'Drawdown closed for this boat class';
    }
    if (headlineEl) {
      if (openRamps.length === simRamps.length) {
        headlineEl.textContent = `All ${simRamps.length} tracked ramps on ${data.name} have comfortable water for your boat.`;
      } else if (openRamps.length > 0) {
        headlineEl.textContent = `${openRamps.length} of ${simRamps.length} ramps on ${data.name} are launchable — head to ${bestRamp.name} for the deepest apron.`;
      } else if (cautionRamps.length > 0) {
        headlineEl.textContent = `No wide-margin ramps open; ${bestRamp.name} is your best tight-margin option (${bestRamp.waterOverEndFt.toFixed(1)} ft over concrete).`;
      } else {
        headlineEl.textContent = `Every tracked concrete ramp on ${data.name} is too shallow or high-and-dry for this boat draft.`;
      }
    }
    if (proseEl) {
      proseEl.textContent = bestRamp
        ? `At ${(data.elevationFt + whatIfOffsetFt).toFixed(2)} ft, ${bestRamp.name} carries ${bestRamp.waterOverEndFt >= 0 ? `${bestRamp.waterOverEndFt.toFixed(1)} ft of water over the end of its slab (~${bestRamp.submergedConcreteFt} ft of submerged concrete)` : `no water over the slab`}. Tap any ramp card below to inspect its exact profile.`
        : '';
    }

    if (readingsEl) {
      const elev = data.elevationFt + whatIfOffsetFt;
      const diff = elev - data.fullPoolFt;
      readingsEl.innerHTML = [
        ['Water Elevation', `${elev.toFixed(2)} ft`, whatIfOffsetFt ? 'Simulated level' : `USGS #${data.usgsSite}`],
        ['Below Full Pool', `${diff >= 0 ? '+' : ''}${diff.toFixed(1)} ft`, `Full pool ${data.fullPoolFt} ft`],
        ['7-Day Change', `${data.trend7dFt >= 0 ? '+' : ''}${data.trend7dFt.toFixed(2)} ft`, data.trendDir],
        ['Launchable Now', `${openRamps.length} open`, `${simRamps.length - openRamps.length} tight or dry`],
      ].map(([k, v, sub]) => `<div class="reading"><dt>${esc(k)}</dt><dd>${esc(v)}</dd><small>${esc(sub)}</small></div>`).join('');
    }

    if (whatIfOut) {
      whatIfOut.textContent = whatIfOffsetFt === 0 ? 'Live level today' : `${whatIfOffsetFt > 0 ? '+' : ''}${whatIfOffsetFt} ft from today`;
    }

    if (rampGrid) {
      rampGrid.replaceChildren();
      simRamps.forEach((r, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ramp-card';
        btn.setAttribute('aria-pressed', idx === activeRampIdx ? 'true' : 'false');
        const cls = r.verdict === 'OPEN' ? 'open' : r.verdict === 'CAUTION' ? 'caution' : 'closed';
        const barCol = r.verdict === 'OPEN' ? '#1f6848' : r.verdict === 'CAUTION' ? '#9c6222' : '#962f26';
        const pct = Math.max(4, Math.min(100, Math.round(((r.waterOverEndFt + 4) / 24) * 100)));
        const depthTxt = r.waterOverEndFt >= 0
          ? `${r.waterOverEndFt.toFixed(1)} ft over concrete end · ${r.lanes} lanes`
          : `${Math.abs(r.waterOverEndFt).toFixed(1)} ft above water · high & dry`;
        btn.innerHTML = `<div class="ramp-top"><span class="ramp-name">${esc(r.name)}</span><span class="ramp-st ${cls}">${esc(r.label)}</span></div>
          <div class="ramp-depth">${esc(depthTxt)}</div>
          <div class="ramp-meter"><div class="ramp-meter-fill" style="width:${pct}%;background:${barCol}"></div></div>
          <div class="ramp-note">${esc(r.note)}</div>`;
        btn.addEventListener('click', () => {
          activeRampIdx = idx;
          renderSimulatedView();
        });
        rampGrid.append(btn);
      });
    }
    drawCrossSection(data, simRamps[activeRampIdx]);
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const list = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    if (!list.length) {
      const span = document.createElement('span');
      span.style.cssText = 'font-size:0.83rem;color:#4a606c;';
      span.textContent = 'Save your home lake to see how much it rose or dropped on your next visit (stored on this device only).';
      savedWrap.append(span);
      return;
    }
    list.forEach((item) => {
      const chip = document.createElement('span');
      chip.className = 'saved-chip';
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = item.label;
      go.addEventListener('click', () => { activeSpot = item.id; renderRail(); load(); });
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.setAttribute('aria-label', `Forget ${item.label}`);
      rm.textContent = '×';
      rm.addEventListener('click', () => {
        window.FieldStateKit.writeSaved(DOMAIN, list.filter((x) => x.id !== item.id));
        renderSaved();
      });
      chip.append(go, rm);
      savedWrap.append(chip);
    });
  }

  async function load() {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=reservoir&id=${encodeURIComponent(activeSpot)}&draft=${encodeURIComponent(activeDraft)}`);
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;
      activeRampIdx = 0;

      if (updatedEl) {
        updatedEl.textContent = data.observedAt
          ? `USGS ${data.usgsSite} · Read ${String(data.observedAt).slice(0, 16).replace('T', ' ')}`
          : `USGS ${data.usgsSite}`;
      }
      if (authLink && data.authorityUrl) authLink.href = data.authorityUrl;

      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, data.reservoirId, data.elevationFt, 'ft');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; }
        else deltaEl.hidden = true;
      }

      drawSpark(data);
      renderSimulatedView();
    } catch (e) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = `The live USGS lake gauge did not respond (${e.message}). You can still compare deepest concrete ramp benchmarks in the table below.`;
      }
    }
  }

  railFilter?.addEventListener('input', renderRail);
  draftBtns.forEach((b) => {
    b.addEventListener('click', () => {
      activeDraft = b.dataset.brDraft || 'bass';
      draftBtns.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      load();
    });
  });
  whatIfSlider?.addEventListener('input', () => {
    whatIfOffsetFt = Number(whatIfSlider.value) || 0;
    renderSimulatedView();
  });
  saveBtn?.addEventListener('click', () => {
    if (!window.FieldStateKit || !lastData) return;
    const list = window.FieldStateKit.readSaved(DOMAIN).filter((x) => x.id !== lastData.reservoirId);
    list.unshift({ id: lastData.reservoirId, label: lastData.name });
    window.FieldStateKit.writeSaved(DOMAIN, list.slice(0, 6));
    renderSaved();
  });
  icsBtn?.addEventListener('click', () => {
    if (!window.FieldStateKit || !lastData) return;
    const nextDay = new Date(Date.now() + 86400000);
    nextDay.setHours(8, 0, 0, 0);
    window.FieldStateKit.downloadIcs({
      title: `Check ${lastData.name} boat ramps before trailering`,
      description: `Recheck USGS ${lastData.usgsSite} elevation (last read ${lastData.elevationFt} ft) at https://chrisizworski.com/boat-ramp-water-level-usability/?spot=${lastData.reservoirId}`,
      location: `${lastData.name}, ${lastData.state}`,
      startDate: nextDay,
      durationMinutes: 30,
      filename: `${lastData.reservoirId}-ramp-check.ics`,
    });
  });

  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && LAKES.some((l) => l.id === urlSpot)) activeSpot = urlSpot;
  renderRail();
  renderSaved();
  load();
})();
