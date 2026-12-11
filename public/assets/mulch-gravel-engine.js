((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MulchGravelEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const MATERIALS = {
    'hardwood-mulch': { label: 'Shredded Hardwood / Bark Mulch', tonsPerYard: 0.35, bagCuFt: 2.0, bagLabel: '2 cu ft mulch bags' },
    'pea-gravel': { label: 'Pea Gravel (3/8" – 1/2")', tonsPerYard: 1.35, bagCuFt: 0.5, bagLabel: '0.5 cu ft gravel bags' },
    'crushed-limestone': { label: 'Crushed Limestone / #57 Drive Base', tonsPerYard: 1.4, bagCuFt: 0.5, bagLabel: '0.5 cu ft stone bags' },
    'river-rock': { label: 'Decorative River Rock', tonsPerYard: 1.35, bagCuFt: 0.5, bagLabel: '0.5 cu ft rock bags' },
    'masonry-sand': { label: 'Masonry / Paver Base Sand', tonsPerYard: 1.35, bagCuFt: 0.5, bagLabel: '0.5 cu ft sand bags' },
  };

  function calculateLandscapeMaterial({
    sqft = 600,
    depthInches = 3,
    materialId = 'hardwood-mulch',
    bulkPricePerYard = 42,
    bagPrice = 4.25,
    wastePct = 5,
  } = {}) {
    const mat = MATERIALS[materialId] || MATERIALS['hardwood-mulch'];
    const area = Math.min(200000, Math.max(10, Number(sqft) || 600));
    const depth = Math.min(36, Math.max(0.5, Number(depthInches) || 3));
    const wasteMult = 1 + Math.min(30, Math.max(0, Number(wastePct) || 0)) / 100;

    const cubicFeet = Math.round(area * (depth / 12) * wasteMult * 100) / 100;
    const cubicYards = Math.round((cubicFeet / 27) * 100) / 100;
    const tons = Math.round(cubicYards * mat.tonsPerYard * 100) / 100;
    const bagsCount = Math.ceil(cubicFeet / mat.bagCuFt);

    const bulkCostUsd = Math.round(cubicYards * Math.max(0, Number(bulkPricePerYard) || 0) * 100) / 100;
    const baggedCostUsd = Math.round(bagsCount * Math.max(0, Number(bagPrice) || 0) * 100) / 100;

    return {
      materialId,
      materialLabel: mat.label,
      cubicFeet,
      cubicYards,
      tons,
      bagsCount,
      bagLabel: mat.bagLabel,
      bulkCostUsd,
      baggedCostUsd,
      cheaperOption: bulkCostUsd <= baggedCostUsd ? 'Bulk yardage' : 'Bagged retail',
    };
  }

  return { MATERIALS, calculateLandscapeMaterial };
});
