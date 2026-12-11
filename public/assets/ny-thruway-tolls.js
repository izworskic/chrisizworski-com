(() => {
  'use strict';
  const eng = window.NyThruwayEngine;
  const routeSel = document.getElementById('nytRoute');
  const customWrap = document.getElementById('nytCustomWrap');
  const milesIn = document.getElementById('nytMiles');
  const classSel = document.getElementById('nytClass');
  const roundChk = document.getElementById('nytRoundTrip');

  const nyEl = document.getElementById('nytEzVal');
  const nonNyEl = document.getElementById('nytNonNyVal');
  const saveEl = document.getElementById('nytSaveVal');
  const noteEl = document.getElementById('nytNote');

  function render() {
    if (!eng || !routeSel) return;
    if (customWrap) customWrap.hidden = routeSel.value !== 'custom';
    const res = eng.calculateNyThruway({
      routeId: routeSel.value,
      customMiles: milesIn.value,
      roundTrip: roundChk.checked,
      axleMultiplier: classSel.value,
    });
    nyEl.textContent = `$${res.nyEzPassUsd.toFixed(2)}`;
    nonNyEl.textContent = `$${res.nonNyRateUsd.toFixed(2)}`;
    saveEl.textContent = `NY E-ZPass saves $${res.savingsUsd.toFixed(2)} (${res.miles} mi${res.roundTrip && !res.oneWayCollectionOnly ? ' × 2 round trip' : ''}).`;
    noteEl.textContent = res.note;
  }

  for (const el of [routeSel, milesIn, classSel, roundChk]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
