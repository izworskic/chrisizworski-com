(() => {
  'use strict';
  const eng = window.MulchGravelEngine;
  const ids = ['mgSqft', 'mgDepth', 'mgMat', 'mgBulkPrice', 'mgBagPrice', 'mgWaste'];
  const el = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));

  const ydEl = document.getElementById('mgYdVal');
  const bagEl = document.getElementById('mgBagVal');
  const tonEl = document.getElementById('mgTonVal');
  const costEl = document.getElementById('mgCostVal');

  function render() {
    if (!eng || !el.mgSqft) return;
    const res = eng.calculateLandscapeMaterial({
      sqft: el.mgSqft.value,
      depthInches: el.mgDepth.value,
      materialId: el.mgMat.value,
      bulkPricePerYard: el.mgBulkPrice.value,
      bagPrice: el.mgBagPrice.value,
      wastePct: el.mgWaste.value,
    });
    ydEl.textContent = `${res.cubicYards} yd³ (${res.cubicFeet} ft³)`;
    bagEl.textContent = `${res.bagsCount} ${res.bagLabel}`;
    tonEl.textContent = `~${res.tons} short tons (${res.materialLabel})`;
    costEl.textContent = `Bulk $${res.bulkCostUsd.toFixed(2)} vs. Bagged $${res.baggedCostUsd.toFixed(2)} (${res.cheaperOption} wins before delivery fees).`;
  }

  for (const node of Object.values(el)) {
    node?.addEventListener('change', render);
    node?.addEventListener('input', render);
  }
  render();
})();
