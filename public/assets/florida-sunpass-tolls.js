(() => {
  'use strict';

  const calc = window.FloridaSunPass;
  const corrSel = document.getElementById('flCorridor');
  const customWrap = document.getElementById('flCustomWrap');
  const customInput = document.getElementById('flCustomToll');
  const roundCheck = document.getElementById('flRoundTrip');
  const daysInput = document.getElementById('flDays');
  const rentalFeeInput = document.getElementById('flRentalFee');
  const ezPassCheck = document.getElementById('flEzPass');

  const elecEl = document.getElementById('flElecTotal');
  const miniEl = document.getElementById('flMiniTotal');
  const tbpEl = document.getElementById('flTbpTotal');
  const rentalEl = document.getElementById('flRentalTotal');
  const bestEl = document.getElementById('flBestOption');
  const noteEl = document.getElementById('flNote');
  const ezNoteEl = document.getElementById('flEzNote');

  function render() {
    if (!calc || !corrSel) return;
    if (customWrap) customWrap.hidden = corrSel.value !== 'custom';
    const res = calc.calculateFloridaTolls({
      corridorId: corrSel.value,
      customSunpassUsd: customInput.value,
      roundTrip: roundCheck.checked,
      tripDays: daysInput.value,
      rentalDailyFee: rentalFeeInput.value,
      hasEzPass: ezPassCheck.checked,
    });

    elecEl.textContent = `$${res.electronicTotal.toFixed(2)}`;
    miniEl.textContent = `$${res.sunpassMiniTotal.toFixed(2)}`;
    tbpEl.textContent = `$${res.tbpTotal.toFixed(2)}`;
    rentalEl.textContent = `$${res.rentalTotal.toFixed(2)}`;
    bestEl.textContent = `Best choice: ${res.bestOption}${res.savingsVsRental > 0 ? ` — saves $${res.savingsVsRental.toFixed(2)} vs. rental car program` : ''}.`;
    noteEl.textContent = res.corridor.note;
    ezNoteEl.textContent = res.ezPassNote;
  }

  for (const el of [corrSel, customInput, roundCheck, daysInput, rentalFeeInput, ezPassCheck]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
