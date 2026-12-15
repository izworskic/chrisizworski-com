(() => {
  'use strict';
  const eng = window.PlainsTollsEngine;
  const corSel = document.getElementById('plCorridor');
  const axSel = document.getElementById('plClass');
  const rtChk = document.getElementById('plRoundTrip');

  const tagEl = document.getElementById('plTagVal');
  const plateEl = document.getElementById('plPlateVal');
  const saveEl = document.getElementById('plSaveVal');
  const noteEl = document.getElementById('plNote');

  function render() {
    if (!eng || !corSel) return;
    const res = eng.calculatePlainsToll({
      corridorId: corSel.value,
      axleMultiplier: axSel.value,
      roundTrip: rtChk.checked,
    });
    tagEl.textContent = `$${res.tagUsd.toFixed(2)}`;
    plateEl.textContent = `$${res.plateUsd.toFixed(2)}`;
    saveEl.textContent = `Compatible transponder saves $${res.savingsUsd.toFixed(2)} vs. license-plate billing${res.roundTrip ? ' (round trip)' : ''}.`;
    noteEl.textContent = res.note;
  }

  for (const el of [corSel, axSel, rtChk]) {
    el?.addEventListener('change', render);
  }
  render();
})();
