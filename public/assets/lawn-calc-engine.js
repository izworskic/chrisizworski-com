((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LawnCalcEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const SEED_RATES = {
    'tall-fescue': { name: 'Tall Fescue', newLbPer1k: 7.0, overseedLbPer1k: 4.0 },
    'kentucky-bluegrass': { name: 'Kentucky Bluegrass', newLbPer1k: 2.5, overseedLbPer1k: 1.5 },
    'perennial-ryegrass': { name: 'Perennial Ryegrass', newLbPer1k: 8.0, overseedLbPer1k: 4.5 },
    'fine-fescue': { name: 'Fine Fescue', newLbPer1k: 4.5, overseedLbPer1k: 2.5 },
    bermuda: { name: 'Bermudagrass (hulled seed)', newLbPer1k: 2.5, overseedLbPer1k: 1.5 },
    zoysia: { name: 'Zoysiagrass', newLbPer1k: 2.5, overseedLbPer1k: 1.5 },
  };

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function calculateFertilizer({
    sqFt = 5000,
    targetNitrogenPer1k = 0.75,
    npkN = 24,
    npkP = 0,
    npkK = 10,
    bagWeightLb = 15,
  } = {}) {
    const area = Math.max(100, Math.min(500000, Number(sqFt) || 1000));
    const targetN = Math.max(0.1, Math.min(3.0, Number(targetNitrogenPer1k) || 0.75));
    const nPct = Math.max(1, Math.min(60, Number(npkN) || 24));
    const pPct = Math.max(0, Math.min(60, Number(npkP) || 0));
    const kPct = Math.max(0, Math.min(60, Number(npkK) || 0));
    const bagLb = Math.max(1, Math.min(100, Number(bagWeightLb) || 15));

    const areaK = area / 1000;
    const totalNNeededLb = areaK * targetN;
    const totalProductLb = round2(totalNNeededLb / (nPct / 100));
    const bagsNeeded = Math.ceil(totalProductLb / bagLb);
    const lbPer1k = round2(totalProductLb / areaK);
    const pDeliveredPer1k = round2(lbPer1k * (pPct / 100));
    const kDeliveredPer1k = round2(lbPer1k * (kPct / 100));
    const burnRisk = targetN > 1.0;

    return {
      sqFt: area,
      targetNitrogenPer1k: targetN,
      totalProductLb,
      lbPer1k,
      bagWeightLb: bagLb,
      bagsNeeded,
      pDeliveredPer1k,
      kDeliveredPer1k,
      burnRisk,
      note: burnRisk
        ? 'Caution: > 1.0 lb actual Nitrogen per 1,000 sq ft in one pass increases fertilizer burn risk unless slow-release controlled nitrogen is used.'
        : 'Safe single-application Nitrogen rate (<= 1.0 lb N / 1,000 sq ft). Water in lightly or apply before mild rain.',
    };
  }

  function calculateSeed({
    sqFt = 5000,
    grassId = 'tall-fescue',
    mode = 'overseed', // 'overseed', 'new_lawn'
    bagWeightLb = 20,
  } = {}) {
    const area = Math.max(100, Math.min(500000, Number(sqFt) || 1000));
    const prof = SEED_RATES[grassId] || SEED_RATES['tall-fescue'];
    const ratePer1k = mode === 'new_lawn' ? prof.newLbPer1k : prof.overseedLbPer1k;
    const bagLb = Math.max(1, Math.min(100, Number(bagWeightLb) || 20));
    const totalSeedLb = round2((area / 1000) * ratePer1k);
    const bagsNeeded = Math.ceil(totalSeedLb / bagLb);

    return {
      grassName: prof.name,
      mode,
      ratePer1k,
      totalSeedLb,
      bagWeightLb: bagLb,
      bagsNeeded,
    };
  }

  function calculateTopsoil({ sqFt = 5000, depthInches = 0.5 } = {}) {
    const area = Math.max(50, Math.min(500000, Number(sqFt) || 1000));
    const depth = Math.max(0.125, Math.min(12, Number(depthInches) || 0.5));
    const cubicFeet = round2(area * (depth / 12));
    const cubicYards = round2(cubicFeet / 27);
    const bags40Lb = Math.ceil(cubicFeet / 0.75); // standard 0.75 cu ft bag
    return {
      sqFt: area,
      depthInches: depth,
      cubicFeet,
      cubicYards,
      bags40Lb,
    };
  }

  return {
    SEED_RATES,
    calculateFertilizer,
    calculateSeed,
    calculateTopsoil,
  };
});
