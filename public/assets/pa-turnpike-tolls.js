(() => {
  'use strict';

  const eng = window.PaTurnpikeEngine;
  const routeSel = document.getElementById('paRoute');
  const customWrap = document.getElementById('paCustomWrap');
  const customInput = document.getElementById('paMiles');
  const classSel = document.getElementById('paClass');
  const roundCheck = document.getElementById('paRoundTrip');

  const ezEl = document.getElementById('paEzVal');
  const tbpEl = document.getElementById('paTbpVal');
  const saveEl = document.getElementById('paSaveVal');
  const noteEl = document.getElementById('paNote');

  function render() {
    if (!eng || !routeSel) return;
    if (customWrap) customWrap.hidden = routeSel.value !== 'custom';
    const res = eng.calculatePaTurnpike({
      routeId: routeSel.value,
      customMiles: customInput.value,
      roundTrip: roundCheck.checked,
      axleMultiplier: classSel.value,
    });
    ezEl.textContent = `$${res.ezPassUsd.toFixed(2)}`;
    tbpEl.textContent = `$${res.tollByPlateUsd.toFixed(2)}`;
    saveEl.textContent = `E-ZPass saves $${res.savingsUsd.toFixed(2)} (${res.miles} mi${res.roundTrip ? ' × 2 round trip' : ''}).`;
    noteEl.textContent = res.note;
  }

  for (const el of [routeSel, customInput, classSel, roundCheck]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
