(() => {
  'use strict';

  const DOMAIN = 'wildfire';
  const selPark = document.getElementById('wfPark');
  const zipInput = document.getElementById('wfZip');
  const zipBtn = document.getElementById('wfZipBtn');
  const exertBtns = [...document.querySelectorAll('[data-wf-exert]')];
  const alertEl = document.getElementById('wfAlert');
  const errEl = document.getElementById('wfErr');
  const verdictEl = document.getElementById('wfVerdict');
  const badgeEl = document.getElementById('wfBadge');
  const stampEl = document.getElementById('wfStamp');
  const headlineEl = document.getElementById('wfHeadline');
  const subEl = document.getElementById('wfSub');
  const deltaEl = document.getElementById('wfDelta');
  const cleanVal = document.getElementById('wfCleanVal');
  const cleanMeta = document.getElementById('wfCleanMeta');
  const kpiAqi = document.getElementById('wfKpiAqi');
  const kpiPm = document.getElementById('wfKpiPm');
  const kpiFires = document.getElementById('wfKpiFires');
  const radarSvg = document.getElementById('wfRadarSvg');
  const radarMeta = document.getElementById('wfRadarMeta');
  const radarTip = document.getElementById('wfRadarTip');
  const aqiSvg = document.getElementById('wfAqiSvg');
  const aqiMeta = document.getElementById('wfAqiMeta');
  const fireBody = document.getElementById('wfFireBody');
  const authLink = document.getElementById('wfAuthLink');
  const saveBtn = document.getElementById('wfSave');
  const icsBtn = document.getElementById('wfIcs');
  const savedWrap = document.getElementById('wfSaved');

  let activeExert = 'strenuous';
  let lastData = null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mk = (tag, attrs = {}, text = null) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== null) el.textContent = String(text);
    return el;
  };
  const aqiColor = (v) => (v <= 50 ? '#22c55e' : v <= 100 ? '#eab308' : v <= 150 ? '#f97316' : '#ef4444');

  function drawPolarRadar(data) {
    if (!radarSvg) return;
    radarSvg.replaceChildren();
    const W = 320; const H = 260; const cx = 160; const cy = 132; const maxR = 104;
    // Concentric range rings: 25 mi, 75 mi, 150 mi
    [
      { mi: 150, r: maxR, col: '#2b4739' },
      { mi: 75, r: maxR * 0.56, col: '#2b4739' },
      { mi: 25, r: maxR * 0.24, col: '#ea580c' },
    ].forEach((ring) => {
      radarSvg.append(mk('circle', { cx, cy, r: ring.r, fill: 'none', stroke: ring.col, 'stroke-width': ring.mi === 25 ? 1.5 : 1, 'stroke-dasharray': ring.mi === 25 ? '4 3' : '' }));
      radarSvg.append(mk('text', { x: cx + 4, y: cy - ring.r + 11, fill: ring.mi === 25 ? '#fdba74' : '#64748b', 'font-size': 9, 'font-weight': 700 }, `${ring.mi} mi`));
    });
    // Crosshairs & Cardinal points
    radarSvg.append(mk('line', { x1: cx - maxR, y1: cy, x2: cx + maxR, y2: cy, stroke: '#1f352a', 'stroke-width': 1 }));
    radarSvg.append(mk('line', { x1: cx, y1: cy - maxR, x2: cx, y2: cy + maxR, stroke: '#1f352a', 'stroke-width': 1 }));
    radarSvg.append(mk('text', { x: cx, y: cy - maxR - 7, fill: '#86efac', 'font-size': 10.5, 'font-weight': 800, 'text-anchor': 'middle' }, 'N'));
    radarSvg.append(mk('text', { x: cx, y: cy + maxR + 15, fill: '#86efac', 'font-size': 10.5, 'font-weight': 800, 'text-anchor': 'middle' }, 'S'));
    radarSvg.append(mk('text', { x: cx + maxR + 10, y: cy + 4, fill: '#86efac', 'font-size': 10.5, 'font-weight': 800, 'text-anchor': 'middle' }, 'E'));
    radarSvg.append(mk('text', { x: cx - maxR - 10, y: cy + 4, fill: '#86efac', 'font-size': 10.5, 'font-weight': 800, 'text-anchor': 'middle' }, 'W'));

    // Trailhead center beacon
    radarSvg.append(mk('circle', { cx, cy, r: 5, fill: '#38bdf8', stroke: '#fff', 'stroke-width': 2 }));

    const fires = data.nearbyFires || [];
    if (radarMeta) radarMeta.textContent = `${fires.length} active NIFC fire${fires.length === 1 ? '' : 's'} <= 150 mi`;
    if (!fires.length) {
      if (radarTip) radarTip.textContent = 'Radar clear: 0 active NIFC wildfire incidents (>= 10 ac) within 150 miles.';
      return;
    }

    fires.forEach((f, idx) => {
      // Nonlinear radius mapping so 0..25 mi gets good separation
      const norm = Math.min(1, Math.pow(f.distMi / 150, 0.72));
      const rad = Math.max(10, norm * maxR);
      const deg = Number.isFinite(f.bearingDeg) ? f.bearingDeg : idx * 45;
      const theta = ((deg - 90) * Math.PI) / 180;
      const fx = cx + rad * Math.cos(theta);
      const fy = cy + rad * Math.sin(theta);
      const dotR = Math.max(4.5, Math.min(11, 3.5 + Math.log10(Math.max(10, f.acres)) * 1.8));
      const col = f.distMi <= 25 ? '#ef4444' : f.distMi <= 75 ? '#f97316' : '#fbbf24';

      const g = mk('g', { style: 'cursor:pointer' });
      g.append(mk('circle', { cx: fx.toFixed(1), cy: fy.toFixed(1), r: (dotR + 3).toFixed(1), fill: col, 'fill-opacity': 0.28 }));
      g.append(mk('circle', { cx: fx.toFixed(1), cy: fy.toFixed(1), r: dotR.toFixed(1), fill: col, stroke: '#fff', 'stroke-width': 1.2 }));
      const desc = `${f.name} (${f.state}) — ${f.distMi} mi ${f.bearing} · ${f.acres.toLocaleString()} ac · ${f.containedPct !== null ? `${f.containedPct}% contained` : 'containment N/A'}`;
      g.append(mk('title', {}, desc));
      g.addEventListener('click', () => { if (radarTip) radarTip.textContent = desc; });
      g.addEventListener('mouseenter', () => { if (radarTip) radarTip.textContent = desc; });
      radarSvg.append(g);
    });
    const nearest = fires[0];
    if (radarTip) {
      radarTip.textContent = `Nearest: ${nearest.name} — ${nearest.distMi} mi ${nearest.bearing} (${nearest.acres.toLocaleString()} ac). Click any blip to inspect.`;
    }
  }

  function drawAqiChart(data) {
    if (!aqiSvg || !data?.hourly?.length) return;
    aqiSvg.replaceChildren();
    const pts = data.hourly.slice(0, 36);
    const W = 500; const H = 260; const padL = 40; const padR = 12; const padT = 18; const padB = 30;
    const maxA = Math.max(120, ...pts.map((p) => p.usAqi));
    const mapY = (v) => padT + (1 - Math.min(maxA, v) / maxA) * (H - padT - padB);
    const barW = Math.max(6, (W - padL - padR) / pts.length - 3);

    // Threshold reference guides (AQI 50 & 100)
    [50, 100, 150].filter((t) => t <= maxA).forEach((t) => {
      const yt = mapY(t);
      aqiSvg.append(mk('line', { x1: padL, y1: yt, x2: W - padR, y2: yt, stroke: '#1f352a', 'stroke-width': 1, 'stroke-dasharray': '3 3' }));
      aqiSvg.append(mk('text', { x: padL - 5, y: yt + 3, fill: '#94a3b8', 'font-size': 9.5, 'text-anchor': 'end' }, `${t}`));
    });

    const cleanStart = data.cleanWindow?.start;
    const cleanEnd = data.cleanWindow?.end;

    pts.forEach((p, i) => {
      const x = padL + i * ((W - padL - padR) / pts.length);
      const y = mapY(p.usAqi);
      const bh = Math.max(3, H - padB - y);
      const inClean = cleanStart && cleanEnd && p.t >= cleanStart && p.t <= cleanEnd;
      if (inClean) {
        aqiSvg.append(mk('rect', { x: x - 1, y: padT, width: barW + 3, height: H - padT - padB, fill: 'rgba(34, 197, 94, 0.14)' }));
      }
      aqiSvg.append(mk('rect', {
        x, y, width: barW, height: bh, rx: 2,
        fill: aqiColor(p.usAqi), stroke: inClean ? '#86efac' : 'none', 'stroke-width': inClean ? 1.5 : 0,
      }));
      if (i % 6 === 0) {
        aqiSvg.append(mk('text', { x: x + barW / 2, y: H - 9, fill: '#94a3b8', 'font-size': 9.5, 'text-anchor': 'middle' }, String(p.t).slice(11, 16)));
      }
    });
    if (aqiMeta) aqiMeta.textContent = `48h Peak: AQI ${data.maxAqi48} (PM2.5 ${data.maxPm48} µg/m³)`;
  }

  function renderExertionVerdict() {
    if (!lastData) return;
    const data = lastData;
    const call = data.exertionCalls?.[activeExert] || data.status || 'GO';
    const labels = {
      strenuous: 'Strenuous Uphill Hike',
      moderate: 'Moderate Camp / Scenic Walk',
      sensitive: 'Kids / Asthma / Sensitive Group',
    };
    if (verdictEl) verdictEl.setAttribute('data-status', call);
    if (badgeEl) badgeEl.textContent = `${call} · ${labels[activeExert]}`;
    if (headlineEl) headlineEl.textContent = data.headline || '';
    if (subEl) subEl.textContent = `${data.label} · US AQI ${data.currentAqi} (${data.tier}) · PM2.5 ${data.currentPm25} µg/m³ · Ozone ${data.currentOzone ?? '—'} µg/m³`;
  }

  function renderFiresTable(data) {
    if (!fireBody) return;
    fireBody.replaceChildren();
    const list = data.nearbyFires || [];
    if (!list.length) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="5">No active NIFC wildfires (>= 10 acres) reported within 150 miles right now.</td>`;
      fireBody.append(tr);
      return;
    }
    list.forEach((f) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td><strong>${esc(f.name)}</strong></td><td>${esc(f.state)}</td><td>${f.distMi} mi ${esc(f.bearing)}</td><td>${f.acres.toLocaleString()} ac</td><td>${f.containedPct !== null ? `${f.containedPct}%` : 'N/A'}</td>`;
      fireBody.append(tr);
    });
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const saved = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    saved.forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wf-chip';
      b.textContent = `★ ${item.label}`;
      b.addEventListener('click', () => {
        if (item.lat && item.lon) loadPoint({ lat: item.lat, lon: item.lon, label: item.label });
        else if (selPark) { selPark.value = item.id; loadPoint({ parkId: item.id }); }
      });
      savedWrap.append(b);
    });
  }

  async function loadPoint({ parkId, lat, lon, label } = {}) {
    if (errEl) errEl.style.display = 'none';
    const qs = lat && lon
      ? `domain=${DOMAIN}&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&label=${encodeURIComponent(label || 'Custom ZIP')}`
      : `domain=${DOMAIN}&id=${encodeURIComponent(parkId || selPark?.value || 'yosemite-ca')}`;
    try {
      const resp = await fetch(`/api/fieldstate-live?${qs}`, { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;

      if (alertEl) {
        if (data.alerts?.length) {
          alertEl.textContent = `LIVE NWS FIRE / AIR ALERT: ${data.alerts.map((a) => a.event).join(' · ')}`;
          alertEl.style.display = 'block';
        } else {
          alertEl.style.display = 'none';
        }
      }
      if (stampEl) stampEl.textContent = `NIFC WFIGS + Open-Meteo AQI · Live`;
      if (kpiAqi) kpiAqi.textContent = `${data.currentAqi}`;
      if (kpiPm) kpiPm.textContent = `${data.currentPm25} µg/m³`;
      if (kpiFires) kpiFires.textContent = `${data.nearbyFireCount}`;
      if (cleanVal && data.cleanWindow) {
        cleanVal.textContent = `${String(data.cleanWindow.start).slice(5, 16).replace('T', ' ')} – ${String(data.cleanWindow.end).slice(11, 16)}`;
      }
      if (cleanMeta && data.cleanWindow) {
        cleanMeta.textContent = `Lowest 3-hour average: US AQI ${data.cleanWindow.avgAqi} (highlighted in green on chart)`;
      }

      if (deltaEl && window.FieldStateKit) {
        const keyId = parkId || data.label;
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, keyId, data.currentAqi, 'US AQI');
        if (d) { deltaEl.textContent = d.text; deltaEl.style.display = 'inline-block'; }
        else deltaEl.style.display = 'none';
      }

      renderExertionVerdict();
      drawPolarRadar(data);
      drawAqiChart(data);
      renderFiresTable(data);
      if (authLink && data.npsUrl) authLink.href = data.npsUrl;
    } catch (err) {
      if (errEl) {
        errEl.textContent = `Live smoke/NIFC feed temporarily unreachable (${err.message}). Official NPS park condition links remain below.`;
        errEl.style.display = 'block';
      }
    }
  }

  selPark?.addEventListener('change', () => loadPoint({ parkId: selPark.value }));
  exertBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeExert = btn.dataset.wfExert || 'strenuous';
      exertBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      renderExertionVerdict();
    });
  });
  zipBtn?.addEventListener('click', async () => {
    const z = String(zipInput?.value || '').trim();
    if (!/^\d{5}$/.test(z)) {
      if (errEl) { errEl.textContent = 'Enter a valid 5-digit US ZIP code (e.g., 95389 or 97701).'; errEl.style.display = 'block'; }
      return;
    }
    try {
      const r = await fetch(`https://api.zippopotam.us/us/${z}`);
      if (!r.ok) throw new Error(`ZIP ${z} not found`);
      const j = await r.json();
      const pl = j.places?.[0];
      if (!pl) throw new Error(`ZIP ${z} not found`);
      loadPoint({ lat: Number(pl.latitude), lon: Number(pl.longitude), label: `${pl['place name']}, ${pl['state abbreviation']} (${z})` });
    } catch (err) {
      if (errEl) { errEl.textContent = `ZIP lookup failed (${err.message}). Try a National Park preset.`; errEl.style.display = 'block'; }
    }
  });
  zipInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); zipBtn?.click(); } });

  saveBtn?.addEventListener('click', () => {
    if (!lastData || !window.FieldStateKit) return;
    const item = { id: selPark?.value || lastData.label, label: lastData.label, lat: lastData.lat, lon: lastData.lon };
    const cur = window.FieldStateKit.readSaved(DOMAIN).filter((x) => x.label !== item.label);
    cur.unshift(item);
    window.FieldStateKit.writeSaved(DOMAIN, cur.slice(0, 8));
    renderSaved();
  });
  icsBtn?.addEventListener('click', () => {
    if (!lastData || !window.FieldStateKit) return;
    const startDate = lastData.cleanWindow?.start ? new Date(lastData.cleanWindow.start) : new Date(Date.now() + 3600000);
    window.FieldStateKit.downloadIcs({
      title: `Cleanest Trail Window: ${lastData.label}`,
      description: `Forecast lowest 3-hour smoke window (avg US AQI ${lastData.cleanWindow?.avgAqi ?? lastData.currentAqi}). Current NIFC fires <= 150 mi: ${lastData.nearbyFireCount}.`,
      location: lastData.label,
      startDate,
      durationMinutes: 180,
      filename: 'wildfire-clean-window.ics',
    });
  });

  renderSaved();
  loadPoint({ parkId: selPark?.value || 'yosemite-ca' });
})();
