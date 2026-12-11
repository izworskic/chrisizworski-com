(() => {
  'use strict';
  const eng = window.MassPikeEngine;
  const routeSel = document.getElementById('mpRoute');
  const customWrap = document.getElementById('mpCustomWrap');
  const milesIn = document.getElementById('mpMiles');
  const classSel = document.getElementById('mpClass');
  const roundChk = document.getElementById('mpRoundTrip');

  const maEl = document.getElementById('mpMaVal');
  const otherEl = document.getElementById('mpOtherVal');
  const pbpEl = document.getElementById('mpPbpVal');
  const saveEl = document.getElementById('mpSaveVal');
  const noteEl = document.getElementById('mpNote');

  function render() {
    if (!eng || !routeSel) return;
    if (customWrap) customWrap.hidden = routeSel.value !== 'custom';
    const res = eng.calculateMassPike({
      routeId: routeSel.value,
      customMiles: milesIn.value,
      roundTrip: roundChk.checked,
      axleMultiplier: classSel.value,
    });
    maEl.textContent = `$${res.ezMaUsd.toFixed(2)}`;
    otherEl.textContent = `$${res.ezOtherUsd.toFixed(2)}`;
    pbpEl.textContent = `$${res.payByPlateUsd.toFixed(2)}`;
    saveEl.textContent = `E-ZPass MA saves $${res.savingsUsd.toFixed(2)} vs. Pay By Plate (${res.miles} mi${res.roundTrip ? ' × 2 round trip' : ''}).`;
    noteEl.textContent = res.note;
  }

  for (const el of [routeSel, milesIn, classSel, roundChk]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
