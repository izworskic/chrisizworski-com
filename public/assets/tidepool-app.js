(() => {
  'use strict';

  const DOMAIN = 'tidepool';
  const SPOTS = [
    { id: 'la-jolla-cove', name: 'La Jolla Tide Pools', meta: 'San Diego, CA · Reefs' },
    { id: 'acadia-bar-island', name: 'Acadia — Bar Island', meta: 'Bar Harbor, ME · Land bridge' },
    { id: 'cannon-beach-haystack', name: 'Haystack Rock', meta: 'Cannon Beach, OR · Sea stack' },
    { id: 'crystal-cove', name: 'Crystal Cove & Laguna', meta: 'Orange County, CA · Reefs' },
    { id: 'fitzgerald-marine', name: 'Fitzgerald Marine Reserve', meta: 'Moss Beach, CA · Shale reef' },
    { id: 'natural-bridges', name: 'Natural Bridges', meta: 'Santa Cruz / Monterey, CA' },
    { id: 'morro-bay-cayucos', name: 'Cayucos & Montaña de Oro', meta: 'Central Coast, CA' },
    { id: 'cape-perpetua-thors-well', name: 'Cape Perpetua & Thor’s Well', meta: 'Yachats, OR · Basalt pools' },
    { id: 'sunset-bay-coos', name: 'Sunset Bay / Shore Acres', meta: 'Coos Bay, OR · Cove reefs' },
    { id: 'ruby-beach-olympic', name: 'Ruby Beach & Hole-in-the-Wall', meta: 'Olympic NP, WA · Headlands' },
    { id: 'shi-shi-neah', name: 'Shi Shi & Point of the Arches', meta: 'Olympic NP, WA · Sea stacks' },
    { id: 'puget-sound-edmonds', name: 'Puget Sound — Edmonds / Alki', meta: 'Seattle area, WA · Minus tides' },
    { id: 'mendocino-glass', name: 'Mendocino & Glass Beach', meta: 'Northern CA · Kelp coves' },
    { id: 'brewster-flats', name: 'Brewster Flats', meta: 'Cape Cod, MA · 1.5-mi flats' },
    { id: 'cape-disappointment', name: 'Cape Disappointment', meta: 'Long Beach, WA · Bar swells' },
    { id: 'seward-resurrection', name: 'Seward — Resurrection Bay', meta: 'Kenai Peninsula, AK · Flats' },
  ];

  const ZONES = [
    { id: 'splash', name: 'High Splash Shelf', maxFt: 3.5, life: 'Acorn barnacles, limpets, periwinkle snails' },
    { id: 'mid', name: 'Mid Intertidal Ledge', maxFt: 2.0, life: 'California mussels, hermit crabs, green anemones' },
    { id: 'low', name: 'Low Reef Pools', maxFt: 0.9, life: 'Ochre sea stars, purple urchins, tidepool sculpins' },
    { id: 'minus', name: 'Minus-Tide Subtidal', maxFt: 0.0, life: 'Nudibranchs, sunflower stars, octopus dens & kelp' },
  ];

  const railList = document.getElementById('tpRailList');
  const railFilter = document.getElementById('tpFilter');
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
  const zonesGrid = document.getElementById('tpZonesGrid');
  const calGrid = document.getElementById('tpCalGrid');
  const authLink = document.getElementById('tpAuthLink');
  const saveBtn = document.getElementById('tpSave');
  const icsBtn = document.getElementById('tpIcs');
  const savedWrap = document.getElementById('tpSaved');

  let activeSpot = 'la-jolla-cove';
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
    SPOTS.filter((s) => !q || `${s.name} ${s.meta}`.toLowerCase().includes(q)).forEach((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-item';
      btn.setAttribute('aria-pressed', s.id === activeSpot ? 'true' : 'false');
      btn.innerHTML = `<span class="rail-name">${esc(s.name)}</span><span class="rail-meta">${esc(s.meta)}</span>`;
      btn.addEventListener('click', () => {
        activeSpot = s.id;
        renderRail();
        loadSpot();
      });
      railList.append(btn);
    });
  }

  function renderZones(adjFt, exposeFt) {
    if (!zonesGrid) return;
    zonesGrid.replaceChildren();
    // Scale zone thresholds slightly to local spot exposure height
    const offset = Math.max(0, exposeFt - 0.9);
    ZONES.forEach((z) => {
      const thresh = z.maxFt + offset;
      const uncovered = adjFt <= thresh;
      const card = document.createElement('div');
      card.className = 'zone-card' + (uncovered ? ' uncovered' : '');
      card.innerHTML = `<div class="zone-state">${uncovered ? 'Uncovered now' : 'Underwater'}</div><div class="zone-name">${esc(z.name)}</div><div class="zone-life">${esc(z.life)}</div>`;
      zonesGrid.append(card);
    });
  }

  function drawWave(data, idx) {
    if (!waveSvg || !data?.curve?.length) return;
    waveSvg.replaceChildren();
    const pts = data.curve;
    const curIdx = Math.max(0, Math.min(pts.length - 1, idx));
    const curPt = pts[curIdx];
    const W = 680; const H = 220; const padL = 48; const padR = 16; const padT = 20; const padB = 28;
    const ys = pts.map((p) => p.adjFt).concat([data.exposeFt, data.primeFt]);
    const minY = Math.min(...ys) - 0.7;
    const maxY = Math.max(...ys) + 0.7;
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - (v - minY) / Math.max(0.5, maxY - minY)) * (H - padT - padB);

    waveSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefb' }));
    pts.forEach((p, i) => {
      if (i === pts.length - 1) return;
      const x1 = mapX(i);
      const x2 = mapX(i + 1);
      if (!p.isDaylight) {
        waveSvg.append(mk('rect', { x: x1, y: padT, width: x2 - x1 + 0.7, height: H - padT - padB, fill: 'rgba(20, 42, 52, 0.06)' }));
      }
      if (p.isDaylight && p.exposed) {
        const yExp = mapY(data.exposeFt);
        waveSvg.append(mk('rect', { x: x1, y: yExp, width: x2 - x1 + 0.7, height: Math.max(2, H - padB - yExp), fill: p.prime ? 'rgba(35, 99, 80, 0.22)' : 'rgba(22, 68, 87, 0.14)' }));
      }
    });

    const yExp = mapY(data.exposeFt);
    const yPrime = mapY(data.primeFt);
    waveSvg.append(mk('line', { x1: padL, y1: yExp, x2: W - padR, y2: yExp, stroke: '#236350', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
    waveSvg.append(mk('text', { x: padL - 5, y: yExp + 3, fill: '#236350', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'end' }, `${data.exposeFt} ft`));
    waveSvg.append(mk('line', { x1: padL, y1: yPrime, x2: W - padR, y2: yPrime, stroke: '#a54830', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }));
    waveSvg.append(mk('text', { x: W - padR - 4, y: yPrime - 5, fill: '#a54830', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'end' }, `Deep minus tide <= ${data.primeFt} ft`));

    const dPred = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.predFt).toFixed(1)}`).join(' ');
    const dAdj = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.adjFt).toFixed(1)}`).join(' ');
    waveSvg.append(mk('path', { d: dPred, fill: 'none', stroke: '#9aaab0', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
    waveSvg.append(mk('path', { d: dAdj, fill: 'none', stroke: '#164457', 'stroke-width': 2.8 }));

    for (let i = 0; i < pts.length; i += 8) {
      waveSvg.append(mk('text', { x: mapX(i), y: H - 8, fill: '#465d66', 'font-size': 10, 'text-anchor': 'middle' }, `${pts[i].date.slice(5)} ${fmtHour(pts[i].hour).replace(':00 ', '')}`));
    }

    const cx = mapX(curIdx);
    const cy = mapY(curPt.adjFt);
    const ptCol = curPt.isDaylight && curPt.prime ? '#236350' : curPt.isDaylight && curPt.exposed ? '#164457' : '#a54830';
    waveSvg.append(mk('line', { x1: cx, y1: padT, x2: cx, y2: H - padB, stroke: '#142a34', 'stroke-width': 1.2, 'stroke-dasharray': '2 2' }));
    waveSvg.append(mk('circle', { cx, cy, r: 6, fill: ptCol, stroke: '#fffefb', 'stroke-width': 2.2 }));

    const stateLabel = curPt.prime && curPt.isDaylight
      ? 'Prime minus tide (daylight)'
      : curPt.exposed && curPt.isDaylight
        ? 'Reef exposed (daylight)'
        : curPt.exposed
          ? 'Low tide after dark'
          : 'Reef underwater';
    if (stageReadout) {
      stageReadout.textContent = `${curPt.date} ${fmtHour(curPt.hour)} · Real water ~${curPt.adjFt.toFixed(1)} ft (paper chart ${curPt.predFt.toFixed(1)} ft) · ${curPt.isDaylight ? 'Daylight' : 'Night'}`;
    }
    if (scrubPill) {
      scrubPill.textContent = stateLabel;
      scrubPill.className = 'scrub-tag' + (curPt.exposed && curPt.isDaylight ? '' : ' sub');
    }
    renderZones(curPt.adjFt, data.exposeFt);
  }

  function renderCalendar(data) {
    if (!calGrid) return;
    calGrid.replaceChildren();
    const rows = data.calendar || [];
    if (!rows.length) {
      const p = document.createElement('p');
      p.style.cssText = 'margin:0;color:#465d66;font-size:0.9rem;';
      p.textContent = 'No daylight reef-exposing lows appear in the next 14 days (neap cycle or winter night lows).';
      calGrid.append(p);
      return;
    }
    rows.forEach((r) => {
      const card = document.createElement('div');
      card.className = 'cal-card' + (r.tier === 'PRIME MINUS' ? ' prime' : '');
      card.innerHTML = `<div class="cal-date">${esc(r.date)}</div><div class="cal-time">${esc(r.time)}</div><div class="cal-ft">${Number(r.predictedFt).toFixed(1)} ft MLLW · ${r.tier === 'PRIME MINUS' ? 'Deep minus' : 'Exposed'}</div>`;
      calGrid.append(card);
    });
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const saved = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    if (!saved.length) {
      const s = document.createElement('span');
      s.style.cssText = 'font-size:0.83rem;color:#465d66;';
      s.textContent = 'Save your favorite reef to track surge changes on your next visit (stored on this device only).';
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
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=${DOMAIN}&id=${encodeURIComponent(activeSpot)}`, { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;

      if (classPill) {
        const prettyClass = /KING/i.test(data.tideClass || '') ? 'King / Spring Tide' : /SPRING/i.test(data.tideClass || '') ? 'Spring Minus Cycle' : /NEAP/i.test(data.tideClass || '') ? 'Neap Tide Cycle' : 'Moderate Tidal Swing';
        classPill.textContent = `${prettyClass} · ${Number(data.maxRangeFt || 0).toFixed(1)} ft swing`;
        classPill.className = 'cycle-tag' + (/KING|SPRING/i.test(data.tideClass || '') ? '' : ' calm');
      }
      if (verdictEl) verdictEl.setAttribute('data-status', data.status || 'GO');
      if (badgeEl) badgeEl.textContent = data.status === 'GO' ? 'Daylight reef window ahead' : data.status === 'CAUTION' ? 'Check timing carefully' : 'Reefs stay submerged next 48h';
      if (stampEl) stampEl.textContent = `NOAA #${data.station} · ${data.observedAt || 'Live'}`;
      if (headlineEl) headlineEl.textContent = data.headline || '';
      if (subEl) subEl.textContent = `${data.name} (${data.state}) · Daylight ${data.sunrise} to ${data.sunset} · Reef uncovers below ${data.exposeFt} ft on the local tide gauge.`;

      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, activeSpot, data.observedFt ?? data.curve?.[0]?.adjFt, 'ft');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; }
        else deltaEl.hidden = true;
      }

      if (safetyBox) safetyBox.className = 'turnback-card' + (data.trapRisk ? ' trap' : '');
      if (safetyK) safetyK.textContent = data.trapRisk ? 'Cutoff hazard — walk back before' : 'Next daylight turn-back time';
      if (safetyVal) safetyVal.textContent = data.nextWindow ? `${data.nextWindow.turnBackBy} (${data.nextWindow.date})` : 'No daylight window in 48h';
      if (safetyNote) safetyNote.textContent = data.note || '';
      if (surgeRow) {
        const anom = Number(data.anomalyFt || 0);
        const surgeText = Math.abs(anom) < 0.15 ? 'Tracking close to paper chart' : anom > 0 ? `+${anom.toFixed(2)} ft higher than paper chart (wind/swell push)` : `${anom.toFixed(2)} ft lower than paper chart (extra reef exposed)`;
        surgeRow.textContent = `${surgeText}${data.waterTempF !== null ? ` · Water ${data.waterTempF}°F` : ''}`;
      }

      if (stageTitle) stageTitle.textContent = `Next 48 Hours at ${data.name}`;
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
        errEl.hidden = false;
        errEl.textContent = `The live NOAA coastal gauge did not respond (${err.message}). Reef exposure thresholds remain in the table below.`;
      }
    }
  }

  railFilter?.addEventListener('input', renderRail);
  scrubEl?.addEventListener('input', () => {
    activeIdx = Number(scrubEl.value) || 0;
    if (lastData) drawWave(lastData, activeIdx);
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
    const startDate = lastData.nextWindow?.startT ? new Date(lastData.nextWindow.startT.replace(' ', 'T')) : new Date(Date.now() + 3600000);
    window.FieldStateKit.downloadIcs({
      title: `Tidepool Window: ${lastData.name}`,
      description: `${lastData.headline}. Start walking back before ${lastData.nextWindow?.turnBackBy || 'rising tide'}.`,
      location: `${lastData.name} (${lastData.state})`,
      startDate,
      durationMinutes: 120,
      filename: `tidepool-${lastData.spotId}.ics`,
    });
  });

  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && SPOTS.some((s) => s.id === urlSpot)) activeSpot = urlSpot;
  renderRail();
  renderSaved();
  loadSpot();
})();
