(() => {
  'use strict';

  const DOMAIN = 'wildfire';
  const PARKS = [
    { id: 'yosemite-ca', name: 'Yosemite Valley', meta: 'High Sierra, CA' },
    { id: 'lake-tahoe-ca', name: 'Lake Tahoe Basin', meta: 'CA / NV' },
    { id: 'yellowstone-wy', name: 'Yellowstone National Park', meta: 'WY / MT' },
    { id: 'glacier-mt', name: 'Glacier National Park', meta: 'West Glacier, MT' },
    { id: 'olympic-wa', name: 'Olympic National Park', meta: 'Port Angeles, WA' },
    { id: 'crater-lake-or', name: 'Crater Lake National Park', meta: 'Southern Cascades, OR' },
    { id: 'bend-sisters-or', name: 'Bend & Three Sisters', meta: 'Central Oregon' },
    { id: 'rocky-mountain-co', name: 'Rocky Mountain NP', meta: 'Estes Park, CO' },
    { id: 'zion-ut', name: 'Zion National Park', meta: 'Springdale, UT' },
    { id: 'grand-canyon-az', name: 'Grand Canyon South Rim', meta: 'Northern AZ' },
    { id: 'sequoia-ca', name: 'Sequoia & Kings Canyon', meta: 'Southern Sierra, CA' },
    { id: 'big-sur-ca', name: 'Big Sur & Los Padres', meta: 'Central Coast, CA' },
    { id: 'smokies-tn-nc', name: 'Great Smoky Mountains', meta: 'TN / NC' },
    { id: 'acadia-me', name: 'Acadia National Park', meta: 'Bar Harbor, ME' },
    { id: 'adirondacks-ny', name: 'Adirondack High Peaks', meta: 'Lake Placid, NY' },
    { id: 'boundary-waters-mn', name: 'Boundary Waters Canoe Area', meta: 'Ely, MN' },
  ];

  const railList = document.getElementById('wfRailList');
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
  const feelVis = document.getElementById('wfFeelVis');
  const feelPlan = document.getElementById('wfFeelPlan');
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

  let activePark = 'yosemite-ca';
  let activeExert = 'strenuous';
  let lastData = null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mk = (tag, attrs = {}, text = null) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== null) el.textContent = String(text);
    return el;
  };
  const aqiColor = (v) => (v <= 50 ? '#28643c' : v <= 100 ? '#c48324' : v <= 150 ? '#c95c24' : '#962c22');

  function renderRail() {
    if (!railList) return;
    railList.replaceChildren();
    PARKS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-item';
      btn.setAttribute('aria-pressed', p.id === activePark ? 'true' : 'false');
      btn.innerHTML = `<span class="rail-name">${esc(p.name)}</span><span class="rail-meta">${esc(p.meta)}</span>`;
      btn.addEventListener('click', () => {
        activePark = p.id;
        if (zipInput) zipInput.value = '';
        renderRail();
        loadPoint({ parkId: p.id });
      });
      railList.append(btn);
    });
  }

  function drawPolarRadar(data) {
    if (!radarSvg) return;
    radarSvg.replaceChildren();
    const W = 320; const H = 250; const cx = 160; const cy = 126; const maxR = 98;
    radarSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefb' }));
    [
      { mi: 150, r: maxR, col: '#cbd2c9' },
      { mi: 75, r: maxR * 0.56, col: '#cbd2c9' },
      { mi: 25, r: maxR * 0.24, col: '#a63f1e' },
    ].forEach((ring) => {
      radarSvg.append(mk('circle', { cx, cy, r: ring.r, fill: ring.mi === 25 ? 'rgba(166,63,30,0.06)' : 'none', stroke: ring.col, 'stroke-width': ring.mi === 25 ? 1.4 : 1, 'stroke-dasharray': ring.mi === 25 ? '4 3' : '' }));
      radarSvg.append(mk('text', { x: cx + 4, y: cy - ring.r + 11, fill: ring.mi === 25 ? '#a63f1e' : '#5e6b63', 'font-size': 9, 'font-weight': 700 }, `${ring.mi} mi`));
    });
    radarSvg.append(mk('line', { x1: cx - maxR, y1: cy, x2: cx + maxR, y2: cy, stroke: '#e2e6df', 'stroke-width': 1 }));
    radarSvg.append(mk('line', { x1: cx, y1: cy - maxR, x2: cx, y2: cy + maxR, stroke: '#e2e6df', 'stroke-width': 1 }));
    radarSvg.append(mk('text', { x: cx, y: cy - maxR - 7, fill: '#1b3427', 'font-family': 'Georgia, serif', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, 'N'));
    radarSvg.append(mk('text', { x: cx, y: cy + maxR + 14, fill: '#1b3427', 'font-family': 'Georgia, serif', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, 'S'));
    radarSvg.append(mk('text', { x: cx + maxR + 10, y: cy + 4, fill: '#1b3427', 'font-family': 'Georgia, serif', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, 'E'));
    radarSvg.append(mk('text', { x: cx - maxR - 10, y: cy + 4, fill: '#1b3427', 'font-family': 'Georgia, serif', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }, 'W'));

    radarSvg.append(mk('circle', { cx, cy, r: 5, fill: '#1b3427', stroke: '#fffefb', 'stroke-width': 2 }));

    const fires = data.nearbyFires || [];
    if (radarMeta) radarMeta.textContent = `${fires.length} active NIFC fire${fires.length === 1 ? '' : 's'} within 150 mi`;
    if (!fires.length) {
      if (radarTip) radarTip.textContent = 'No active NIFC wildfire incidents (>= 10 acres) reported within 150 miles.';
      return;
    }

    fires.forEach((f, idx) => {
      const norm = Math.min(1, Math.pow(f.distMi / 150, 0.72));
      const rad = Math.max(10, norm * maxR);
      const deg = Number.isFinite(f.bearingDeg) ? f.bearingDeg : idx * 45;
      const theta = ((deg - 90) * Math.PI) / 180;
      const fx = cx + rad * Math.cos(theta);
      const fy = cy + rad * Math.sin(theta);
      const dotR = Math.max(4.5, Math.min(11, 3.5 + Math.log10(Math.max(10, f.acres)) * 1.8));
      const col = f.distMi <= 25 ? '#962c22' : f.distMi <= 75 ? '#a63f1e' : '#c48324';

      const g = mk('g', { style: 'cursor:pointer' });
      g.append(mk('circle', { cx: fx.toFixed(1), cy: fy.toFixed(1), r: (dotR + 3).toFixed(1), fill: col, 'fill-opacity': 0.22 }));
      g.append(mk('circle', { cx: fx.toFixed(1), cy: fy.toFixed(1), r: dotR.toFixed(1), fill: col, stroke: '#fffefb', 'stroke-width': 1.3 }));
      const desc = `${f.name} (${f.state}) — ${f.distMi} mi ${f.bearing} · ${f.acres.toLocaleString()} acres · ${f.containedPct !== null ? `${f.containedPct}% contained` : 'containment pending'}`;
      g.append(mk('title', {}, desc));
      g.addEventListener('click', () => { if (radarTip) radarTip.textContent = desc; });
      g.addEventListener('mouseenter', () => { if (radarTip) radarTip.textContent = desc; });
      radarSvg.append(g);
    });
    const nearest = fires[0];
    if (radarTip) radarTip.textContent = `Closest active fire: ${nearest.name} (${nearest.distMi} mi ${nearest.bearing}, ${nearest.acres.toLocaleString()} acres). Tap any marker for details.`;
  }

  function drawAqiChart(data) {
    if (!aqiSvg || !data?.hourly?.length) return;
    aqiSvg.replaceChildren();
    const pts = data.hourly.slice(0, 36);
    const W = 480; const H = 250; const padL = 40; const padR = 12; const padT = 18; const padB = 30;
    const maxA = Math.max(120, ...pts.map((p) => p.usAqi));
    const mapY = (v) => padT + (1 - Math.min(maxA, v) / maxA) * (H - padT - padB);
    const barW = Math.max(6, (W - padL - padR) / pts.length - 3);

    aqiSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fffefb' }));
    [50, 100, 150].filter((t) => t <= maxA).forEach((t) => {
      const yt = mapY(t);
      aqiSvg.append(mk('line', { x1: padL, y1: yt, x2: W - padR, y2: yt, stroke: '#e1e5de', 'stroke-width': 1, 'stroke-dasharray': '3 3' }));
      aqiSvg.append(mk('text', { x: padL - 5, y: yt + 3, fill: '#4b5851', 'font-size': 9.5, 'text-anchor': 'end' }, `${t}`));
    });

    const cleanStart = data.cleanWindow?.start;
    const cleanEnd = data.cleanWindow?.end;

    pts.forEach((p, i) => {
      const x = padL + i * ((W - padL - padR) / pts.length);
      const y = mapY(p.usAqi);
      const bh = Math.max(3, H - padB - y);
      const inClean = cleanStart && cleanEnd && p.t >= cleanStart && p.t <= cleanEnd;
      if (inClean) {
        aqiSvg.append(mk('rect', { x: x - 1, y: padT, width: barW + 3, height: H - padT - padB, fill: 'rgba(40, 100, 60, 0.14)' }));
      }
      aqiSvg.append(mk('rect', {
        x, y, width: barW, height: bh, rx: 2,
        fill: aqiColor(p.usAqi), stroke: inClean ? '#1b3427' : 'none', 'stroke-width': inClean ? 1.2 : 0,
      }));
      if (i % 6 === 0) {
        aqiSvg.append(mk('text', { x: x + barW / 2, y: H - 9, fill: '#4b5851', 'font-size': 9.5, 'text-anchor': 'middle' }, String(p.t).slice(11, 16)));
      }
    });
    if (aqiMeta) aqiMeta.textContent = `48h Peak: US AQI ${data.maxAqi48} (PM2.5 ${data.maxPm48} µg/m³)`;
  }

  function renderExertionVerdict() {
    if (!lastData) return;
    const data = lastData;
    const call = data.exertionCalls?.[activeExert] || data.status || 'GO';
    const labels = {
      strenuous: 'Strenuous Uphill Hike',
      moderate: 'Camp & Scenic Walk',
      sensitive: 'Kids / Asthma / Sensitive',
    };
    if (verdictEl) verdictEl.setAttribute('data-status', call);
    if (badgeEl) badgeEl.textContent = `${call === 'GO' ? 'Clear' : call === 'CAUTION' ? 'Caution' : 'Avoid'} · ${labels[activeExert]}`;
    if (headlineEl) headlineEl.textContent = data.headline || '';
    if (subEl) subEl.textContent = `${data.label} · US AQI ${data.currentAqi} · Fine smoke (PM2.5) ${data.currentPm25} µg/m³ · Ozone ${data.currentOzone ?? '—'} µg/m³.`;

    if (feelVis) {
      const pm = Number(data.currentPm25) || 0;
      feelVis.textContent = pm <= 9
        ? 'Crisp views past 15+ miles; clean mountain air with no noticeable smoke smell.'
        : pm <= 35
          ? 'Light distant ridge haze (~8–12 mi visibility); fine for most people, watch wind shifts.'
          : pm <= 55
            ? 'Noticeable smoky haze (~4–7 mi visibility); sensitive lungs will feel irritation on steep climbs.'
            : 'Heavy smoke (<3 mi visibility); distinct campfire odor — skip uphill cardio and protect lungs.';
    }
    if (feelPlan) {
      feelPlan.textContent = call === 'GO'
        ? 'Normal trail plans look solid. Carry water and recheck if wind shifts from any nearby fire.'
        : call === 'CAUTION'
          ? `Aim for the cleanest 3-hour window (${String(data.cleanWindow?.start || '').slice(11, 16)}–${String(data.cleanWindow?.end || '').slice(11, 16)}) and keep elevation gain moderate.`
          : 'Postpone exposed summit hikes, keep cabin/car recirculate on, and check NPS / AirNow for cleaner basins.';
    }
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
      tr.innerHTML = `<td><strong>${esc(f.name)}</strong></td><td>${esc(f.state)}</td><td>${f.distMi} mi ${esc(f.bearing)}</td><td>${f.acres.toLocaleString()} ac</td><td>${f.containedPct !== null ? `${f.containedPct}%` : 'Pending'}</td>`;
      fireBody.append(tr);
    });
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const saved = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    if (!saved.length) {
      const s = document.createElement('span');
      s.style.cssText = 'font-size:0.83rem;color:#4b5851;';
      s.textContent = 'Save a park or ZIP to compare air quality changes next time you check (stored on this device only).';
      savedWrap.append(s);
      return;
    }
    saved.forEach((item) => {
      const chip = document.createElement('span');
      chip.className = 'saved-chip';
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = item.label;
      go.addEventListener('click', () => {
        if (item.lat && item.lon) { activePark = ''; renderRail(); loadPoint({ lat: item.lat, lon: item.lon, label: item.label }); }
        else { activePark = item.id; renderRail(); loadPoint({ parkId: item.id }); }
      });
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.setAttribute('aria-label', `Forget ${item.label}`);
      rm.textContent = '×';
      rm.addEventListener('click', () => {
        window.FieldStateKit.writeSaved(DOMAIN, saved.filter((x) => x.label !== item.label));
        renderSaved();
      });
      chip.append(go, rm);
      savedWrap.append(chip);
    });
  }

  async function loadPoint({ parkId, lat, lon, label } = {}) {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    const qs = lat && lon
      ? `domain=${DOMAIN}&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&label=${encodeURIComponent(label || 'Custom ZIP')}`
      : `domain=${DOMAIN}&id=${encodeURIComponent(parkId || activePark || 'yosemite-ca')}`;
    try {
      const resp = await fetch(`/api/fieldstate-live?${qs}`, { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;

      if (alertEl) {
        if (data.alerts?.length) {
          alertEl.hidden = false;
          alertEl.textContent = `Active National Weather Service alert: ${data.alerts.map((a) => a.event).join(' · ')}`;
        } else alertEl.hidden = true;
      }
      if (stampEl) stampEl.textContent = 'NIFC Active Fires + Open-Meteo AQI';
      if (kpiAqi) kpiAqi.textContent = `${data.currentAqi}`;
      if (kpiPm) kpiPm.textContent = `${data.currentPm25} µg/m³`;
      if (kpiFires) kpiFires.textContent = `${data.nearbyFireCount}`;
      if (cleanVal && data.cleanWindow) {
        cleanVal.textContent = `${String(data.cleanWindow.start).slice(5, 16).replace('T', ' ')} – ${String(data.cleanWindow.end).slice(11, 16)}`;
      }
      if (cleanMeta && data.cleanWindow) {
        cleanMeta.textContent = `Lowest 3-hour average: US AQI ${data.cleanWindow.avgAqi} (shaded green on chart)`;
      }

      if (deltaEl && window.FieldStateKit) {
        const keyId = parkId || data.label;
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, keyId, data.currentAqi, 'US AQI');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; }
        else deltaEl.hidden = true;
      }

      renderExertionVerdict();
      drawPolarRadar(data);
      drawAqiChart(data);
      renderFiresTable(data);
      if (authLink && data.npsUrl) authLink.href = data.npsUrl;
    } catch (err) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = `The live wildfire/AQI stream did not respond (${err.message}). EPA trail exertion bands remain below.`;
      }
    }
  }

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
      if (errEl) { errEl.hidden = false; errEl.textContent = 'Enter a 5-digit U.S. ZIP code (for example, 95389 or 97701).'; }
      return;
    }
    try {
      const r = await fetch(`https://api.zippopotam.us/us/${z}`);
      if (!r.ok) throw new Error(`ZIP ${z} not found`);
      const j = await r.json();
      const pl = j.places?.[0];
      if (!pl) throw new Error(`ZIP ${z} not found`);
      activePark = '';
      renderRail();
      loadPoint({ lat: Number(pl.latitude), lon: Number(pl.longitude), label: `${pl['place name']}, ${pl['state abbreviation']} (${z})` });
    } catch (err) {
      if (errEl) { errEl.hidden = false; errEl.textContent = `ZIP lookup failed (${err.message}). Try picking a park on the left.`; }
    }
  });
  zipInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); zipBtn?.click(); } });

  saveBtn?.addEventListener('click', () => {
    if (!lastData || !window.FieldStateKit) return;
    const item = { id: activePark || lastData.label, label: lastData.label, lat: lastData.lat, lon: lastData.lon };
    const cur = window.FieldStateKit.readSaved(DOMAIN).filter((x) => x.label !== item.label);
    cur.unshift(item);
    window.FieldStateKit.writeSaved(DOMAIN, cur.slice(0, 6));
    renderSaved();
  });
  icsBtn?.addEventListener('click', () => {
    if (!lastData || !window.FieldStateKit) return;
    const startDate = lastData.cleanWindow?.start ? new Date(lastData.cleanWindow.start) : new Date(Date.now() + 3600000);
    window.FieldStateKit.downloadIcs({
      title: `Cleanest Trail Window: ${lastData.label}`,
      description: `Forecast lowest 3-hour smoke window (avg US AQI ${lastData.cleanWindow?.avgAqi ?? lastData.currentAqi}). Active NIFC fires <= 150 mi: ${lastData.nearbyFireCount}.`,
      location: lastData.label,
      startDate,
      durationMinutes: 180,
      filename: 'wildfire-clean-window.ics',
    });
  });

  renderRail();
  renderSaved();
  loadPoint({ parkId: activePark });
})();
