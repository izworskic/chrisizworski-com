(() => {
  'use strict';

  const eng = window.LawnCalcEngine;
  const sqInput = document.getElementById('lcSqFt');
  const targetNInput = document.getElementById('lcTargetN');
  const npkNInput = document.getElementById('lcN');
  const npkPInput = document.getElementById('lcP');
  const npkKInput = document.getElementById('lcK');
  const fertBagInput = document.getElementById('lcFertBag');

  const grassSel = document.getElementById('lcGrass');
  const seedModeSel = document.getElementById('lcSeedMode');
  const seedBagInput = document.getElementById('lcSeedBag');
  const topDepthInput = document.getElementById('lcDepth');

  const fertLbEl = document.getElementById('lcFertLb');
  const fertBagsEl = document.getElementById('lcFertBags');
  const fertNoteEl = document.getElementById('lcFertNote');
  const fertNoteBox = document.getElementById('lcFertBox');

  const seedLbEl = document.getElementById('lcSeedLb');
  const seedBagsEl = document.getElementById('lcSeedBags');
  const topYardsEl = document.getElementById('lcTopYards');
  const topBagsEl = document.getElementById('lcTopBags');

  function render() {
    if (!eng || !sqInput) return;
    const sqFt = sqInput.value;

    const f = eng.calculateFertilizer({
      sqFt,
      targetNitrogenPer1k: targetNInput.value,
      npkN: npkNInput.value,
      npkP: npkPInput.value,
      npkK: npkKInput.value,
      bagWeightLb: fertBagInput.value,
    });
    fertLbEl.textContent = `${f.totalProductLb} lb (${f.lbPer1k} lb / 1k sq ft)`;
    fertBagsEl.textContent = `${f.bagsNeeded} bag(s)`;
    fertNoteEl.textContent = `${f.note} Delivers ${f.pDeliveredPer1k} lb P₂O₅ and ${f.kDeliveredPer1k} lb K₂O per 1,000 sq ft.`;
    fertNoteBox.className = f.burnRisk ? 'metric-box warn' : 'metric-box win';

    const s = eng.calculateSeed({
      sqFt,
      grassId: grassSel.value,
      mode: seedModeSel.value,
      bagWeightLb: seedBagInput.value,
    });
    seedLbEl.textContent = `${s.totalSeedLb} lb (${s.ratePer1k} lb / 1k)`;
    seedBagsEl.textContent = `${s.bagsNeeded} bag(s)`;

    const t = eng.calculateTopsoil({
      sqFt,
      depthInches: topDepthInput.value,
    });
    topYardsEl.textContent = `${t.cubicYards} yd³ (${t.cubicFeet} ft³)`;
    topBagsEl.textContent = `${t.bags40Lb} × 0.75 ft³ bags`;
  }

  for (const el of [sqInput, targetNInput, npkNInput, npkPInput, npkKInput, fertBagInput, grassSel, seedModeSel, seedBagInput, topDepthInput]) {
    el?.addEventListener('input', render);
    el?.addEventListener('change', render);
  }
  render();
})();
