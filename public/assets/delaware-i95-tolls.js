(() => {
  'use strict';
  const eng = window.DelawareTollsEngine;
  const routeSel = document.getElementById('deRoute');
  const dirSel = document.getElementById('deDir');
  const axleSel = document.getElementById('deAxles');
  const paySel = document.getElementById('dePay');
  const roundChk = document.getElementById('deRoundTrip');

  const totalEl = document.getElementById('deTotalVal');
  const rtEl = document.getElementById('deRtVal');
  const noteEl = document.getElementById('deNote');

  function render() {
    if (!eng || !routeSel) return;
    const res = eng.calculateDelawareTolls({
      routeId: routeSel.value,
      direction: dirSel.value,
      axles: axleSel.value,
      payment: paySel ? paySel.value : 'ezpass',
      roundTrip: roundChk.checked,
    });
    totalEl.textContent = `$${res.totalUsd.toFixed(2)}`;
    rtEl.textContent = `$${res.roundTripUsd.toFixed(2)}`;
    noteEl.textContent = res.note;
  }

  for (const el of [routeSel, dirSel, axleSel, paySel, roundChk]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
