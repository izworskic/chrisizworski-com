(() => {
  'use strict';

  const root = document.querySelector('[data-fieldstate-domain]');
  if (!root) return;

  const domain = root.getAttribute('data-fieldstate-domain');
  const storageKey = `ciz:fieldstate:${domain}:v1`;

  const selSpot = document.getElementById('fsSpot');
  const draftBtns = [...document.querySelectorAll('[data-fs-opt]')];
  const zipIn = document.getElementById('fsZip');
  const zipBtn = document.getElementById('fsZipBtn');
  const milesIn = document.getElementById('fsMiles');
  const launchSel = document.getElementById('fsLaunch');

  const verdictEl = document.getElementById('fsVerdict');
  const badgeEl = document.getElementById('fsBadge');
  const updatedEl = document.getElementById('fsUpdated');
  const headlineEl = document.getElementById('fsHeadline');
  const subEl = document.getElementById('fsSub');
  const errEl = document.getElementById('fsError');
  const kpisEl = document.getElementById('fsKpis');
  const chartTitleEl = document.getElementById('fsChartTitle');
  const chartMetaEl = document.getElementById('fsChartMeta');
  const svgEl = document.getElementById('fsSvg');
  const detailEl = document.getElementById('fsDetail');
  const authLink = document.getElementById('fsAuthLink');
  const saveBtn = document.getElementById('fsSaveSpot');
  const savedWrap = document.getElementById('fsSavedList');

  let activeOpt = draftBtns.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.fsOpt || '';
  let customGeo = null;

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function svgMake(tag, attrs = {}, text = null) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== null) el.textContent = String(text);
    return el;
  }

  function readSaved() {
    try {
      const raw = window.CizMemory ? window.CizMemory.get(storageKey) : JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch { return []; }
  }

  function writeSaved(items) {
    try {
      if (window.CizMemory) window.CizMemory.set(storageKey, items);
      else localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {}
  }

  function renderSaved() {
    if (!savedWrap) return;
    const list = readSaved();
    if (!list.length) {
      savedWrap.innerHTML = '<span style="font-size:0.82rem;color:#64748b;">No saved spots yet — save your favorite for 1-tap return checks (stored on this device only).</span>';
      return;
    }
    savedWrap.replaceChildren();
    for (const item of list) {
      const chip = document.createElement('span');
      chip.className = 'fs-chip';
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.textContent = item.label;
      goBtn.addEventListener('click', () => {
        customGeo = item.geo || null;
        if (selSpot && item.id && [...selSpot.options].some((o) => o.value === item.id)) selSpot.value = item.id;
        load();
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', `Remove ${item.label}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        writeSaved(readSaved().filter((x) => x.key !== item.key));
        renderSaved();
      });
      chip.append(goBtn, delBtn);
      savedWrap.append(chip);
    }
  }

  function renderKpis(rows) {
    if (!kpisEl) return;
    kpisEl.innerHTML = rows.map(([k, v]) => `<div class="fs-kpi"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('');
  }

  function drawLineChart(points, { yMin, yMax, lineColor = '#38bdf8', bands = [], refLines = [], unit = '' }) {
    if (!svgEl || !points.length) return;
    svgEl.replaceChildren();
    const W = 680; const H = 190; const padL = 46; const padR = 16; const padT = 18; const padB = 28;
    const spanY = Math.max(0.1, yMax - yMin);
    const mapX = (i) => padL + (i / Math.max(1, points.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - (Math.min(yMax, Math.max(yMin, v)) - yMin) / spanY) * (H - padT - padB);

    for (const b of bands) {
      const y1 = mapY(b.high);
      const y2 = mapY(b.low);
      svgEl.append(svgMake('rect', { x: padL, y: Math.min(y1, y2), width: W - padL - padR, height: Math.max(2, Math.abs(y2 - y1)), fill: b.fill }));
      if (b.label) svgEl.append(svgMake('text', { x: padL + 8, y: Math.min(y1, y2) + 14, fill: b.textColor || '#e2e8f0', 'font-size': 10.5, 'font-weight': 700 }, b.label));
    }

    for (const rl of refLines) {
      const ry = mapY(rl.val);
      svgEl.append(svgMake('line', { x1: padL, y1: ry, x2: W - padR, y2: ry, stroke: rl.color, 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
      svgEl.append(svgMake('text', { x: padL - 4, y: ry + 4, fill: rl.color, 'font-size': 10, 'font-weight': 700, 'text-anchor': 'end' }, `${rl.val}${unit}`));
    }

    // Vertical slack/daylight highlights if provided
    points.forEach((p, idx) => {
      if (p.highlightFill) {
        const bw = (W - padL - padR) / Math.max(1, points.length);
        svgEl.append(svgMake('rect', { x: mapX(idx) - bw / 2, y: padT, width: Math.max(4, bw), height: H - padT - padB, fill: p.highlightFill }));
      }
    });

    const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.v).toFixed(1)}`).join(' ');
    svgEl.append(svgMake('path', { d, fill: 'none', stroke: lineColor, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));

    const labelStep = Math.max(1, Math.floor(points.length / 6));
    points.forEach((p, i) => {
      if (i % labelStep === 0 || i === points.length - 1) {
        svgEl.append(svgMake('circle', { cx: mapX(i), cy: mapY(p.v), r: 3.5, fill: '#fff', stroke: lineColor, 'stroke-width': 2 }));
        svgEl.append(svgMake('text', { x: mapX(i), y: H - 8, fill: '#94a3b8', 'font-size': 10, 'text-anchor': 'middle' }, p.lbl));
      }
    });
  }

  function drawAqiBars(hourly) {
    if (!svgEl || !hourly.length) return;
    svgEl.replaceChildren();
    const slice = hourly.slice(0, 36);
    const W = 680; const H = 190; const padL = 38; const padR = 14; const padT = 18; const padB = 28;
    const maxV = Math.max(160, ...slice.map((h) => h.usAqi || 0));
    const bw = (W - padL - padR) / slice.length;

    for (const [val, col] of [[50, '#10b981'], [100, '#f59e0b'], [150, '#ef4444']]) {
      const y = padT + (1 - val / maxV) * (H - padT - padB);
      svgEl.append(svgMake('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: col, 'stroke-width': 1, 'stroke-dasharray': '4 4', opacity: 0.6 }));
      svgEl.append(svgMake('text', { x: padL - 5, y: y + 3, fill: col, 'font-size': 9.5, 'text-anchor': 'end' }, String(val)));
    }

    slice.forEach((h, i) => {
      const barH = Math.max(4, ((h.usAqi || 0) / maxV) * (H - padT - padB));
      const x = padL + i * bw + 1.5;
      const y = H - padB - barH;
      const fill = h.usAqi <= 50 ? '#10b981' : h.usAqi <= 100 ? '#f59e0b' : '#ef4444';
      svgEl.append(svgMake('rect', { x, y, width: Math.max(4, bw - 3), height: barH, rx: 3, fill }));
      if (i % 6 === 0) {
        svgEl.append(svgMake('text', { x: x + bw / 2, y: H - 8, fill: '#94a3b8', 'font-size': 10, 'text-anchor': 'middle' }, `+${i}h`));
      }
    });
  }

  function renderDomain(data) {
    if (verdictEl) verdictEl.setAttribute('data-status', data.status || 'CAUTION');
    if (badgeEl) badgeEl.textContent = data.status === 'GO' ? 'GO · CLEAR CONDITIONS' : data.status === 'NO-GO' ? 'NO-GO · HAZARD / BLOCKED' : 'CAUTION · CHECK LIMITS';
    if (headlineEl) headlineEl.textContent = data.headline || 'Live conditions loaded';
    if (updatedEl) updatedEl.textContent = data.observedAt ? `Live sensor: ${String(data.observedAt).slice(0, 16).replace('T', ' ')}` : `Checked ${new Date(data.checkedAt || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    if (authLink && (data.authorityUrl || data.biotoxinUrl || data.npsUrl)) {
      authLink.href = data.authorityUrl || data.biotoxinUrl || data.npsUrl;
    }

    if (domain === 'reservoir') {
      if (subEl) subEl.textContent = `${data.name} (${data.state}) · USGS ${data.usgsSite} · Required concrete depth for ${data.boatLabel}: ${data.requiredClearanceFt.toFixed(1)} ft.`;
      renderKpis([
        ['Live Elevation', `${data.elevationFt.toFixed(2)} ft`],
        ['Vs. Full Pool', `${data.diffFromFullFt >= 0 ? '+' : ''}${data.diffFromFullFt.toFixed(1)} ft (${data.fullPoolFt} ft)`],
        ['7-Day Trend', `${data.trend7dFt >= 0 ? '+' : ''}${data.trend7dFt.toFixed(2)} ft (${data.trendDir})`],
        ['Ramps Usable', `${data.openCount} Open · ${data.cautionCount} Caution · ${data.closedCount} Closed`],
      ]);
      const hist = data.history || [];
      if (chartTitleEl) chartTitleEl.textContent = `${data.name} — Live 7-Day USGS Water Elevation`;
      if (chartMetaEl) chartMetaEl.textContent = `Full pool ${data.fullPoolFt} ft`;
      const vals = hist.map((p) => p.elevFt);
      const span = Math.max(...vals) - Math.min(...vals);
      const showFullLine = Math.abs(data.diffFromFullFt) <= 12;
      const pad = Math.max(0.4, span * 0.35);
      const minV = Math.min(...vals, showFullLine ? data.fullPoolFt - 1 : Infinity) - pad;
      const maxV = Math.max(...vals, showFullLine ? data.fullPoolFt + 1 : -Infinity) + pad;
      drawLineChart(hist.map((p, i) => ({ v: p.elevFt, lbl: i === hist.length - 1 ? 'Now' : String(p.t).slice(5, 10) })), {
        yMin: minV, yMax: maxV, lineColor: '#38bdf8',
        refLines: showFullLine ? [{ val: data.fullPoolFt, color: '#10b981' }] : [{ val: Math.round(data.elevationFt * 10) / 10, color: '#38bdf8' }],
        unit: 'ft',
      });
      if (detailEl) {
        detailEl.innerHTML = `<h3 style="margin:0 0 8px;font-size:1rem;">Boat Ramp Concrete-End Clearance (${esc(data.boatLabel)})</h3>` +
          `<div class="fs-ramp-list">${(data.ramps || []).map((r) => {
            const cls = r.verdict === 'OPEN' ? 'open' : r.verdict === 'CAUTION' ? 'caution' : 'closed';
            const fillCol = r.verdict === 'OPEN' ? '#10b981' : r.verdict === 'CAUTION' ? '#f59e0b' : '#ef4444';
            const pct = Math.max(5, Math.min(100, Math.round(((r.waterOverEndFt + 5) / 25) * 100)));
            return `<div class="fs-ramp-row">
              <div class="fs-ramp-top"><strong>${esc(r.name)} (${r.lanes} lanes)</strong><span class="fs-tag ${cls}">${esc(r.badge)}</span></div>
              <div style="font-size:0.84rem;color:#334155;">Water over concrete end: <strong>${r.waterOverEndFt >= 0 ? '+' : ''}${r.waterOverEndFt.toFixed(1)} ft</strong> (ramp end ${r.concreteEndFt} ft · trailer margin ${r.marginFt >= 0 ? '+' : ''}${r.marginFt.toFixed(1)} ft)</div>
              <div class="fs-ramp-bar-track"><div class="fs-ramp-bar-fill" style="width:${pct}%;background:${fillCol}"></div></div>
              <div style="font-size:0.8rem;color:#64748b;">${esc(r.note)}</div>
            </div>`;
          }).join('')}</div>`;
      }
    } else if (domain === 'river') {
      if (subEl) subEl.textContent = `${data.name} (${data.reachName}) · USGS ${data.usgsSite}. ${data.note}`;
      const durTxt = data.floatMins ? `${Math.floor(data.floatMins / 60)}h ${data.floatMins % 60}m` : 'Wading mode';
      renderKpis([
        ['Live Discharge', `${Math.round(data.cfs).toLocaleString()} cfs${data.gageFt ? ` (${data.gageFt} ft)` : ''}`],
        ['6-Hr Surge Check', `${data.surgePct >= 0 ? '+' : ''}${data.surgePct}% (${data.surgeFlag.replace('_', ' ')})`],
        ['Est. Float Time', `${durTxt} (${data.miles} mi @ ${data.speedMph} mph)`],
        ['Water Temp / Sunset', `${data.waterTempF !== null ? `${data.waterTempF}°F` : 'No temp sensor'} · Sunset ${data.sunset}`],
      ]);
      const h = data.hydrograph || [];
      if (chartTitleEl) chartTitleEl.textContent = `${data.name} — Live 12-Hour USGS Flow Hydrograph`;
      if (chartMetaEl) chartMetaEl.textContent = data.damControlled ? 'Dam-regulated reach (watch sudden release spikes)' : 'Free-flowing gauge';
      const maxQ = Math.max(...h.map((x) => x.cfs), data.cfs * 1.4, 200);
      drawLineChart(h.map((x, i) => ({ v: x.cfs, lbl: i === h.length - 1 ? 'Now' : String(x.t).slice(11, 16) })), {
        yMin: 0, yMax: maxQ, lineColor: '#2dd4bf', unit: '',
      });
      if (detailEl) {
        detailEl.innerHTML = `<div class="fs-ramp-row">
          <div class="fs-ramp-top"><strong>Sunset &amp; Take-Out Safety Check</strong><span class="fs-tag ${data.finishesBeforeSunset ? 'open' : 'closed'}">${data.finishesBeforeSunset ? 'Finishes Before Sunset' : 'Late Take-Out Risk'}</span></div>
          <div style="font-size:0.88rem;color:#334155;">Latest recommended launch for ${data.miles} mi at today's speed (${data.speedMph} mph): <strong>${esc(data.latestLaunch)}</strong> (local sunset ${esc(data.sunset)}).</div>
        </div>`;
      }
    } else if (domain === 'tidepool') {
      if (subEl) subEl.textContent = `${data.name} · NOAA Station ${data.station}. ${data.note}`;
      renderKpis([
        ['Live Water Level', data.observedFt !== null ? `${data.observedFt.toFixed(2)} ft MLLW` : 'Predicted only'],
        ['Live Surge Anomaly', `${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt.toFixed(2)} ft vs. chart`],
        ['Next Daylight Window', data.nextWindow ? `${data.nextWindow.start} – ${data.nextWindow.turnBackBy}` : 'None next 48h'],
        ['Daylight / Water Temp', `${data.sunrise} – ${data.sunset}${data.waterTempF ? ` · ${data.waterTempF}°F` : ''}`],
      ]);
      const c = data.curve || [];
      if (chartTitleEl) chartTitleEl.textContent = `${data.name} — 48-Hr Surge-Adjusted Tide vs. Exposure Line`;
      if (chartMetaEl) chartMetaEl.textContent = `Reef exposes <= ${data.exposeFt} ft MLLW (shaded teal)`;
      const minV = Math.min(...c.map((x) => x.adjFt), data.primeFt) - 1;
      const maxV = Math.max(...c.map((x) => x.adjFt), data.exposeFt + 2) + 1;
      drawLineChart(c.map((x) => ({ v: x.adjFt, lbl: x.t.slice(11, 16), highlightFill: x.isDaylight && x.exposed ? 'rgba(45,212,191,0.22)' : null })), {
        yMin: minV, yMax: maxV, lineColor: '#60a5fa',
        bands: [{ low: minV, high: data.exposeFt, fill: 'rgba(16,185,129,0.16)', label: `EXPOSED <= ${data.exposeFt} ft MLLW`, textColor: '#6ee7b7' }],
        refLines: [{ val: data.exposeFt, color: '#fbbf24' }],
        unit: 'ft',
      });
      if (detailEl) {
        const rows = (data.calendar || []).map((k) => `<tr><td>${esc(k.date)}</td><td>${esc(k.time)}</td><td>${k.predictedFt.toFixed(2)} ft</td><td><span class="fs-tag ${k.tier === 'PRIME MINUS' ? 'open' : 'caution'}">${esc(k.tier)}</span></td></tr>`).join('');
        detailEl.innerHTML = `<h3 style="margin:0 0 8px;font-size:1rem;">Upcoming 14-Day Daylight Low-Tide Windows</h3>
          <div class="table-scroll"><table><thead><tr><th>Date</th><th>Low Tide (Daylight)</th><th>Predicted MLLW</th><th>Rating</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4">No qualifying daylight low tides in next 14 days — check neap/spring cycle.</td></tr>'}</tbody></table></div>`;
      }
    } else if (domain === 'shellfish') {
      if (subEl) subEl.textContent = `${data.name} · Target: ${data.target} · NOAA Station ${data.station}. Always verify state biotoxin / red-tide closures before harvesting.`;
      renderKpis([
        ['Current Flow Proxy', `${data.currentRateFtHr >= 0 ? '+' : ''}${data.currentRateFtHr.toFixed(2)} ft/hr`],
        ['Water Temperature', data.waterTempF !== null ? `${data.waterTempF.toFixed(1)}°F` : 'Sensor offline'],
        ['Crab Activity Tier', data.tempTier],
        ['Live Surge Anomaly', `${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt.toFixed(2)} ft MLLW`],
      ]);
      const c = data.curve || [];
      if (chartTitleEl) chartTitleEl.textContent = `${data.name} — 48-Hr Tide & Shaded Slack-Water Windows`;
      if (chartMetaEl) chartMetaEl.textContent = `Green bands = Slack Water (|dh/dt| <= ${data.slackThreshFtHr} ft/hr)`;
      const minV = Math.min(...c.map((x) => x.adjFt)) - 0.8;
      const maxV = Math.max(...c.map((x) => x.adjFt)) + 0.8;
      drawLineChart(c.map((x) => ({ v: x.adjFt, lbl: x.t.slice(11, 16), highlightFill: x.isSlack ? 'rgba(34,197,94,0.26)' : null })), {
        yMin: minV, yMax: maxV, lineColor: '#f97316',
        refLines: [{ val: data.clamFlatFt, color: '#38bdf8' }],
        unit: 'ft',
      });
      if (detailEl) {
        const rows = (data.slackWindows || []).map((w) => `<tr><td>${esc(w.date)}</td><td><strong>${esc(w.kind)}</strong></td><td>${esc(w.window)}</td><td>${w.adjFt.toFixed(1)} ft</td></tr>`).join('');
        detailEl.innerHTML = `<h3 style="margin:0 0 8px;font-size:1rem;">Upcoming Slack-Water Crabbing &amp; Clamming Windows</h3>
          <div class="table-scroll"><table><thead><tr><th>Date</th><th>Tide Turn</th><th>Best Window (±1 hr)</th><th>Adj. Level</th></tr></thead>
          <tbody>${rows}</tbody></table></div>`;
      }
    } else if (domain === 'beach-driving') {
      if (subEl) subEl.textContent = `${data.name} · NOAA ${data.station} · ${data.psiSpec}. ${data.permitNote}`;
      renderKpis([
        ['Live Water Level', data.observedFt !== null ? `${data.observedFt.toFixed(2)} ft MLLW` : 'Predicted only'],
        ['Live Surge Push', `${data.anomalyFt >= 0 ? '+' : ''}${data.anomalyFt.toFixed(2)} ft vs. tide chart`],
        ['Must Exit Sand By', data.mustExitBy],
        ['Tire Air-Down Spec', data.psiSpec.split('·')[1]?.trim() || data.psiSpec],
      ]);
      const c = data.curve || [];
      if (chartTitleEl) chartTitleEl.textContent = `${data.name} — 48-Hr Surge-Adjusted Beach Passability`;
      if (chartMetaEl) chartMetaEl.textContent = `Safe < ${data.safeMaxFt} ft · Overwash >= ${data.pinchMaxFt} ft`;
      const minV = Math.min(...c.map((x) => x.adjFt), 0) - 0.5;
      const maxV = Math.max(...c.map((x) => x.adjFt), data.pinchMaxFt + 1) + 0.5;
      drawLineChart(c.map((x) => ({ v: x.adjFt, lbl: x.t.slice(11, 16) })), {
        yMin: minV, yMax: maxV, lineColor: '#ffffff',
        bands: [
          { low: data.pinchMaxFt, high: maxV, fill: 'rgba(239,68,68,0.28)', label: `OVERWASH >= ${data.pinchMaxFt} ft`, textColor: '#fecaca' },
          { low: data.safeMaxFt, high: data.pinchMaxFt, fill: 'rgba(245,158,11,0.24)', label: 'PINCH ZONE (4WD ONLY)', textColor: '#fde68a' },
          { low: minV, high: data.safeMaxFt, fill: 'rgba(34,197,94,0.18)', label: 'WIDE HARD-PACK PASSABLE', textColor: '#bbf7d0' },
        ],
        refLines: [{ val: data.pinchMaxFt, color: '#ef4444' }, { val: data.safeMaxFt, color: '#f59e0b' }],
        unit: 'ft',
      });
      if (detailEl) {
        detailEl.innerHTML = `<div class="fs-ramp-row">
          <div class="fs-ramp-top"><strong>4x4 Recovery &amp; Permit Checklist</strong><span class="fs-tag caution">${esc(data.psiSpec)}</span></div>
          <div style="font-size:0.86rem;color:#334155;">${esc(data.permitNote)} Daylight today: ${esc(data.sunrise)} – ${esc(data.sunset)}.</div>
        </div>`;
      }
    } else if (domain === 'wildfire') {
      if (subEl) subEl.textContent = `${data.label} · Live NIFC WFIGS Active Wildfires (within 150 mi) + 72-Hr EPA US AQI & PM2.5.`;
      renderKpis([
        ['Live US AQI', `${data.currentAqi} (${data.tier})`],
        ['Live PM2.5', `${data.currentPm25} µg/m³`],
        ['Cleanest 3-Hr Window', `${String(data.cleanWindow?.start || '').slice(5, 16).replace('T', ' ')} (AQI ~${data.cleanWindow?.avgAqi})`],
        ['Active Fires (<=150 mi)', `${data.nearbyFireCount} tracked NIFC incident${data.nearbyFireCount === 1 ? '' : 's'}`],
      ]);
      if (chartTitleEl) chartTitleEl.textContent = `${data.label} — Next 36-Hour EPA US AQI Smoke Curve`;
      if (chartMetaEl) chartMetaEl.textContent = `48h Peak: AQI ${data.maxAqi48} (${data.maxPm48} µg/m³ PM2.5)`;
      drawAqiBars(data.hourly || []);
      if (detailEl) {
        const rows = (data.nearbyFires || []).map((f) => `<tr><td><strong>${esc(f.name)}</strong> (${esc(f.state)})</td><td>${f.distMi} mi ${esc(f.bearing)}</td><td>${f.acres.toLocaleString()} ac</td><td>${f.containedPct !== null ? `${f.containedPct}%` : 'Unreported'}</td></tr>`).join('');
        detailEl.innerHTML = `<h3 style="margin:0 0 8px;font-size:1rem;">Active NIFC Wildfires Within 150 Miles</h3>
          <div class="table-scroll"><table><thead><tr><th>Incident</th><th>Distance &amp; Bearing</th><th>Size</th><th>Contained</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4">No active NIFC wildfire incidents >= 10 acres currently reported within 150 miles.</td></tr>'}</tbody></table></div>`;
      }
    }
  }

  async function load() {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    const params = new URLSearchParams({ domain });
    if (domain === 'wildfire' && customGeo) {
      params.set('lat', String(customGeo.lat));
      params.set('lon', String(customGeo.lon));
      params.set('label', customGeo.label);
    } else if (selSpot) {
      params.set('id', selSpot.value);
    }
    if (domain === 'reservoir' && activeOpt) params.set('draft', activeOpt);
    if (domain === 'river') {
      if (activeOpt) params.set('craft', activeOpt);
      if (milesIn && milesIn.value) params.set('miles', milesIn.value);
      if (launchSel && launchSel.value) params.set('launch', launchSel.value);
    }

    try {
      const resp = await fetch(`/api/fieldstate-live?${params.toString()}`);
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      renderDomain(data);
    } catch (e) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = `Live federal sensor feed temporarily unavailable (${e.message}). Reference thresholds below remain active — retry in a moment.`;
      }
    }
  }

  selSpot?.addEventListener('change', () => { customGeo = null; load(); });
  for (const btn of draftBtns) {
    btn.addEventListener('click', () => {
      activeOpt = btn.dataset.fsOpt;
      for (const b of draftBtns) b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      load();
    });
  }
  milesIn?.addEventListener('change', load);
  launchSel?.addEventListener('change', load);

  async function lookupZip() {
    const raw = (zipIn?.value || '').trim();
    if (!/^\d{5}$/.test(raw)) {
      if (errEl) { errEl.hidden = false; errEl.textContent = 'Enter a valid 5-digit U.S. ZIP code (e.g., 95389 or 80517).'; }
      return;
    }
    try {
      const r = await fetch(`https://api.zippopotam.us/us/${raw}`);
      if (!r.ok) throw new Error('ZIP code not found');
      const j = await r.json();
      const pl = j.places?.[0];
      if (!pl) throw new Error('ZIP lookup returned no coordinates');
      customGeo = { lat: Number(pl.latitude), lon: Number(pl.longitude), label: `${pl['place name']}, ${pl['state abbreviation']} (${raw})` };
      load();
    } catch (e) {
      if (errEl) { errEl.hidden = false; errEl.textContent = `Could not look up ZIP ${raw}: ${e.message}`; }
    }
  }
  zipBtn?.addEventListener('click', lookupZip);
  zipIn?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lookupZip(); } });

  saveBtn?.addEventListener('click', () => {
    const list = readSaved();
    const id = customGeo ? `zip:${customGeo.label}` : selSpot?.value || domain;
    const label = customGeo ? customGeo.label : selSpot?.options?.[selSpot.selectedIndex]?.text || id;
    if (!list.some((x) => x.key === id)) {
      list.unshift({ key: id, id: customGeo ? null : selSpot?.value, label, geo: customGeo });
      writeSaved(list.slice(0, 6));
      renderSaved();
    }
  });

  // Check URL ?spot= deep-link
  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && selSpot && [...selSpot.options].some((o) => o.value === urlSpot)) selSpot.value = urlSpot;

  renderSaved();
  load();
})();
