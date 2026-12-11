((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GeneratorSizingEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const APPLIANCES = [
    { id: 'furnace', label: 'Gas/Propane Furnace Blower Fan', runW: 800, surgeW: 1600, defaultOn: true },
    { id: 'fridge', label: 'Refrigerator / Freezer Combo', runW: 600, surgeW: 1400, defaultOn: true },
    { id: 'sump', label: 'Basement Sump Pump (1/2 HP)', runW: 1000, surgeW: 2000, defaultOn: true },
    { id: 'well-pump', label: 'Submersible Well Pump (3/4 HP, 240V)', runW: 1200, surgeW: 2400, defaultOn: false },
    { id: 'freezer', label: 'Chest / Deep Freezer', runW: 350, surgeW: 900, defaultOn: false },
    { id: 'lights-wifi', label: 'Wi-Fi Router, Phones & LED Lights', runW: 400, surgeW: 0, defaultOn: true },
    { id: 'microwave', label: 'Microwave / Toaster / Coffee Maker', runW: 1200, surgeW: 0, defaultOn: false },
    { id: 'window-ac', label: 'Window AC Unit (12,000 BTU)', runW: 1200, surgeW: 2200, defaultOn: false },
    { id: 'central-ac', label: 'Central Air Conditioner (3-Ton, 240V)', runW: 3500, surgeW: 5000, defaultOn: false },
    { id: 'medical', label: 'CPAP / Medical Device', runW: 120, surgeW: 0, defaultOn: false },
  ];

  function calculateGeneratorSizing(selectedIds = ['furnace', 'fridge', 'sump', 'lights-wifi'], { headroomPct = 20 } = {}) {
    const picked = new Set(Array.isArray(selectedIds) ? selectedIds : []);
    let runningWatts = 0;
    let maxAdditionalSurge = 0;

    for (const app of APPLIANCES) {
      if (picked.has(app.id)) {
        runningWatts += app.runW;
        if (app.surgeW > maxAdditionalSurge) maxAdditionalSurge = app.surgeW;
      }
    }

    const totalPeakWatts = runningWatts + maxAdditionalSurge;
    const mult = 1 + Math.min(50, Math.max(0, Number(headroomPct) || 0)) / 100;
    const recommendedRunningWatts = Math.ceil((runningWatts * mult) / 500) * 500;
    const recommendedStartingWatts = Math.ceil((totalPeakWatts * 1.1) / 500) * 500;
    const recommendedKw = Math.round((recommendedRunningWatts / 1000) * 10) / 10;

    const inletAmps = recommendedRunningWatts > 7200 ? '50A 240V (SS2-50P / CS6365)' : '30A 240V (L14-30P)';
    // Portable inverter/conventional rule-of-thumb (~0.65 gal/hr @ ~4kW scaled linearly)
    const gasGallons24h = runningWatts === 0 ? 0 : Math.round((0.32 + runningWatts / 9000) * 24 * 10) / 10;

    return {
      runningWatts,
      maxAdditionalSurge,
      totalPeakWatts,
      recommendedRunningWatts,
      recommendedStartingWatts,
      recommendedKw,
      inletAmps,
      gasGallons24h,
    };
  }

  return { APPLIANCES, calculateGeneratorSizing };
});
