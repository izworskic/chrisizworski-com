(() => {
  'use strict';
  const eng = window.VirginiaTollsEngine;
  const corSel = document.getElementById('vaCorridor');
  const occSel = document.getElementById('vaOcc');
  const flexChk = document.getElementById('vaFlex');
  const trafSel = document.getElementById('vaTraffic');
  const roundChk = document.getElementById('vaRoundTrip');

  const estEl = document.getElementById('vaEstVal');
  const rangeEl = document.getElementById('vaRangeVal');
  const noteEl = document.getElementById('vaNote');

  function render() {
    if (!eng || !corSel) return;
    const res = eng.calculateVirginiaToll({
      corridorId: corSel.value,
      occupants: occSel.value,
      hasFlex: flexChk.checked,
      trafficLevel: trafSel.value,
      roundTrip: roundChk.checked,
    });
    estEl.textContent = `$${res.estimatedUsd.toFixed(2)}`;
    rangeEl.textContent = res.rangeText;
    noteEl.textContent = res.warning;
  }

  for (const el of [corSel, occSel, flexChk, trafSel, roundChk]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
