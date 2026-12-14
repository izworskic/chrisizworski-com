(() => {
  'use strict';

  const DOMAIN = 'river';
  const selRiver = document.getElementById('rfSpot');
  const quickBtns = [...document.querySelectorAll('[data-rf-quick]')];
  const craftBtns = [...document.querySelectorAll('[data-rf-craft]')];
  const liveCard = document.getElementById('rfLiveCard');
  const alertEl = document.getElementById('rfAlert');
  const errEl = document.getElementById('rfErr');
  const eyebrowEl = document.getElementById('rfEyebrow');
  const plainEl = document.getElementById('rfPlain');
  const headlineEl = document.getElementById('rfHeadline');
  const subEl = document.getElementById('rfSub');
  const deltaEl = document.getElementById('rfDelta');
  const factsEl = document.getElementById('rfFacts');
  const freshEl = document.getElementById('rfFresh');
  const refreshBtn = document.getElementById('rfRefresh');
  const milesSlider = document.getElementById('rfMiles');
  const milesOut = document.getElementById('rfMilesOut');
  const launchSlider = document.getElementById('rfLaunch');
  const launchOut = document.getElementById('rfLaunchOut');
  const sunsetSvg = document.getElementById('rfSunsetSvg');
  const sunsetTxt = document.getElementById('rfSunsetTxt');
  const tlLaunch = document.getElementById('rfTlLaunch');
  const tlMid = document.getElementById('rfTlMid');
  const tlFinish = document.getElementById('rfTlFinish');
  const tlSunset = document.getElementById('rfTlSunset');
  const hydroSvg = document.getElementById('rfHydroSvg');
  const hydroMeta = document.getElementById('rfHydroMeta');
  const packCold = document.getElementById('rfPackCold');
  const packGear = document.getElementById('rfPackGear');
  const sourceList = document.getElementById('rfSources');
  const authLink = document.getElementById('rfAuthLink');
  const saveBtn = document.getElementById('rfSave');
  const icsBtn = document.getElementById('rfIcs');
  const savedWrap = document.getElementById('rfSaved');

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

  function updateSunsetPlan() {
    if (!lastData || !sunsetSvg) return;
    const miles = Number(milesSlider?.value) || lastData.defaultMiles || 4.5;
    const launchH = Number(launchSlider?.value) || 11;
    if (milesOut) milesOut.textContent = `${miles.toFixed(1)} miles`;
    if (launchOut) launchOut.textContent = fmtH(launchH);

    const spd = activeCraft === 'kayak' ? lastData.kayakSpeedMph : activeCraft === 'wade' ? 0 : lastData.tubeSpeedMph;
    const durH = spd > 0 ? miles / spd : 0;
    const finishH = launchH + durH;
    const sunsetH = lastData.sunsetH || 19.5;
    const ok = activeCraft === 'wade' || finishH <= sunsetH - 0.5;

    sunsetSvg.replaceChildren();
    const W = 680; const H = 82; const minH = 6; const maxH = 22;
    const xOf = (hr) => 28 + ((Math.max(minH, Math.min(maxH, hr)) - minH) / (maxH - minH)) * (W - 56);

    sunsetSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fff' }));
    sunsetSvg.append(mk('rect', { x: 28, y: 28, width: W - 56, height: 22, rx: 11, fill: '#eaf0ec' }));
    const sunX = xOf(sunsetH);
    sunsetSvg.append(mk('rect', { x: sunX, y: 28, width: Math.max(0, W - 28 - sunX), height: 22, rx: 6, fill: '#d5dad9' }));
    sunsetSvg.append(mk('line', { x1: sunX, y1: 12, x2: sunX, y2: 58, stroke: '#9a5319', 'stroke-width': 2.2, 'stroke-dasharray': '4 3' }));
    sunsetSvg.append(mk('text', { x: sunX, y: 10, fill: '#9a5319', 'font-size': 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, `Sunset ${lastData.sunset}`));

    if (spd > 0) {
      const lx = xOf(launchH);
      const fx = xOf(Math.min(maxH, finishH));
      sunsetSvg.append(mk('rect', { x: lx, y: 31, width: Math.max(10, fx - lx), height: 16, rx: 8, fill: ok ? '#2e7d57' : '#b23b3b' }));
      sunsetSvg.append(mk('circle', { cx: lx, cy: 39, r: 5.5, fill: '#fff', stroke: '#1d5d4b', 'stroke-width': 2 }));
      sunsetSvg.append(mk('circle', { cx: fx, cy: 39, r: 5.5, fill: ok ? '#2e7d57' : '#b23b3b', stroke: '#fff', 'stroke-width': 2 }));
    }
    for (const tick of [6, 9, 12, 15, 18, 21]) {
      sunsetSvg.append(mk('text', { x: xOf(tick), y: 72, fill: '#5a665f', 'font-size': 10, 'text-anchor': 'middle' }, fmtH(tick).replace(':00 ', '')));
    }

    const mins = Math.round(durH * 60);
    if (sunsetTxt) {
      sunsetTxt.className = 'rf-sunset-call' + (ok ? '' : ' late');
      sunsetTxt.textContent = activeCraft === 'wade'
        ? `Wading mode: local sunset is ${lastData.sunset}. Stay alert for sudden upstream releases.`
        : ok
          ? `Daylight fits cleanly: ${miles.toFixed(1)} mi at ~${spd.toFixed(1)} mph takes roughly ${Math.floor(mins / 60)}h ${mins % 60}m — off the water near ${fmtH(finishH)}.`
          : `Cutting it too close to dark: starting at ${fmtH(launchH)} puts you at the take-out around ${fmtH(finishH)} (sunset ${lastData.sunset}). Start earlier or shorten the reach.`;
    }
    if (tlLaunch) tlLaunch.textContent = fmtH(launchH);
    if (tlMid) tlMid.textContent = spd > 0 ? fmtH(launchH + durH / 2) : 'Mid-session';
    if (tlFinish) tlFinish.textContent = spd > 0 ? fmtH(finishH) : 'Before dusk';
    if (tlSunset) tlSunset.textContent = lastData.sunset;
  }

  function drawHydro(data) {
    if (!hydroSvg || !data.hydrograph?.length) return;
    hydroSvg.replaceChildren();
    const pts = data.hydrograph;
    const W = 680; const H = 180; const padL = 54; const padR = 16; const padT = 18; const padB = 26;
    const maxQ = Math.max(...pts.map((p) => p.cfs), data.tubeMaxCfs * 1.05, 150);
    const mapX = (i) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
    const mapY = (v) => padT + (1 - Math.min(maxQ, Math.max(0, v)) / maxQ) * (H - padT - padB);

    hydroSvg.append(mk('rect', { x: 0, y: 0, width: W, height: H, fill: '#fff' }));
    const yTop = mapY(data.tubePrimeMax);
    const yBot = mapY(data.tubePrimeMin);
    hydroSvg.append(mk('rect', { x: padL, y: yTop, width: W - padL - padR, height: Math.max(4, yBot - yTop), fill: 'rgba(46, 125, 87, 0.14)' }));
    hydroSvg.append(mk('text', { x: padL + 8, y: yTop + 13, fill: '#24583f', 'font-size': 10, 'font-weight': 700 }, `Comfortable tubing flow (${data.tubePrimeMin}–${data.tubePrimeMax} cfs)`));

    const yMax = mapY(data.tubeMaxCfs);
    hydroSvg.append(mk('line', { x1: padL, y1: yMax, x2: W - padR, y2: yMax, stroke: '#9a2f2f', 'stroke-width': 1.4, 'stroke-dasharray': '5 4' }));
    hydroSvg.append(mk('text', { x: padL - 6, y: yMax + 3, fill: '#9a2f2f', 'font-size': 9.5, 'text-anchor': 'end' }, `${data.tubeMaxCfs}`));
    hydroSvg.append(mk('text', { x: padL - 6, y: H - padB, fill: '#5a665f', 'font-size': 9.5, 'text-anchor': 'end' }, '0 cfs'));

    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(i).toFixed(1)},${mapY(p.cfs).toFixed(1)}`).join(' ');
    hydroSvg.append(mk('path', { d, fill: 'none', stroke: '#1d5d4b', 'stroke-width': 2.6 }));

    const step = Math.max(1, Math.floor(pts.length / 6));
    pts.forEach((p, i) => {
      if (i % step === 0 || i === pts.length - 1) {
        hydroSvg.append(mk('circle', { cx: mapX(i), cy: mapY(p.cfs), r: 3.5, fill: '#fff', stroke: '#1d5d4b', 'stroke-width': 2 }));
        hydroSvg.append(mk('text', { x: mapX(i), y: H - 7, fill: '#5a665f', 'font-size': 10, 'text-anchor': 'middle' }, i === pts.length - 1 ? 'Now' : String(p.t).slice(11, 16)));
      }
    });
    if (hydroMeta) {
      hydroMeta.textContent = `Current discharge: ${Math.round(data.cfs).toLocaleString()} cfs · 6-hour slope: ${data.surgePct >= 0 ? '+' : ''}${data.surgePct}% (${data.surgeFlag === 'RAPID_SURGE' ? 'sharp rise' : data.surgeFlag === 'RISING' ? 'rising' : 'steady'})`;
    }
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
      go.addEventListener('click', () => { if (selRiver) selRiver.value = item.id; syncQuick(); load(true); });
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
    const val = selRiver?.value || 'guadalupe-tx';
    quickBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.rfQuick === val ? 'true' : 'false'));
  }

  async function load(resetMiles = false) {
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    const id = selRiver?.value || 'guadalupe-tx';
    try {
      const resp = await fetch(`/api/fieldstate-live?domain=river&id=${encodeURIComponent(id)}&craft=${encodeURIComponent(activeCraft)}`, { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
      lastData = data;
      if (resetMiles && milesSlider) milesSlider.value = String(data.defaultMiles || 4.5);

      if (alertEl) {
        if (data.alerts?.length) {
          alertEl.hidden = false;
          alertEl.textContent = `National Weather Service alert: ${data.alerts.map((a) => a.event).join(' · ')} — stay off the river until warnings expire.`;
        } else alertEl.hidden = true;
      }

      craftBtns.forEach((b) => {
        const c = b.dataset.rfCraft;
        const st = data.craftMatrix?.[c] || 'CAUTION';
        const chip = b.querySelector('.rf-chip');
        if (chip) { chip.setAttribute('data-st', st); chip.textContent = st === 'GO' ? 'Good' : st === 'CAUTION' ? 'Caution' : 'Avoid'; }
      });

      const cardSt = data.status === 'GO' ? 'go' : data.status === 'NO-GO' ? 'stop' : 'verify';
      if (liveCard) liveCard.setAttribute('data-state', cardSt);
      if (eyebrowEl) eyebrowEl.textContent = `${data.name} (${data.reachName})`;
      if (plainEl) {
        plainEl.textContent = data.status === 'GO' ? 'Comfortable float conditions right now'
          : data.status === 'NO-GO' ? 'Not safe for this craft right now'
            : 'Worth double-checking before putting in';
      }
      if (headlineEl) headlineEl.textContent = data.headline;
      if (subEl) subEl.textContent = data.note;

      if (factsEl) {
        factsEl.innerHTML = [
          ['Live flow', `${Math.round(data.cfs).toLocaleString()} cfs`, data.gageFt ? `Gage height ${data.gageFt} ft` : `USGS #${data.usgsSite}`],
          ['6-hour surge', `${data.surgePct >= 0 ? '+' : ''}${data.surgePct}%`, data.surgeFlag === 'RAPID_SURGE' ? 'Rapid dam/storm pulse' : 'Steady channel'],
          ['Water temp', data.waterTempF !== null ? `${data.waterTempF}°F` : 'No sensor', data.coldShock ? 'Cold-water shock risk' : 'Check local feel'],
          ['Local sunset', data.sunset || '—', data.sunrise ? `Sunrise ${data.sunrise}` : 'Aim off water 45 min early'],
        ].map(([k, v, sm]) => `<div class="fact"><span>${esc(k)}</span><strong>${esc(v)}</strong><small>${esc(sm)}</small></div>`).join('');
      }

      if (packCold) {
        packCold.textContent = data.waterTempF === null
          ? 'This USGS gauge does not report water temperature. Tailwaters below dams and mountain snowmelt streams stay cold well into summer — dip a hand in before committing to a long inner-tube float.'
          : data.waterTempF < 60
            ? `Water is ${data.waterTempF}°F — cold enough to cause cold-water shock and numb hands if you sit half-submerged in a tube. Wear a wetsuit/splash gear in a kayak or wait for warmer water.`
            : `Water is ${data.waterTempF}°F. Bring sun protection, closed-toe river shoes for slick limestone or cobbles, and dry bags for keys and phones.`;
      }
      if (packGear) {
        packGear.textContent = data.cfs < data.tubePrimeMin
          ? `At ${Math.round(data.cfs)} cfs, shallow shoals and rock shelves will slow your drift. Hard-soled river sandals and an earlier launch keep you off the water before dark.`
          : `At ${Math.round(data.cfs).toLocaleString()} cfs, keep a Coast Guard life jacket accessible, watch outside bends for fallen timber strainers, and confirm your shuttle pickup before launching.`;
      }

      if (freshEl) freshEl.textContent = `USGS station ${data.usgsSite} · Observed ${String(data.observedAt || '').slice(0, 16).replace('T', ' ')} · NWS alerts checked live`;
      if (authLink && data.authorityUrl) authLink.href = data.authorityUrl;
      if (sourceList) {
        sourceList.innerHTML = `<li><strong>USGS Stream Gauge #${esc(data.usgsSite)}</strong><span>15-minute river discharge (cfs), gage height, and 12-hour hydrograph</span><em>Observed</em></li>
          <li><strong>National Weather Service Alerts</strong><span>Live Flood Warning, Flash Flood, and Hydrologic advisories at the river coordinates</span><em>Live</em></li>`;
      }
      if (deltaEl && window.FieldStateKit) {
        const d = window.FieldStateKit.recordAndReadDelta(DOMAIN, data.riverId, Math.round(data.cfs), 'cfs');
        if (d) { deltaEl.hidden = false; deltaEl.textContent = d.text; } else deltaEl.hidden = true;
      }

      updateSunsetPlan();
      drawHydro(data);
    } catch (e) {
      if (errEl) { errEl.hidden = false; errEl.textContent = `Live USGS river flow did not respond (${e.message}). Classic reach benchmarks remain below.`; }
    }
  }

  selRiver?.addEventListener('change', () => { syncQuick(); load(true); });
  quickBtns.forEach((b) => {
    b.addEventListener('click', () => {
      if (selRiver) selRiver.value = b.dataset.rfQuick;
      syncQuick();
      load(true);
    });
  });
  craftBtns.forEach((b) => {
    b.addEventListener('click', () => {
      activeCraft = b.dataset.rfCraft;
      craftBtns.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      load(false);
    });
  });
  milesSlider?.addEventListener('input', updateSunsetPlan);
  launchSlider?.addEventListener('input', updateSunsetPlan);
  refreshBtn?.addEventListener('click', () => load(false));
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
  if (urlSpot && selRiver && [...selRiver.options].some((o) => o.value === urlSpot)) selRiver.value = urlSpot;
  syncQuick();
  renderSaved();
  load(true);
})();
