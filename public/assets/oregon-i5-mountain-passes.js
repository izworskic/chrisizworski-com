(() => {
  'use strict';

  const eng = window.OregonPassesEngine;
  const signSel = document.getElementById('orSign');
  const drvSel = document.getElementById('orDrive');
  const tireSel = document.getElementById('orTire');
  const chChk = document.getElementById('orChains');
  const towChk = document.getElementById('orTow');

  const compBanner = document.getElementById('orCompBanner');
  const compHead = document.getElementById('orCompHead');
  const compDet = document.getElementById('orCompDet');

  const sigHead = document.getElementById('orWxHead');
  const sigDet = document.getElementById('orWxDet');
  const fcBody = document.getElementById('orFcBody');

  function renderCompliance() {
    if (!eng || !signSel) return;
    const res = eng.evaluateOdotCompliance({
      odotSign: signSel.value,
      driveType: drvSel.value,
      tireType: tireSel.value,
      carryingChains: chChk.checked,
      gvwOver10kOrTowing: towChk.checked,
    });
    if (compBanner) compBanner.dataset.level = res.level;
    compHead.textContent = res.headline;
    compDet.textContent = res.detail;
  }

  for (const el of [signSel, drvSel, tireSel, chChk, towChk]) {
    el?.addEventListener('change', renderCompliance);
  }
  renderCompliance();

  fetch('/api/oregon-passes-status', { headers: { Accept: 'application/json' } })
    .then((r) => r.json())
    .then((data) => {
      if (sigHead) sigHead.textContent = data.weatherSignal?.label || 'NWS Forecast Loaded';
      if (sigDet) sigDet.textContent = data.weatherSignal?.summary || '';
      if (fcBody && Array.isArray(data.forecasts)) {
        fcBody.replaceChildren();
        for (const f of data.forecasts) {
          const tr = document.createElement('tr');
          const cells = [f.label, `${f.tempF ?? '—'}°F (${f.name})`, f.windSpeed || '—', f.shortForecast || '—'];
          cells.forEach((txt, i) => {
            const c = document.createElement(i === 0 ? 'th' : 'td');
            if (i === 0) c.scope = 'row';
            c.textContent = txt;
            tr.appendChild(c);
          });
          fcBody.appendChild(tr);
        }
      }
    })
    .catch(() => {
      if (sigHead) sigHead.textContent = 'Check ODOT TripCheck for live pass conditions';
    });
})();
