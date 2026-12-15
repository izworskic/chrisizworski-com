(() => {
  'use strict';
  const eng = window.NewEnglandTollsEngine;
  const corSel = document.getElementById('neCorridor');
  const tagSel = document.getElementById('neTag');
  const axSel = document.getElementById('neAxles');
  const rtChk = document.getElementById('neRoundTrip');

  const fareEl = document.getElementById('neFareVal');
  const cashEl = document.getElementById('neCashVal');
  const noteEl = document.getElementById('neNote');

  function render() {
    if (!eng || !corSel) return;
    const res = eng.calculateNewEnglandToll({
      corridorId: corSel.value,
      tagType: tagSel.value,
      axleMultiplier: axSel.value,
      roundTrip: rtChk.checked,
    });
    fareEl.textContent = `$${res.selectedUsd.toFixed(2)}`;
    cashEl.textContent = `$${res.cashTotalUsd.toFixed(2)}`;
    noteEl.textContent = res.note;
  }

  for (const el of [corSel, tagSel, axSel, rtChk]) {
    el?.addEventListener('change', render);
  }
  render();
})();
