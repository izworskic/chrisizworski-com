(() => {
  'use strict';
  const eng = window.GaNcTollsEngine;
  const corSel = document.getElementById('gnCorridor');
  const tagChk = document.getElementById('gnHasTag');
  const hovChk = document.getElementById('gnHov3');
  const decChk = document.getElementById('gnHovTag');
  const rtChk = document.getElementById('gnRoundTrip');

  const fareEl = document.getElementById('gnFareVal');
  const statusEl = document.getElementById('gnStatusVal');
  const noteEl = document.getElementById('gnNote');

  function render() {
    if (!eng || !corSel) return;
    const res = eng.calculateGaNcToll({
      corridorId: corSel.value,
      hasTag: tagChk.checked,
      hov3Plus: hovChk.checked,
      hasHovDeclaredTag: decChk.checked,
      roundTrip: rtChk.checked,
    });
    fareEl.textContent = `$${res.fareUsd.toFixed(2)}`;
    statusEl.textContent = res.tagRequiredViolationRisk ? 'Tag Required (Violation Risk)' : res.fareUsd === 0 ? 'HOV-3+ Free' : tagChk.checked ? 'Transponder Rate' : 'Bill by Mail';
    noteEl.textContent = res.note;
  }

  for (const el of [corSel, tagChk, hovChk, decChk, rtChk]) {
    el?.addEventListener('change', render);
  }
  render();
})();
