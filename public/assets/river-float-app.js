(() => {
  'use strict';

  const DOMAIN = 'river';
  const RIVERS = [
    { id: 'guadalupe-tx', name: 'Guadalupe River', meta: 'Canyon Dam, TX · 4.5 mi' },
    { id: 'comal-tx', name: 'Comal River', meta: 'New Braunfels, TX · 2.5 mi' },
    { id: 'san-marcos-tx', name: 'San Marcos River', meta: 'Spring-fed, TX · 3.0 mi' },
    { id: 'chattahoochee-ga', name: 'Chattahoochee River', meta: 'Atlanta, GA · 3.5 mi' },
    { id: 'salt-river-az', name: 'Lower Salt River', meta: 'Phoenix, AZ · 6.5 mi' },
    { id: 'boise-id', name: 'Boise River', meta: 'Boise, ID · 6.0 mi' },
    { id: 'truckee-ca', name: 'Truckee River', meta: 'Tahoe City, CA · 5.0 mi' },
    { id: 'russian-river-ca', name: 'Russian River', meta: 'Sonoma, CA · 6.0 mi' },
    { id: 'shenandoah-va', name: 'Shenandoah River', meta: 'Front Royal, VA · 5.5 mi' },
    { id: 'james-va', name: 'James River', meta: 'Richmond, VA · 4.5 mi' },
    { id: 'delaware-gap', name: 'Delaware River', meta: 'Water Gap, PA/NJ · 7.0 mi' },
    { id: 'buffalo-ar', name: 'Buffalo National River', meta: 'Ozarks, AR · 6.0 mi' },
    { id: 'current-mo', name: 'Current River', meta: 'Ozark NSR, MO · 6.5 mi' },
    { id: 'french-broad-nc', name: 'French Broad River', meta: 'Asheville, NC · 5.5 mi' },
    { id: 'provo-ut', name: 'Middle Provo River', meta: 'Heber, UT · 4.0 mi' },
    { id: 'saco-nh-me', name: 'Saco River', meta: 'NH / ME · 6.5 mi' },
    { id: 'new-river-va', name: 'New River', meta: 'Glen Lyn, VA/WV · 6.0 mi' },
    { id: 'potomac-dc', name: 'Potomac River', meta: 'Little Falls, DC · 4.5 mi' },
    { id: 'ausable-mi', name: 'Au Sable River', meta: 'Grayling, MI · 6.0 mi' },
    { id: 'huron-mi', name: 'Huron River', meta: 'Ann Arbor, MI · 3.5 mi' },
  ];

  const railList = document.getElementById('rfRailList');
  const railFilter = document.getElementById('rfFilter');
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
  const packTemp = document.getElementById('rfPackTemp');
  const packSurge = document.getElementById('rfPackSurge');
  const packPace = document.getElementById('rfPackPace');
  const sunsetSvg = document.getElementById('rfSunsetSvg');
  const sunsetTxt = document.getElementById('rfSunsetTxt');
  const hydroSvg = document.getElementById('rfHydroSvg');
  const hydroMeta = document.getElementById('rfHydroMeta');
  const authLink = document.getElementById('rfAuthLink');
  const saveBtn = document.getElementById('rfSave');
  const icsBtn = document.getElementById('rfIcs');
  const savedWrap = document.getElementById('rfSaved');

  let activeSpot = 'guadalupe-tx';
  let activeCraft = 'tube';
  let lastData = null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

  function renderRail() {
    if (!railList) return;
    const q = String(railFilter?.value || '').trim().toLowerCase();
    railList.replaceChildren();
    RIVERS.filter((r) => !q || `${r.name} ${r.meta}`.toLowerCase().includes(q)).forEach((r) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-item';
      btn.setAttribute('aria-pressed', r.id === activeSpot ? 'true' : 'false');
      btn.innerHTML = `<span class="rail-name">${esc(r.name)}</span><span class="rail-meta">${esc(r.meta)}</span>`;
      btn.addEventListener('click', () => {
        activeSpot = r.id;
        renderRail();
        load(true);
      });
      railList.append(btn);
    });
  }

  function updateSunsetRace() {
    if (!lastData || !sunsetSvg) return;
    const miles = Number(milesSlider?.value) || lastData.defaultMiles || 4.5;
    const launchH = Number(launchSlider?.value) || 11;
    if (milesOut) milesOut.textContent = `${miles.toFixed(1)} miles`;
    if (launchOut) launchOut.textContent = fmtH(launchH);

    const spd = activeCraft === 'kayak' ? lastData.kayakSpeedMph : activeCraft === 'wade' ? 0 : lastData.tubeSpeedMph;
    const durH = spd > 0 ? miles / spd : 0;
    const finishH = launchH + durH;
    const sunsetH = lastData.sunsetH || 19.5;
    const safeCutoff = sunsetH - 0.5;
    const ok = activeCraft === 'wade' || finishH <= safeCutoff;

    sunsetSvg.replaceChildren();
    const W = 640; const H = 88; const minH = 6; const maxH = 22;
    const xOf = (hr) => 28 + ((Math.max(minH, Math.min(maxH, hr)) - minH) / (maxH - minH)) * (W - 56);

    sunsetSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefb' }));
    sunsetSvg.append(mk('rect', { x: 28, y: 30, width: W - 56, height: 22, rx: 11, fill: '#e6eee9' }));
    const sunX = xOf(sunsetH);
    sunsetSvg.append(mk('rect', { x: sunX, y: 30, width: Math.max(0, W - 28 - sunX), height: 22, rx: 6, fill: '#d2d6dc' }));
    sunsetSvg.append(mk('line', { x1: sunX, y1: 14, x2: sunX, y2: 60, stroke: '#9a4c28', 'stroke-width': 2.2, 'stroke-dasharray': '4 3' }));
    sunsetSvg.append(mk('text', { x: sunX, y: 12, fill: '#9a4c28', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, `Sunset ${lastData.sunset}`));

    if (spd > 0) {
      const lx = xOf(launchH);
      const fx = xOf(Math.min(maxH, finishH));
      sunsetSvg.append(mk('rect', { x: lx, y: 33, width: Math.max(10, fx - lx), height: 16, rx: 8, fill: ok ? '#2b6e59' : '#932e25' }));
      sunsetSvg.append(mk('circle', { cx: lx, cy: 41, r: 5.5, fill: '#fffefb', stroke: '#183b30', 'stroke-width': 2 }));
      sunsetSvg.append(mk('circle', { cx: fx, cy: 41, r: 5.5, fill: ok ? '#1d6443' : '#932e25', stroke: '#fffefb', 'stroke-width': 2 }));
    }

    for (const tick of [6, 9, 12, 15, 18, 21]) {
      sunsetSvg.append(mk('text', { x: xOf(tick), y: 76, fill: '#465d55', 'font-size': 10, 'text-anchor': 'middle' }, fmtH(tick).replace(':00 ', '')));
    }

    if (sunsetTxt) {
      if (activeCraft === 'wade') {
        sunsetTxt.textContent = `Wading today: Sunset is ${lastData.sunset}. Current flow is ${Math.round(lastData.cfs).toLocaleString()} cfs (${lastData.surgePct >= 0 ? '+' : ''}${lastData.surgePct}% over the past 6 hours).`;
      } else {
        const mins = Math.round(durH * 60);
        sunsetTxt.textContent = ok
          ? `Plenty of daylight: putting in at ${fmtH(launchH)} for ${miles.toFixed(1)} mi (~${spd.toFixed(1)} mph, about ${Math.floor(mins / 60)}h ${mins % 60}m) gets you off the water near ${fmtH(finishH)}, ahead of ${lastData.sunset} sunset.`
          : `Too close to dark: starting at ${fmtH(launchH)} puts you at the take-out around ${fmtH(finishH)} (sunset ${lastData.sunset}). Start earlier or shorten your reach.`;
      }
    }
    if (packPace) {
      packPace.textContent = spd > 0
        ? `~${spd.toFixed(1)} mph (${Math.floor(durH)}h ${Math.round((durH % 1) * 60)}m for ${miles.toFixed(1)} mi)`
        : `${Math.round(lastData.cfs).toLocaleString()} cfs wading flow`;
    }
  }

  function drawHydro(data) {
    if (!hydroSvg || !data.hydrograph?.length) return;
    hydroSvg.replaceChildren();
    const pts = data.hydrograph;
    const W = 640; const H = 175; const padL = 54; const padR = 16; const padT = 18; const padB = 26;
    const maxQ = Math.max(...pts.map((p) => p.cfs), data.tubeMaxCfs * 1.05, 150);
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - Math.min(maxQ, Math.max(0, v)) / maxQ) * (H - padT - padB);

    hydroSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefb' }));
    const yTop = mapY(data.tubePrimeMax);
    const yBot = mapY(data.tubePrimeMin);
    hydroSvg.append(mk('rect', { x: padL, y: yTop, width: W - padL - padR, height: Math.max(4, yBot - yTop), fill: 'rgba(43, 110, 89, 0.14)' }));
    hydroSvg.append(mk('text', { x: padL + 8, y: yTop + 13, fill: '#1d6443', 'font-size': 10, 'font-weight': 700 }, `Comfortable tubing band (${data.tubePrimeMin}–${data.tubePrimeMax} cfs)`));

    const yMax = mapY(data.tubeMaxCfs);
    hydroSvg.append(mk('line', { x1: padL, y1: yMax, x2: W - padR, y2: yMax, stroke: '#932e25', 'stroke-width': 1.4, 'stroke-dasharray': '5 4' }));
    hydroSvg.append(mk('text', { x: padL - 6, y: yMax + 3, fill: '#932e25', 'font-size': 9.5, 'text-anchor': 'end' }, `${data.tubeMaxCfs}`));
    hydroSvg.append(mk('text', { x: padL - 6, y: H - padB, fill: '#465d55', 'font-size': 9.5, 'text-anchor': 'end' }, '0 cfs'));

    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.cfs).toFixed(1)}`).join(' ');
    hydroSvg.append(mk('path', { d, fill: 'none', stroke: '#183b30', 'stroke-width': 2.6 }));

    const step = Math.max(1, Math.floor(pts.length / 6));
    pts.forEach((p, i) => {
      if (i % step === 0 || i === pts.length - 1) {
        hydroSvg.append(mk('circle', { cx: mapX(i), cy: mapY(p.cfs), r: 3.5, fill: '#fffefb', stroke: '#183b30', 'stroke-width': 2 }));
        hydroSvg.append(mk('text', { x: mapX(i), y: H - 7, fill: '#465d55', 'font-size': 10, 'text-anchor': 'middle' }, i === pts.length - 1 ? 'Now' : String(p.t).slice(11, 16)));
      }
    });

    if (hydroMeta) {
      hydroMeta.textContent = `Live: ${Math.round(data.cfs).toLocaleString()} cfs · 6-hour change: ${data.surgePct >= 0 ? '+' : ''}${data.surgePct}%`;
    }
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const list = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    if (!list.length) {
      const s = document.createElement('span');
      s.style.cssText = 'font-size:0.83rem;color:#465d55;';
      s.textContent = 'Save your home river to compare flow changes next time you check (stored on this device only).';
      savedWrap.append(s);
      return;
    }
    list.forEach((item) => {
      const chip = document.createElement('span');
      chip.className = 'saved-chip';
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = item.label;
      go.addEventListener('click', () => { activeSpot = item.id; renderRail(); load(true); });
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

  async function load(resetMiles = false) {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=river&id=${encodeURIComponent(activeSpot)}&craft=${encodeURIComponent(activeCraft)}`);
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;
      if (resetMiles && milesSlider) milesSlider.value = String(data.defaultMiles || 4.5);

      if (alertEl) {
        if (data.alerts?.length) {
          alertEl.hidden = false;
          alertEl.textContent = `Active National Weather Service alert: ${data.alerts.map((a) => a.event).join(' · ')} — stay off the river until warnings clear.`;
        } else alertEl.hidden = true;
      }

      craftBtns.forEach((b) => {
        const c = b.dataset.rfCraft;
        const badge = b.querySelector('.craft-st');
        const st = data.craftMatrix?.[c] || 'CAUTION';
        if (badge) { badge.setAttribute('data-st', st); badge.textContent = st === 'GO' ? 'Good' : st === 'CAUTION' ? 'Caution' : 'Avoid'; }
      });

      if (verdictEl) verdictEl.setAttribute('data-status', data.status);
      if (headlineEl) headlineEl.textContent = data.headline;
      if (updatedEl) updatedEl.textContent = `USGS ${data.usgsSite} · ${data.gageFt ? `${data.gageFt} ft · ` : ''}${String(data.observedAt || '').slice(0, 16).replace('T', ' ')}`;
      if (subEl) subEl.textContent = `${data.name} (${data.reachName}). ${data.note}`;
      if (authLink && data.authorityUrl) authLink.href = data.authorityUrl;

      if (packTemp) {
        if (data.waterTempF === null) packTemp.textContent = 'No temp sensor — check locally';
        else if (data.waterTempF < 60) packTemp.textContent = `${data.waterTempF}°F — Cold! Wetsuit or skip tubing`;
        else if (data.waterTempF < 68) packTemp.textContent = `${data.waterTempF}°F — Cool splash; bring dry layer`;
        else packTemp.textContent = `${data.waterTempF}°F — Warm swimming & tubing water`;
      }
      if (packSurge) {
        packSurge.textContent = data.surgeFlag === 'RAPID_SURGE'
          ? `Rising sharply (+${data.surgePct}% in 6h — dam/storm surge)`
          : data.surgeFlag === 'RISING'
            ? `Edging up (+${data.surgePct}% in 6h)`
            : `Steady (${data.surgePct >= 0 ? '+' : ''}${data.surgePct}% in 6h)`;
      }

      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, data.riverId, Math.round(data.cfs), 'cfs');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; } else deltaEl.hidden = true;
      }

      updateSunsetRace();
      drawHydro(data);
    } catch (e) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = `The live USGS river gauge did not respond (${e.message}). Classic tubing flow ranges remain in the table below.`;
      }
    }
  }

  railFilter?.addEventListener('input', renderRail);
  craftBtns.forEach((b) => {
    b.addEventListener('click', () => {
      activeCraft = b.dataset.rfCraft;
      craftBtns.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      load(false);
    });
  });
  milesSlider?.addEventListener('input', updateSunsetRace);
  launchSlider?.addEventListener('input', updateSunsetRace);

  saveBtn?.addEventListener('click', () => {
    if (!window.FieldStateKit || !lastData) return;
    const list = window.FieldStateKit.readSaved(DOMAIN).filter((x) => x.id !== lastData.riverId);
    list.unshift({ id: lastData.riverId, label: lastData.name });
    window.FieldStateKit.writeSaved(DOMAIN, list.slice(0, 6));
    renderSaved();
  });
  icsBtn?.addEventListener('click', () => {
    if (!window.FieldStateKit || !lastData) return;
    const dt = new Date();
    dt.setDate(dt.getDate() + 1);
    const lh = Number(launchSlider?.value) || 11;
    dt.setHours(Math.floor(lh), Math.round((lh % 1) * 60), 0, 0);
    window.FieldStateKit.downloadIcs({
      title: `River Float Launch: ${lastData.name}`,
      description: `Recheck USGS ${lastData.usgsSite} flow & dam releases before putting in. https://chrisizworski.com/river-tubing-float-conditions/?spot=${lastData.riverId}`,
      location: `${lastData.name} — ${lastData.reachName}`,
      startDate: dt,
      durationMinutes: 180,
      filename: `${lastData.riverId}-float-launch.ics`,
    });
  });

  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && RIVERS.some((r) => r.id === urlSpot)) activeSpot = urlSpot;
  renderRail();
  renderSaved();
  load(true);
})();
