(() => {
  'use strict';
  const eng = window.SoCalFastrakEngine;
  const corSel = document.getElementById('scCorridor');
  const tagChk = document.getElementById('scTag');
  const flexChk = document.getElementById('scFlex');
  const rtChk = document.getElementById('scRoundTrip');

  const fareEl = document.getElementById('scFareVal');
  const altEl = document.getElementById('scAltVal');
  const statusEl = document.getElementById('scStatusVal');
  const noteEl = document.getElementById('scNote');

  function render() {
    if (!eng || !corSel) return;
    const res = eng.calculateSoCalFastrak({
      corridorId: corSel.value,
      hasFastrak: tagChk.checked,
      hasFlex3Plus: flexChk.checked,
      roundTrip: rtChk.checked,
    });
    fareEl.textContent = `$${res.totalUsd.toFixed(2)}`;
    altEl.textContent = `$${res.altPlateUsd.toFixed(2)}`;
    statusEl.textContent = `${res.status}${res.savingsUsd > 0 ? ` — saves $${res.savingsUsd.toFixed(2)}` : ''}`;
    noteEl.textContent = res.note;
  }

  for (const el of [corSel, tagChk, flexChk, rtChk]) {
    el?.addEventListener('change', render);
  }
  render();
})();
