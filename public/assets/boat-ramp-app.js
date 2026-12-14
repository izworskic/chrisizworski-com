(() => {
  'use strict';

  const DOMAIN = 'reservoir';
  const LAKE_STORIES = {
    'lake-powell': 'Glen Canyon’s sandstone walls drop steeply in places and flatten into long shelves in others. At lower pool elevations, Wahweap’s main paved lanes sit high above the water while Stateline Auxiliary and Bullfrog’s north spur carry the lake’s public traffic.',
    'lake-travis': 'Lake Travis is a flood-control reservoir built to fluctuate 50+ feet between wet springs and Texas summers. Mansfield Dam Park stays open deep into drought, while upper-basin ramps like Pace Bend and Arkansas Bend lose concrete quickly.',
    'lake-lanier': 'Lake Lanier’s red-clay coves hold steady near full pool most years, yet Corps of Engineers winter drawdowns expose shallow submerged points near upper-lake ramps. Buford Dam and West Bank stay deepest.',
    'lake-tahoe': 'Tahoe’s natural rim sits at 6,223.00 feet; USGS reports feet above that rim. Below 6,224 feet, shallow sandbars off Lake Forest and Obexer’s shoal out fast while Cave Rock on the steep Nevada shore stays launchable.',
  };

  const selLake = document.getElementById('brSpot');
  const quickBtns = [...document.querySelectorAll('[data-br-quick]')];
  const draftBtns = [...document.querySelectorAll('[data-br-draft]')];
  const liveCard = document.getElementById('brLiveCard');
  const errEl = document.getElementById('brErr');
  const eyebrowEl = document.getElementById('brEyebrow');
  const plainEl = document.getElementById('brPlain');
  const headlineEl = document.getElementById('brHeadline');
  const subEl = document.getElementById('brSub');
  const deltaEl = document.getElementById('brDelta');
  const factsEl = document.getElementById('brFacts');
  const freshEl = document.getElementById('brFresh');
  const refreshBtn = document.getElementById('brRefresh');
  const storyEl = document.getElementById('brLakeStory');
  const rampList = document.getElementById('brRampList');
  const xsecTitle = document.getElementById('brXsecTitle');
  const xsecMeta = document.getElementById('brXsecSub');
  const xsecSvg = document.getElementById('brXsecSvg');
  const whatIfSlider = document.getElementById('brWhatIf');
  const whatIfOut = document.getElementById('brWhatIfOut');
  const sourceList = document.getElementById('brSources');
  const authLink = document.getElementById('brAuthLink');
  const saveBtn = document.getElementById('brSave');
  const icsBtn = document.getElementById('brIcs');
  const savedWrap = document.getElementById('brSaved');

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

  function evalRamp(data, ramp) {
    const simElev = data.elevationFt + whatIfOffsetFt;
    const waterOverEndFt = Math.round((simElev - ramp.concreteEndFt) * 100) / 100;
    const marginFt = Math.round((waterOverEndFt - data.requiredClearanceFt) * 100) / 100;
    let verdict = 'OPEN';
    let label = 'Launchable';
    if (waterOverEndFt < data.requiredClearanceFt) {
      verdict = 'CLOSED';
      label = waterOverEndFt <= 0 ? 'Out of water' : 'Too shallow';
    } else if (marginFt < 2.0) {
      verdict = 'CAUTION';
      label = 'Tight margin';
    }
    const submergedConcreteFt = waterOverEndFt > 0 ? Math.round(waterOverEndFt / 0.12) : 0;
    return { ...ramp, simElev, waterOverEndFt, marginFt, verdict, label, submergedConcreteFt };
  }

  function drawCrossSection(data, ramp) {
    if (!xsecSvg || !ramp) return;
    xsecSvg.replaceChildren();
    if (xsecTitle) xsecTitle.textContent = ramp.name;
    if (xsecMeta) {
      xsecMeta.textContent = `${whatIfOffsetFt === 0 ? 'Observed lake surface' : `Simulated (${whatIfOffsetFt > 0 ? '+' : ''}${whatIfOffsetFt} ft)`}: ${ramp.simElev.toFixed(2)} ft · Concrete pad ends at ${ramp.concreteEndFt} ft`;
    }

    const W = 540; const H = 215; const endX = 340; const endY = 148;
    const pxPerFt = 6.0;
    const clamped = Math.max(-4.5, Math.min(18, ramp.waterOverEndFt));
    const waterY = Math.max(36, Math.min(182, endY - clamped * pxPerFt));

    xsecSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fff' }));
    const waterFill = ramp.verdict === 'OPEN' ? 'rgba(25, 86, 114, 0.20)' : ramp.verdict === 'CAUTION' ? 'rgba(154, 83, 25, 0.20)' : 'rgba(154, 47, 47, 0.16)';
    const waterStroke = ramp.verdict === 'OPEN' ? '#195672' : ramp.verdict === 'CAUTION' ? '#9a5319' : '#9a2f2f';
    xsecSvg.append(mk('rect', { x: 0, y: waterY, width: W, height: H - waterY, fill: waterFill }));
    xsecSvg.append(mk('line', { x1: 0, y1: waterY, x2: W, y2: waterY, stroke: waterStroke, 'stroke-width': 2.4 }));
    xsecSvg.append(mk('text', { x: W - 10, y: waterY - 7, fill: waterStroke, 'font-size': 11, 'font-weight': 700, 'text-anchor': 'end' }, `Water ${ramp.simElev.toFixed(2)} ft`));

    xsecSvg.append(mk('polygon', { points: `0,36 ${endX},${endY} ${endX},${H} 0,${H}`, fill: '#d9ddd7' }));
    xsecSvg.append(mk('line', { x1: 0, y1: 36, x2: endX, y2: endY, stroke: '#3c4a44', 'stroke-width': 4 }));
    xsecSvg.append(mk('polygon', { points: `${endX},${endY} ${endX + 16},182 ${W},190 ${W},${H} ${endX},${H}`, fill: '#c2c5bd' }));

    xsecSvg.append(mk('circle', { cx: endX, cy: endY, r: 5.5, fill: '#9a5319', stroke: '#fff', 'stroke-width': 2 }));
    xsecSvg.append(mk('text', { x: endX + 10, y: endY + 11, fill: '#17211d', 'font-size': 10.5, 'font-weight': 700 }, `Concrete ends (${ramp.concreteEndFt} ft)`));
    xsecSvg.append(mk('text', { x: endX + 10, y: endY + 25, fill: '#5a665f', 'font-size': 9.5 }, 'Unpaved drop-off ledge'));

    const reqY = endY - data.requiredClearanceFt * pxPerFt;
    xsecSvg.append(mk('line', { x1: endX - 74, y1: reqY, x2: endX + 32, y2: reqY, stroke: '#1f5d47', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }));
    xsecSvg.append(mk('text', { x: endX - 78, y: reqY + 4, fill: '#1f5d47', 'font-size': 10, 'font-weight': 700, 'text-anchor': 'end' }, `${data.requiredClearanceFt} ft needed`));

    const hitX = Math.max(55, Math.min(endX - 34, ((waterY - 36) / (endY - 36)) * endX));
    const hitY = 36 + (hitX / endX) * (endY - 36);
    xsecSvg.append(mk('rect', { x: hitX - 34, y: hitY - 21, width: 52, height: 11, rx: 3, fill: '#17211d', transform: `rotate(18 ${hitX} ${hitY})` }));
    xsecSvg.append(mk('circle', { cx: hitX - 8, cy: hitY - 3, r: 4.8, fill: '#fff', stroke: '#17211d', 'stroke-width': 2.2 }));

    const msg = ramp.waterOverEndFt > 0
      ? `Roughly ${ramp.submergedConcreteFt} ft of concrete runs underwater before the drop-off (${ramp.marginFt >= 0 ? `+${ramp.marginFt.toFixed(1)} ft to spare` : `${Math.abs(ramp.marginFt).toFixed(1)} ft too shallow`}).`
      : `Water sits ${Math.abs(ramp.waterOverEndFt).toFixed(1)} ft below the bottom of the concrete apron.`;
    xsecSvg.append(mk('rect', { x: 0, y: H - 25, width: W, height: 25, fill: 'rgba(246, 243, 235, 0.94)' }));
    xsecSvg.append(mk('text', { x: 10, y: H - 8, fill: '#17211d', 'font-size': 10.5, 'font-weight': 600 }, msg));
  }

  function renderView() {
    if (!lastData) return;
    const data = lastData;
    const ramps = (data.ramps || []).map((r) => evalRamp(data, r)).sort((a, b) => b.waterOverEndFt - a.waterOverEndFt);
    activeRampIdx = Math.min(activeRampIdx, Math.max(0, ramps.length - 1));
    const open = ramps.filter((r) => r.verdict === 'OPEN');
    const caution = ramps.filter((r) => r.verdict === 'CAUTION');
    const best = ramps[0];

    const state = data.isStale ? 'verify' : open.length ? 'go' : caution.length ? 'verify' : 'stop';
    if (liveCard) liveCard.setAttribute('data-state', state);
    if (eyebrowEl) {
      eyebrowEl.textContent = whatIfOffsetFt !== 0
        ? `${data.name} · What-if scenario (${whatIfOffsetFt > 0 ? '+' : ''}${whatIfOffsetFt} ft)`
        : `${data.name} (${data.state}) · Live USGS elevation`;
    }
    if (plainEl) {
      plainEl.textContent = data.isStale
        ? 'Gauge reading is delayed — verify locally before trailering'
        : open.length
          ? `${open.length} of ${ramps.length} tracked ramps are launchable`
          : caution.length
            ? 'No wide-margin ramps open — tight concrete clearance only'
            : 'Drawdown closed for this boat draft';
    }
    if (headlineEl) {
      headlineEl.textContent = open.length
        ? `Head to ${best.name} (${best.waterOverEndFt.toFixed(1)} ft over the concrete end).`
        : caution.length
          ? `${best.name} is the deepest option left, with ${best.waterOverEndFt.toFixed(1)} ft over the slab.`
          : `All ${ramps.length} tracked ramps sit below the ${data.requiredClearanceFt} ft draft threshold.`;
    }
    if (subEl) {
      subEl.textContent = LAKE_STORIES[data.reservoirId]
        || `At ${(data.elevationFt + whatIfOffsetFt).toFixed(2)} ft, compare each ramp's remaining submerged concrete run below before backing down.`;
    }
    if (storyEl) {
      storyEl.textContent = data.trend30dFt !== null
        ? `Over the past 30 days, ${data.name} moved ${data.trend30dFt >= 0 ? 'up' : 'down'} ${Math.abs(data.trend30dFt).toFixed(2)} ft (${data.dailyRateFt >= 0 ? '+' : ''}${data.dailyRateFt.toFixed(2)} ft/day). Drag the what-if slider beside the ramp diagram to see which launches hold up if the lake shifts before your trip.`
        : `Compare every tracked public ramp below, deepest water first, and click any ramp to inspect its concrete apron.`;
    }

    if (factsEl) {
      const elev = data.elevationFt + whatIfOffsetFt;
      const diff = elev - data.fullPoolFt;
      factsEl.innerHTML = [
        ['Lake elevation', `${elev.toFixed(2)} ft`, whatIfOffsetFt ? 'What-if test' : `Full pool ${data.fullPoolFt} ft`],
        ['Vs. full pool', `${diff >= 0 ? '+' : ''}${diff.toFixed(1)} ft`, `${data.trendDir} (${data.trend7dFt >= 0 ? '+' : ''}${data.trend7dFt.toFixed(2)} ft / 7d)`],
        ['Deepest ramp', best ? `${best.waterOverEndFt >= 0 ? '+' : ''}${best.waterOverEndFt.toFixed(1)} ft` : '—', best ? best.name : ''],
        ['Your boat draft', `${data.requiredClearanceFt} ft min`, `${open.length} open · ${ramps.length - open.length} tight/dry`],
      ].map(([k, v, sm]) => `<div class="fact"><span>${esc(k)}</span><strong>${esc(v)}</strong><small>${esc(sm)}</small></div>`).join('');
    }

    if (whatIfOut) {
      whatIfOut.textContent = whatIfOffsetFt === 0 ? 'Today’s live level' : `${whatIfOffsetFt > 0 ? '+' : ''}${whatIfOffsetFt} ft from today`;
    }

    if (rampList) {
      rampList.replaceChildren();
      ramps.forEach((r, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'br-ramp-card';
        btn.setAttribute('data-st', r.verdict);
        btn.setAttribute('aria-pressed', idx === activeRampIdx ? 'true' : 'false');
        const cls = r.verdict === 'OPEN' ? 'open' : r.verdict === 'CAUTION' ? 'caution' : 'closed';
        const sub = r.waterOverEndFt > 0
          ? `${r.waterOverEndFt.toFixed(1)} ft over concrete end (~${r.submergedConcreteFt} ft underwater run · ${r.lanes} lanes)`
          : `${Math.abs(r.waterOverEndFt).toFixed(1)} ft above water — ramp apron is dry`;
        btn.innerHTML = `<div class="br-ramp-top"><strong>${esc(r.name)}</strong><span class="br-chip ${cls}">${esc(r.label)}</span></div><div class="br-ramp-sub">${esc(sub)}</div><div class="br-ramp-note">${esc(r.note)}</div>`;
        btn.addEventListener('click', () => { activeRampIdx = idx; renderView(); });
        rampList.append(btn);
      });
    }
    drawCrossSection(data, ramps[activeRampIdx]);
  }

  function renderSaved() {
    if (!savedWrap || !window.FieldStateKit) return;
    const list = window.FieldStateKit.readSaved(DOMAIN);
    savedWrap.replaceChildren();
    list.forEach((item) => {
      const chip = document.createElement('span');
      chip.className = 'saved-chip';
      const go = document.createElement('button');
      go.type = 'button';
      go.textContent = item.label;
      go.addEventListener('click', () => { if (selLake) selLake.value = item.id; syncQuick(); load(); });
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.setAttribute('aria-label', `Remove ${item.label}`);
      rm.textContent = '×';
      rm.addEventListener('click', () => { window.FieldStateKit.writeSaved(DOMAIN, list.filter((x) => x.id !== item.id)); renderSaved(); });
      chip.append(go, rm);
      savedWrap.append(chip);
    });
  }

  function syncQuick() {
    const val = selLake?.value || 'lake-powell';
    quickBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.brQuick === val ? 'true' : 'false'));
  }

  async function load() {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    const id = selLake?.value || 'lake-powell';
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=reservoir&id=${encodeURIComponent(id)}&draft=${encodeURIComponent(activeDraft)}`, { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;
      activeRampIdx = 0;

      if (freshEl) {
        freshEl.textContent = `USGS station ${data.usgsSite} · Observed ${data.observedAt ? String(data.observedAt).slice(0, 16).replace('T', ' ') : 'live'} · Checked ${String(data.checkedAt || '').slice(11, 16)} UTC`;
      }
      if (authLink && data.authorityUrl) authLink.href = data.authorityUrl;
      if (sourceList) {
        sourceList.innerHTML = `<li><strong>USGS NWIS Reservoir Gauge #${esc(data.usgsSite)}</strong><span>15-minute live water surface elevation &amp; 30-day daily values</span><em>Observed</em></li>
          <li><strong>Published Ramp Benchmarks</strong><span>Concrete apron-end elevations from NPS, USACE, LCRA, and state parks</span><em>Reference</em></li>`;
      }
      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, data.reservoirId, data.elevationFt, 'ft');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; } else deltaEl.hidden = true;
      }
      renderView();
    } catch (e) {
      if (errEl) { errEl.hidden = false; errEl.textContent = `Live USGS elevation did not respond (${e.message}). Official ramp benchmarks remain in the reference table below.`; }
    }
  }

  selLake?.addEventListener('change', () => { whatIfOffsetFt = 0; if (whatIfSlider) whatIfSlider.value = '0'; syncQuick(); load(); });
  quickBtns.forEach((b) => {
    b.addEventListener('click', () => {
      if (selLake) selLake.value = b.dataset.brQuick;
      whatIfOffsetFt = 0;
      if (whatIfSlider) whatIfSlider.value = '0';
      syncQuick();
      load();
    });
  });
  draftBtns.forEach((b) => {
    b.addEventListener('click', () => {
      activeDraft = b.dataset.brDraft || 'bass';
      draftBtns.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      load();
    });
  });
  whatIfSlider?.addEventListener('input', () => { whatIfOffsetFt = Number(whatIfSlider.value) || 0; renderView(); });
  refreshBtn?.addEventListener('click', load);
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
      description: `Recheck USGS ${lastData.usgsSite} (last read ${lastData.elevationFt} ft) at https://chrisizworski.com/boat-ramp-water-level-usability/?spot=${lastData.reservoirId}`,
      location: `${lastData.name}, ${lastData.state}`,
      startDate: nextDay,
      durationMinutes: 30,
      filename: `${lastData.reservoirId}-ramp-check.ics`,
    });
  });

  const urlSpot = new URLSearchParams(location.search).get('spot');
  if (urlSpot && selLake && [...selLake.options].some((o) => o.value === urlSpot)) selLake.value = urlSpot;
  syncQuick();
  renderSaved();
  load();
})();
