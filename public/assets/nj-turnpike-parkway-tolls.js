(() => {
  'use strict';

  const eng = window.NjTurnpikeEngine;
  const routeSel = document.getElementById('njRoute');
  const customWrap = document.getElementById('njCustomWrap');
  const customInput = document.getElementById('njCustomPeak');
  const tagSel = document.getElementById('njTagOrigin');
  const periodSel = document.getElementById('njPeriod');
  const roundCheck = document.getElementById('njRoundTrip');

  const totalEl = document.getElementById('njTotalVal');
  const verdictEl = document.getElementById('njVerdict');
  const offEl = document.getElementById('njOffPeak');
  const stdEl = document.getElementById('njStdEz');
  const cashEl = document.getElementById('njCash');
  const noteEl = document.getElementById('njNote');

  function render() {
    if (!eng || !routeSel) return;
    if (customWrap) customWrap.hidden = routeSel.value !== 'custom';
    const res = eng.calculateNjToll({
      routeId: routeSel.value,
      customPeakUsd: customInput.value,
      tagOrigin: tagSel.value,
      period: periodSel.value,
      roundTrip: roundCheck.checked,
    });
    totalEl.textContent = `$${res.totalUsd.toFixed(2)}`;
    verdictEl.textContent = res.verdictHeadline;
    offEl.textContent = `$${res.njOffPeakTotal.toFixed(2)}`;
    stdEl.textContent = `$${res.standardEzTotal.toFixed(2)}`;
    cashEl.textContent = `$${res.cashTotal.toFixed(2)}`;
    noteEl.textContent = res.note;
  }

  for (const el of [routeSel, customInput, tagSel, periodSel, roundCheck]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
