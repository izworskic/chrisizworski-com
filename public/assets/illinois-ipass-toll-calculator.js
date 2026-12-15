(() => {
  'use strict';

  const eng = window.IllinoisTollEngine;
  const plazasInput = document.getElementById('ilPlazas');
  const avgInput = document.getElementById('ilAvgPlaza');
  const paySel = document.getElementById('ilPayMode');
  const daysInput = document.getElementById('ilDays');
  const daysWrap = document.getElementById('ilDaysWrap');
  const skywayCheck = document.getElementById('ilSkyway');
  const roundCheck = document.getElementById('ilRoundTrip');

  const twVal = document.getElementById('ilTwTotal');
  const skyVal = document.getElementById('ilSkyTotal');
  const totVal = document.getElementById('ilGrandTotal');
  const graceBox = document.getElementById('ilGraceBox');
  const graceHead = document.getElementById('ilGraceHead');
  const graceDet = document.getElementById('ilGraceDet');

  function render() {
    if (!eng || !plazasInput) return;
    if (daysWrap) daysWrap.hidden = paySel.value !== 'pay_by_plate';
    const res = eng.calculateIllinoisTrip({
      includeSkyway: skywayCheck.checked,
      tollwayPlazas: plazasInput.value,
      avgPlazaUsd: avgInput.value,
      roundTrip: roundCheck.checked,
      paymentMode: paySel.value,
      daysSinceTravel: daysInput.value,
    });
    twVal.textContent = `$${res.tollwayTotal.toFixed(2)}`;
    skyVal.textContent = `$${res.skywayTotal.toFixed(2)}`;
    totVal.textContent = `$${res.totalTripUsd.toFixed(2)}`;
    graceBox.dataset.status = res.graceStatus;
    graceHead.textContent = res.graceHeadline;
    graceDet.textContent = res.graceDetail;
  }

  for (const el of [plazasInput, avgInput, paySel, daysInput, skywayCheck, roundCheck]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
