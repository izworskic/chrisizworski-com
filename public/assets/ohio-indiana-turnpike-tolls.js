(() => {
  'use strict';

  const eng = window.OhInTurnpikeEngine;
  const scopeSel = document.getElementById('oiScope');
  const dirSel = document.getElementById('oiDir');
  const skyCheck = document.getElementById('oiSkyway');
  const roundCheck = document.getElementById('oiRoundTrip');

  const ezEl = document.getElementById('oiEzVal');
  const cashEl = document.getElementById('oiCashVal');
  const saveEl = document.getElementById('oiSaveVal');
  const ohioEstEl = document.getElementById('oiOhioEst');

  function render() {
    if (!eng || !scopeSel) return;
    const res = eng.calculateOhInTrip({
      scope: scopeSel.value,
      direction: dirSel.value,
      includeSkyway: skyCheck.checked,
      roundTrip: roundCheck.checked,
    });
    ezEl.textContent = `$${res.ezPassUsd.toFixed(2)}`;
    cashEl.textContent = `$${res.cashCardUsd.toFixed(2)}`;
    saveEl.textContent = res.savingsUsd > 0
      ? `E-ZPass / I-PASS saves $${res.savingsUsd.toFixed(2)} (driven primarily by the ~33% Ohio Turnpike transponder discount).`
      : 'Indiana Toll Road charges nearly the same rate for E-ZPass and Cash.';
    if (ohioEstEl) ohioEstEl.hidden = !(res.ohioEstimate && scopeSel.value !== 'indiana-only');
  }

  for (const el of [scopeSel, dirSel, skyCheck, roundCheck]) {
    el?.addEventListener('change', render);
  }
  render();
})();
