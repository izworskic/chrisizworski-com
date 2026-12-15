(() => {
  'use strict';

  const eng = window.RoofSnowEngine;
  const depthIn = document.getElementById('rsDepth');
  const densSel = document.getElementById('rsDensity');
  const sqftIn = document.getElementById('rsSqft');
  const pitchSel = document.getElementById('rsPitch');

  const psfEl = document.getElementById('rsPsfVal');
  const tonsEl = document.getElementById('rsTonsVal');
  const statusEl = document.getElementById('rsStatus');
  const resultEl = document.getElementById('rsResult');
  const titleEl = document.getElementById('rsResultTitle');
  const cycEl = document.getElementById('rsCyclesVal');
  const bannerEl = document.getElementById('rsBanner');
  const bannerHeadEl = document.getElementById('rsBannerHead');
  const bannerDetEl = document.getElementById('rsBannerDet');
  const daysBody = document.getElementById('rsDaysBody');

  function renderLoad() {
    if (!eng || !depthIn) return;
    const res = eng.calculateRoofSnowLoad({
      depthInches: depthIn.value,
      densityId: densSel.value,
      roofSqft: sqftIn.value,
      pitch: pitchSel.value,
    });
    psfEl.textContent = `${res.psf} psf`;
    tonsEl.textContent = `${res.totalTons} tons (${res.totalLbs.toLocaleString()} lbs)`;
    bannerEl.dataset.level = res.riskBand;
    bannerHeadEl.textContent = `Current Roof Load: ${res.psf} lb/sq ft (${res.riskBand.replace(/_/g, ' ')})`;
    bannerDetEl.textContent = res.advice;
  }

  for (const el of [depthIn, densSel, sqftIn, pitchSel]) {
    el?.addEventListener('change', renderLoad);
    el?.addEventListener('input', renderLoad);
  }
  renderLoad();

  window.CizZipSpots?.bind({
    storageKey: 'ciz:roof-snow:spots:v1',
    form: document.getElementById('rsForm'),
    placeInput: document.getElementById('rsPlace'),
    locateBtn: document.getElementById('rsLocate'),
    statusEl,
    savedBox: document.getElementById('savedSpotsBox'),
    onResolve: async (label, lat, lon) => {
      statusEl.textContent = `Checking live 7-day NWS freeze-thaw cycles for ${label}…`;
      try {
        const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
        const r = await fetch(`/api/roof-snow-risk?${q.toString()}`, { headers: { Accept: 'application/json' } });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Roof snow forecast failed');
        resultEl.hidden = false;
        titleEl.textContent = `${label || 'Your U.S. location'} — 7-Day NWS Ice-Dam Forecast`;
        cycEl.textContent = `${body.iceDam?.freezeThawCount || 0} freeze-thaw swings`;
        statusEl.textContent = body.iceDam?.summary || '';
        daysBody.replaceChildren();
        for (const d of body.iceDam?.days || []) {
          const tr = document.createElement('tr');
          const cells = [d.name, `${d.hi}°F / ${d.lo}°F`, d.freezeThaw ? 'Freeze-Thaw' : 'Steady', d.rainOnSnow ? 'Rain/Mix Watch' : 'Dry/Snow'];
          cells.forEach((txt, i) => {
            const c = document.createElement(i === 0 ? 'th' : 'td');
            if (i === 0) c.scope = 'row';
            c.textContent = txt;
            tr.appendChild(c);
          });
          daysBody.appendChild(tr);
        }
        return true;
      } catch (err) {
        statusEl.textContent = err.message || 'NWS 7-day freeze-thaw forecast unavailable.';
        return false;
      }
    },
  });
})();
