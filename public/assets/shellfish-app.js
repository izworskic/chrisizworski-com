(() => {
  'use strict';

  const DOMAIN = 'shellfish';
  const ESTUARIES = [
    { id: 'newport-yaquina-or', name: 'Newport — Yaquina Bay', meta: 'OR · Dungeness & Gaper Clams', bait: 'Raw chicken legs, turkey backs, or mink/shad', soak: 'Pull crab rings every 15–20 min at high slack', gear: 'Crab gauge (5¾" OR male), shellfish license' },
    { id: 'tillamook-garibaldi-or', name: 'Tillamook / Garibaldi Bay', meta: 'OR · Dungeness & Cockles', bait: 'Chicken drumsticks or herring in mesh bags', soak: '15–20 min ring soaks around high-tide turn', gear: 'Weighted rings near Garibaldi channel markers' },
    { id: 'coos-bay-or', name: 'Coos Bay — Charleston Pier', meta: 'OR · Dungeness & Red Rock', bait: 'Fresh fish carcasses, squid, or chicken', soak: '15–25 min soaks; strongest bite 1h pre-high', gear: 'Heavy weighted trap for outer-bay current' },
    { id: 'puget-sound-wa', name: 'Puget Sound / Hood Canal', meta: 'WA · Dungeness & Manila Clams', bait: 'Salmon heads, mackerel, or chicken backs', soak: '45–60 min pot soak (verify WA open sub-areas)', gear: 'Rot-cord escape hatch + 6¼" WA crab gauge' },
    { id: 'long-beach-wa', name: 'Long Beach & Willapa Bay', meta: 'WA · Pacific Razor Clams', bait: 'Clam gun or narrow shovel (approved WDFW digs)', soak: 'Dig 1–2 hrs before dead low on surf-washed sand', gear: 'Headlamp (fall/winter), bucket, WDFW license' },
    { id: 'humboldt-bay-ca', name: 'Humboldt Bay & Trinidad', meta: 'CA · Dungeness & Clams', bait: 'Squid, sardines, or chicken', soak: '20 min hoop-net pulls at high slack', gear: 'CDFW crab gauge + current biotoxin check' },
    { id: 'chesapeake-annapolis-md', name: 'Chesapeake — Annapolis', meta: 'MD · Atlantic Blue Crab', bait: 'Chicken necks tied on twine or razor clams', soak: 'Handline slow pull + dip net along shallow piers', gear: '5"–5¼" hard-shell gauge; release sponge females' },
    { id: 'delaware-bay-lewes-de', name: 'Delaware Bay — Lewes', meta: 'DE · Blue Crab & Hard Clams', bait: 'Chicken necks or bunker on handlines/traps', soak: 'Work pier pilings 1h before through 1h after high', gear: 'Long-handle dip net + cooler with damp burlap' },
    { id: 'barnegat-nj', name: 'Barnegat & Atlantic City', meta: 'NJ · Blue Crab & Hard Clams', bait: 'Bunker (menhaden) or chicken legs', soak: 'Pull collapsible box traps every 10–15 min', gear: '4½" NJ point-to-point gauge + crab tongs' },
    { id: 'outer-banks-nc', name: 'Outer Banks — Pamlico', meta: 'NC · Blue Crab & Sound Clams', bait: 'Chicken necks on weighted string lines', soak: 'Shallow sound piers & marsh bulkheads at slack', gear: 'Long net, 5" NC gauge, sunscreen & bug spray' },
    { id: 'charleston-sc', name: 'Charleston / Folly Creek', meta: 'SC · Blue Crab & Oysters', bait: 'Chicken necks in basket traps or handlines', soak: 'Flooding creek edges 90 min before high slack', gear: '5" SC gauge + oyster knife/gloves in season' },
    { id: 'tybee-savannah-ga', name: 'Tybee / Savannah Marshes', meta: 'GA · Marsh Blue Crab', bait: 'Chicken backs or turkey necks', soak: 'High-slack tidal creeks & floating docks', gear: '5" GA carapace gauge + weighted drop nets' },
    { id: 'galveston-tx', name: 'Galveston & Rollover Pass', meta: 'TX · Gulf Blue Crab', bait: 'Chicken necks or shad on twine lines', soak: 'Steady slow pull on calm slack-water mornings', gear: '5" TX gauge + TPWD saltwater stamp' },
    { id: 'casco-bay-me', name: 'Casco Bay / Portland', meta: 'ME · Soft-Shell Clams & Crab', bait: 'Short-tine clam hoe on exposed mudflats', soak: 'Dig 2 hrs before dead low on open municipal flats', gear: 'Town shellfish permit + mandatory red-tide check' },
  ];

  const railList = document.getElementById('sfRailList');
  const railFilter = document.getElementById('sfFilter');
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
  const gearBait = document.getElementById('sfGearBait');
  const gearSoak = document.getElementById('sfGearSoak');
  const gearKit = document.getElementById('sfGearKit');
  const stageTitle = document.getElementById('sfStageTitle');
  const stageMeta = document.getElementById('sfStageMeta');
  const velSvg = document.getElementById('sfVelSvg');
  const slackGrid = document.getElementById('sfSlackGrid');
  const bioLink = document.getElementById('sfBioLink');
  const saveBtn = document.getElementById('sfSave');
  const icsBtn = document.getElementById('sfIcs');
  const savedWrap = document.getElementById('sfSaved');

  let activeSpot = 'newport-yaquina-or';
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

  function renderRail() {
    if (!railList) return;
    const q = String(railFilter?.value || '').trim().toLowerCase();
    railList.replaceChildren();
    ESTUARIES.filter((e) => !q || `${e.name} ${e.meta}`.toLowerCase().includes(q)).forEach((e) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-item';
      btn.setAttribute('aria-pressed', e.id === activeSpot ? 'true' : 'false');
      btn.innerHTML = `<span class="rail-name">${esc(e.name)}</span><span class="rail-meta">${esc(e.meta)}</span>`;
      btn.addEventListener('click', () => {
        activeSpot = e.id;
        renderRail();
        loadSpot();
      });
      railList.append(btn);
    });
  }

  function drawDropRing(score) {
    if (!ringSvg) return;
    ringSvg.replaceChildren();
    const s = Math.max(0, Math.min(100, Number(score) || 0));
    const r = 42;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - s / 100);
    const strokeCol = s >= 75 ? '#1d6664' : s >= 50 ? '#a44d23' : '#932e25';
    ringSvg.append(mk('circle', { cx: 56, cy: 56, r, fill: 'none', stroke: '#e5dfd3', 'stroke-width': 9 }));
    ringSvg.append(mk('circle', {
      cx: 56, cy: 56, r, fill: 'none', stroke: strokeCol, 'stroke-width': 9,
      'stroke-dasharray': circ.toFixed(1), 'stroke-dashoffset': offset.toFixed(1),
      'stroke-linecap': 'round', transform: 'rotate(-90 56 56)',
    }));
    ringSvg.append(mk('text', { x: 56, y: 55, fill: '#1a2a35', 'font-family': 'Georgia, serif', 'font-size': 26, 'font-weight': 700, 'text-anchor': 'middle' }, `${s}`));
    ringSvg.append(mk('text', { x: 56, y: 71, fill: '#505f68', 'font-size': 9, 'font-weight': 700, 'text-anchor': 'middle' }, 'OUT OF 100'));
    if (ringLbl) ringLbl.textContent = s >= 75 ? 'Prime drop window' : s >= 50 ? 'Fair conditions' : 'Strong current / cool';
  }

  function updateThermometer(data) {
    const t = data.waterTempF;
    const warm = Number(data.warmMinF) || 46;
    const prime = Number(data.primeMinF) || 54;
    if (tempLbl) tempLbl.textContent = data.tempTier || 'Estuary water temperature';
    if (tempVal) tempVal.textContent = Number.isFinite(t) ? `${t.toFixed(1)}°F` : 'Sensor offline';
    if (tempZones) tempZones.textContent = `Sluggish below ${warm}°F  ·  Active ${warm}–${prime}°F  ·  Prime ${prime}°F+`;
    if (tempPin) {
      if (!Number.isFinite(t)) tempPin.style.display = 'none';
      else {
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
    const W = 680; const H = 215; const padL = 48; const padR = 46; const padT = 18; const padB = 28;
    const hs = pts.map((p) => p.adjFt).concat([data.clamFlatFt]);
    const minH = Math.min(...hs) - 0.6;
    const maxH = Math.max(...hs) + 0.6;
    const maxVel = Math.max(...pts.map((p) => p.absRate), data.slackThreshFtHr * 2, 0.8);
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - (v - minH) / Math.max(0.5, maxH - minH)) * (H - padT - padB);
    const mapV = (v) => padT + (1 - Math.min(maxVel, v) / maxVel) * (H - padT - padB);

    velSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefb' }));
    pts.forEach((p, i) => {
      if (i === pts.length - 1) return;
      const x1 = mapX(i); const x2 = mapX(i + 1);
      if (activeMode === 'crab' && p.isSlack) {
        velSvg.append(mk('rect', { x: x1, y: padT, width: x2 - x1 + 0.8, height: H - padT - padB, fill: 'rgba(29, 102, 100, 0.16)' }));
      } else if (activeMode === 'clam' && p.clamExposed) {
        velSvg.append(mk('rect', { x: x1, y: padT, width: x2 - x1 + 0.8, height: H - padT - padB, fill: 'rgba(164, 77, 35, 0.18)' }));
      }
    });

    if (activeMode === 'clam') {
      const yClam = mapY(data.clamFlatFt);
      velSvg.append(mk('line', { x1: padL, y1: yClam, x2: W - padR, y2: yClam, stroke: '#a44d23', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
      velSvg.append(mk('text', { x: padL + 6, y: yClam - 5, fill: '#a44d23', 'font-size': 10, 'font-weight': 700 }, `Clam flats uncover below ${data.clamFlatFt} ft`));
    }

    const barW = Math.max(4, (W - padL - padR) / pts.length - 2);
    pts.forEach((p, i) => {
      const yv = mapV(p.absRate);
      const bh = Math.max(2, H - padB - yv);
      velSvg.append(mk('rect', {
        x: mapX(i) - barW / 2, y: yv, width: barW, height: bh, rx: 1.5,
        fill: p.isSlack ? 'rgba(29, 102, 100, 0.48)' : 'rgba(125, 138, 145, 0.22)',
      }));
    });

    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.adjFt).toFixed(1)}`).join(' ');
    velSvg.append(mk('path', { d, fill: 'none', stroke: '#1b3140', 'stroke-width': 2.6 }));

    velSvg.append(mk('text', { x: padL - 5, y: padT + 10, fill: '#1b3140', 'font-size': 9.5, 'text-anchor': 'end' }, `${maxH.toFixed(1)} ft`));
    velSvg.append(mk('text', { x: padL - 5, y: H - padB, fill: '#1b3140', 'font-size': 9.5, 'text-anchor': 'end' }, `${minH.toFixed(1)} ft`));
    velSvg.append(mk('text', { x: W - padR + 5, y: padT + 10, fill: '#505f68', 'font-size': 9.5 }, `${maxVel.toFixed(1)}`));
    velSvg.append(mk('text', { x: W - padR + 5, y: padT + 22, fill: '#505f68', 'font-size': 8.5 }, 'ft/hr'));

    for (let i = 0; i < pts.length; i += 8) {
      velSvg.append(mk('text', { x: mapX(i), y: H - 8, fill: '#505f68', 'font-size': 10, 'text-anchor': 'middle' }, `${pts[i].date.slice(5)} ${fmtHour(pts[i].hour).replace(':00 ', '')}`));
    }

    if (stageTitle) {
      stageTitle.textContent = activeMode === 'crab'
        ? `48-Hour Tide & Calm Slack-Water Bands — ${data.name}`
        : `48-Hour Daylight Clam-Flat Exposure — ${data.name}`;
    }
    if (stageMeta) {
      stageMeta.textContent = activeMode === 'crab'
        ? `Teal bands mark calm slack water (current change under ${data.slackThreshFtHr} ft/hr) · Now ${Math.abs(data.currentRateFtHr).toFixed(2)} ft/hr`
        : `Warm copper bands mark daylight clam flats uncovered below ${data.clamFlatFt} ft`;
    }
  }

  function renderSlackCards(data) {
    if (!slackGrid) return;
    slackGrid.replaceChildren();
    (data.slackWindows || []).forEach((w) => {
      const isHi = w.type === 'H';
      const match = (activeMode === 'crab' && isHi) || (activeMode === 'clam' && !isHi);
      const card = document.createElement('div');
      card.className = `slack-card ${isHi ? 'hi' : 'lo'}${match ? ' match' : ''}`;
      card.innerHTML = `<div class="sk-date">${esc(w.date)} · Turn at ${esc(w.peakTime)} (${Number(w.adjFt).toFixed(1)} ft)</div><div class="sk-win">${esc(w.window)}</div><div class="sk-kind">${esc(w.kind)}</div>`;
      slackGrid.append(card);
    });
  }

  function renderModeView() {
    if (!lastData) return;
    const data = lastData;
    const meta = ESTUARIES.find((e) => e.id === activeSpot) || ESTUARIES[0];
    if (gearBait) gearBait.textContent = meta.bait;
    if (gearSoak) gearSoak.textContent = meta.soak;
    if (gearKit) gearKit.textContent = meta.gear;

    drawDropRing(data.dropScore);
    updateThermometer(data);
    drawVelocityChart(data);
    renderSlackCards(data);

    const clamCount = (data.curve || []).filter((p) => p.clamExposed).length;
    if (verdictEl) verdictEl.setAttribute('data-status', data.status || 'GO');
    if (badgeEl) badgeEl.textContent = activeMode === 'crab' ? `Crabbing outlook: ${data.status === 'GO' ? 'Good' : 'Caution'}` : clamCount > 0 ? 'Clam flats uncover in daylight' : 'Flats stay covered next 48h';
    if (headlineEl) {
      headlineEl.textContent = activeMode === 'crab'
        ? data.headline
        : clamCount > 0
          ? `${clamCount} daylight hours expose the clam flats over the next 48 hours (below ${data.clamFlatFt} ft).`
          : `Clam flats stay underwater during daylight over the next 48 hours — focus on high-slack crabbing instead.`;
    }
    if (subEl) subEl.textContent = `Target: ${data.target} · Daylight ${data.sunrise} to ${data.sunset} · Live water surge ${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt} ft vs. paper chart.`;
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const saved = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    if (!saved.length) {
      const s = document.createElement('span');
      s.style.cssText = 'font-size:0.83rem;color:#505f68;';
      s.textContent = 'Save your home estuary to compare water temperature on your next trip (stored on this device only).';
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
      if (stampEl) stampEl.textContent = `NOAA #${data.station} · ${data.observedAt || 'Live'}`;
      if (bioLink && data.biotoxinUrl) bioLink.href = data.biotoxinUrl;
      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, activeSpot, data.waterTempF ?? data.dropScore, data.waterTempF !== null ? '°F water' : 'pts');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; }
        else deltaEl.hidden = true;
      }
      renderModeView();
    } catch (err) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = `The live NOAA estuary station did not respond (${err.message}). Estuary water-temperature targets and state closure portals remain below.`;
      }
    }
  }

  railFilter?.addEventListener('input', renderRail);
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.sfMode || 'crab';
      modeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      renderModeView();
    });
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

  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && ESTUARIES.some((e) => e.id === urlSpot)) activeSpot = urlSpot;
  renderRail();
  renderSaved();
  loadSpot();
})();
