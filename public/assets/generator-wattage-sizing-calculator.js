(() => {
  'use strict';

  const eng = window.GeneratorSizingEngine;
  const presetBtns = [...document.querySelectorAll('[data-preset-id]')];
  const durBtns = [...document.querySelectorAll('[data-fuel-days]')];
  const gridEl = document.getElementById('gnBreakerGrid');
  const headIn = document.getElementById('gnHeadroom');

  const runEl = document.getElementById('gnRunVal');
  const surgeEl = document.getElementById('gnSurgeVal');
  const recEl = document.getElementById('gnRecVal');
  const runBar = document.getElementById('gnRunBar');
  const surgeBar = document.getElementById('gnSurgeBar');
  const runBarTxt = document.getElementById('gnRunBarTxt');
  const surgeBarTxt = document.getElementById('gnSurgeBarTxt');
  const fuelOut = document.getElementById('gnFuelVal');
  const staggerOut = document.getElementById('gnStaggerNote');

  let activeIds = new Set(eng?.PRESETS['winter-storm']?.ids || ['furnace', 'fridge', 'sump', 'lights-wifi']);
  let fuelDays = 1;

  function buildBreakers() {
    if (!eng || !gridEl) return;
    gridEl.replaceChildren();
    for (const a of eng.APPLIANCES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'breaker-btn';
      btn.dataset.appId = a.id;
      btn.setAttribute('aria-pressed', activeIds.has(a.id) ? 'true' : 'false');

      const main = document.createElement('span');
      main.className = 'breaker-main';
      const title = document.createElement('strong');
      title.textContent = a.label;
      const specs = document.createElement('small');
      specs.textContent = `${a.runW}W running${a.surgeW ? ` · +${a.surgeW}W motor surge` : ' · resistive load'}`;
      main.append(title, specs);

      const pill = document.createElement('span');
      pill.className = 'volt-pill';
      pill.textContent = a.voltage || '120V';

      btn.append(main, pill);
      btn.addEventListener('click', () => {
        if (activeIds.has(a.id)) activeIds.delete(a.id);
        else activeIds.add(a.id);
        for (const p of presetBtns) p.setAttribute('aria-pressed', 'false');
        syncButtonsAndRender();
      });
      gridEl.appendChild(btn);
    }
  }

  function syncButtonsAndRender() {
    if (!eng || !gridEl) return;
    for (const b of gridEl.querySelectorAll('[data-app-id]')) {
      b.setAttribute('aria-pressed', activeIds.has(b.dataset.appId) ? 'true' : 'false');
    }
    const res = eng.calculateGeneratorSizing([...activeIds], { headroomPct: headIn?.value || 20 });

    runEl.textContent = `${res.runningWatts.toLocaleString()} W`;
    surgeEl.textContent = `${res.totalPeakWatts.toLocaleString()} W`;
    recEl.textContent = res.runningWatts === 0
      ? 'Select 1+ circuits'
      : `${(res.recommendedRunningWatts / 1000).toFixed(1)} kW (${res.inletAmps.split(' ')[0]})`;

    const maxScale = 12000;
    const runPct = Math.min(100, Math.round((res.runningWatts / maxScale) * 100));
    const surgePct = Math.min(100, Math.round((res.totalPeakWatts / maxScale) * 100));
    if (runBar) runBar.style.width = `${runPct}%`;
    if (surgeBar) surgeBar.style.width = `${surgePct}%`;
    if (runBarTxt) runBarTxt.textContent = `${res.runningWatts.toLocaleString()} W`;
    if (surgeBarTxt) surgeBarTxt.textContent = `${res.totalPeakWatts.toLocaleString()} W`;

    const gas = Math.round(res.gasGallons24h * fuelDays * 10) / 10;
    const tanks = Math.round(res.propane20lbTanks24h * fuelDays * 10) / 10;
    if (fuelOut) {
      fuelOut.textContent = res.runningWatts === 0
        ? '0 gal fuel required when idle.'
        : `${fuelDays * 24}h runtime estimate: ~${gas} gal gasoline OR ~${tanks} standard 20-lb propane tanks (at ~50% load) · Inlet: ${res.inletAmps}.`;
    }

    if (staggerOut) {
      staggerOut.hidden = res.staggeredSavingsWatts <= 0;
      if (res.staggeredSavingsWatts > 0) {
        staggerOut.textContent = `Staggered-Start Surge Tip: You selected ${res.motorCount} motor appliances. Never start two large motors on the exact same second—manual circuit staging avoids an extra +${res.staggeredSavingsWatts.toLocaleString()}W double-surge trip.`;
      }
    }
  }

  for (const pBtn of presetBtns) {
    pBtn.addEventListener('click', () => {
      const preset = eng.PRESETS[pBtn.dataset.presetId];
      if (!preset) return;
      activeIds = new Set(preset.ids);
      for (const b of presetBtns) b.setAttribute('aria-pressed', b === pBtn ? 'true' : 'false');
      syncButtonsAndRender();
    });
  }

  for (const dBtn of durBtns) {
    dBtn.addEventListener('click', () => {
      fuelDays = Number(dBtn.dataset.fuelDays) || 1;
      for (const b of durBtns) b.setAttribute('aria-pressed', b === dBtn ? 'true' : 'false');
      syncButtonsAndRender();
    });
  }

  headIn?.addEventListener('input', syncButtonsAndRender);
  buildBreakers();
  syncButtonsAndRender();
})();
