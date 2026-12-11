((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LawnLimeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  // Pounds per 1,000 sq ft per 1.0 pH unit change (university turf extension approximations)
  const SOIL_BUFFER = {
    sandy: { label: 'Sandy soil (low CEC buffer)', limeLbsPer1pH: 40, sulfurLbsPer1pH: 10 },
    loam: { label: 'Loam / silt loam (medium buffer)', limeLbsPer1pH: 65, sulfurLbsPer1pH: 18 },
    clay: { label: 'Clay / high organic (heavy buffer)', limeLbsPer1pH: 90, sulfurLbsPer1pH: 26 },
  };

  function calculateSoilPhAmendment({
    currentPh = 5.6,
    targetPh = 6.5,
    soilTexture = 'loam',
    lawnSqft = 5000,
  } = {}) {
    const cur = Math.min(8.8, Math.max(4.0, Number(currentPh) || 5.6));
    const tgt = Math.min(7.5, Math.max(5.0, Number(targetPh) || 6.5));
    const area = Math.min(200000, Math.max(100, Number(lawnSqft) || 5000));
    const buf = SOIL_BUFFER[soilTexture] || SOIL_BUFFER.loam;

    const delta = tgt - cur;
    if (Math.abs(delta) < 0.15) {
      return {
        amendment: 'None needed',
        lbsPer1k: 0,
        totalLbs: 0,
        bags40lb: 0,
        needsSplit: false,
        applicationsNeeded: 0,
        note: `Current soil pH (${cur}) is already close to target (${tgt}). Save money and skip lime/sulfur.`,
      };
    }

    if (delta > 0) {
      const lbsPer1k = Math.round(delta * buf.limeLbsPer1pH * 10) / 10;
      const totalLbs = Math.round((area / 1000) * lbsPer1k);
      const bags40lb = Math.ceil(totalLbs / 40);
      const needsSplit = lbsPer1k > 50;
      const applicationsNeeded = needsSplit ? Math.ceil(lbsPer1k / 50) : 1;
      return {
        amendment: 'Pelletized / Dolomitic Limestone',
        lbsPer1k,
        totalLbs,
        bags40lb,
        needsSplit,
        applicationsNeeded,
        note: needsSplit
          ? `Rate (${lbsPer1k} lb/1,000 sq ft) exceeds the 50 lb/1k single-pass cap — split into ${applicationsNeeded} applications 2–4 months apart (spring + fall) to avoid surface salt crusting.`
          : `Single-pass safe rate (${lbsPer1k} lb/1,000 sq ft <= 50 lb cap). Water lightly after spreading.`,
      };
    }

    // Lower pH with elemental sulfur (capped tightly at 5-10 lb/1k per pass)
    const drop = Math.abs(delta);
    const lbsPer1k = Math.round(drop * buf.sulfurLbsPer1pH * 10) / 10;
    const totalLbs = Math.round((area / 1000) * lbsPer1k);
    const bags40lb = Math.ceil(totalLbs / 40);
    const needsSplit = lbsPer1k > 5;
    const applicationsNeeded = needsSplit ? Math.ceil(lbsPer1k / 5) : 1;

    return {
      amendment: 'Elemental Sulfur (lower alkaline pH)',
      lbsPer1k,
      totalLbs,
      bags40lb,
      needsSplit,
      applicationsNeeded,
      note: needsSplit
        ? `Exceeds the 5 lb/1,000 sq ft single-application sulfur limit for lawns mowed 2 inches or higher (Purdue Turfgrass Science) — split across ${applicationsNeeded} passes spaced 60+ days apart.`
        : 'Apply evenly and irrigate cleanly to avoid leaf scorching.',
    };
  }

  return { SOIL_BUFFER, calculateSoilPhAmendment };
});
