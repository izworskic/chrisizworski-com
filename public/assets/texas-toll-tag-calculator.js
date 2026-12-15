(() => {
  'use strict';

  const eng = window.TexasTollEngine;
  const regSel = document.getElementById('txRegion');
  const tagSel = document.getElementById('txTag');
  const baseInput = document.getElementById('txBaseToll');
  const pctInput = document.getElementById('txPct');
  const tripsInput = document.getElementById('txTrips');

  const tagBox = document.getElementById('txTagVerdict');
  const tagHead = document.getElementById('txTagHead');
  const tagDet = document.getElementById('txTagDet');
  const moTagEl = document.getElementById('txMonthlyTag');
  const moMailEl = document.getElementById('txMonthlyMail');
  const perTripEl = document.getElementById('txPerTrip');
  const annualSaveEl = document.getElementById('txAnnualSave');
  const noteEl = document.getElementById('txRegionNote');

  function syncPresetDefaults() {
    if (!eng || !regSel) return;
    const reg = eng.TEXAS_REGIONS.find((r) => r.id === regSel.value) || eng.TEXAS_REGIONS[0];
    baseInput.value = reg.defaultTagTollUsd.toFixed(2);
    pctInput.value = String(reg.defaultSurchargePct);
  }

  function render() {
    if (!eng || !regSel) return;
    const res = eng.calculateTexasTolls({
      regionId: regSel.value,
      baseTagTollUsd: baseInput.value,
      surchargePct: pctInput.value,
      tripsPerMonth: tripsInput.value,
      tagId: tagSel.value,
    });

    tagBox.dataset.ok = String(res.tagCheck.accepted);
    tagHead.textContent = res.tagCheck.headline;
    tagDet.textContent = res.tagCheck.detail;

    moTagEl.textContent = `$${res.monthlyTagUsd.toFixed(2)}`;
    moMailEl.textContent = `$${res.monthlyMailUsd.toFixed(2)}`;
    perTripEl.textContent = `$${res.perTripTagUsd.toFixed(2)} vs $${res.perTripMailUsd.toFixed(2)}`;
    annualSaveEl.textContent = `$${res.annualSavingsUsd.toFixed(2)}/yr`;
    noteEl.textContent = res.note;
  }

  regSel?.addEventListener('change', () => {
    syncPresetDefaults();
    render();
  });
  for (const el of [tagSel, baseInput, pctInput, tripsInput]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }

  syncPresetDefaults();
  render();
})();
