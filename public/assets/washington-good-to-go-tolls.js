(() => {
  'use strict';
  const eng = window.WaGoodToGoEngine;
  const corSel = document.getElementById('waCorridor');
  const paySel = document.getElementById('waPay');
  const hovChk = document.getElementById('waHov');
  const rtChk = document.getElementById('waRoundTrip');

  const fareEl = document.getElementById('waFareVal');
  const mailEl = document.getElementById('waMailVal');
  const noteEl = document.getElementById('waNote');

  function render() {
    if (!eng || !corSel) return;
    const res = eng.calculateWaToll({
      corridorId: corSel.value,
      paymentMethod: paySel.value,
      hovQualified: hovChk.checked,
      roundTrip: rtChk.checked,
    });
    fareEl.textContent = `$${res.totalUsd.toFixed(2)}`;
    mailEl.textContent = `$${res.payByMailUsd.toFixed(2)}`;
    noteEl.textContent = res.note;
  }

  for (const el of [corSel, paySel, hovChk, rtChk]) {
    el?.addEventListener('change', render);
  }
  render();
})();
