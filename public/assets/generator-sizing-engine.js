((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GeneratorSizingEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const APPLIANCES = [
    { id: 'furnace', label: 'Gas/Propane Furnace Blower Fan', runW: 800, surgeW: 1600, voltage: '120V', defaultOn: true },
    { id: 'fridge', label: 'Refrigerator / Freezer Combo', runW: 600, surgeW: 1400, voltage: '120V', defaultOn: true },
    { id: 'sump', label: 'Basement Sump Pump (1/2 HP)', runW: 1000, surgeW: 2000, voltage: '120V', defaultOn: true },
    { id: 'well-pump', label: 'Submersible Well Pump (3/4 HP)', runW: 1200, surgeW: 2400, voltage: '240V', defaultOn: false },
    { id: 'freezer', label: 'Chest / Deep Freezer', runW: 350, surgeW: 900, voltage: '120V', defaultOn: false },
    { id: 'lights-wifi', label: 'Wi-Fi Router, Phones & LED Lights', runW: 400, surgeW: 0, voltage: '120V', defaultOn: true },
    { id: 'microwave', label: 'Microwave / Toaster / Coffee Maker', runW: 1200, surgeW: 0, voltage: '120V', defaultOn: false },
    { id: 'window-ac', label: 'Window AC Unit (12,000 BTU)', runW: 1200, surgeW: 2200, voltage: '120V', defaultOn: false },
    { id: 'central-ac', label: 'Central Air Conditioner (3-Ton)', runW: 3500, surgeW: 5000, voltage: '240V', defaultOn: false },
    { id: 'medical', label: 'CPAP / Medical Device', runW: 120, surgeW: 0, voltage: '120V', defaultOn: false },
  ];

  const PRESETS = {
    'winter-storm': {
      label: 'Winter Ice Storm',
      ids: ['furnace', 'fridge', 'sump', 'lights-wifi'],
    },
    'well-rural': {
      label: 'Rural Well & Sump',
      ids: ['furnace', 'fridge', 'sump', 'well-pump', 'freezer', 'lights-wifi'],
    },
    'summer-storm': {
      label: 'Summer Essentials + Window AC',
      ids: ['fridge', 'sump', 'lights-wifi', 'window-ac', 'microwave'],
    },
    'full-home': {
      label: 'Full 50A Comfort + Central AC',
      ids: ['furnace', 'fridge', 'sump', 'well-pump', 'freezer', 'lights-wifi', 'microwave', 'central-ac'],
    },
  };

  function calculateGeneratorSizing(selectedIds = ['furnace', 'fridge', 'sump', 'lights-wifi'], { headroomPct = 20 } = {}) {
    const picked = new Set(Array.isArray(selectedIds) ? selectedIds : []);
    let runningWatts = 0;
    let maxAdditionalSurge = 0;
    const motorSurges = [];

    for (const app of APPLIANCES) {
      if (picked.has(app.id)) {
        runningWatts += app.runW;
        if (app.surgeW > 0) motorSurges.push({ label: app.label, surgeW: app.surgeW });
        if (app.surgeW > maxAdditionalSurge) maxAdditionalSurge = app.surgeW;
      }
    }

    motorSurges.sort((a, b) => b.surgeW - a.surgeW);
    const totalPeakWatts = runningWatts + maxAdditionalSurge;
    const mult = 1 + Math.min(50, Math.max(0, Number(headroomPct) || 0)) / 100;
    const recommendedRunningWatts = Math.ceil((runningWatts * mult) / 500) * 500;
    const recommendedStartingWatts = Math.ceil((totalPeakWatts * 1.1) / 500) * 500;
    const recommendedKw = Math.round((recommendedRunningWatts / 1000) * 10) / 10;

    const inletAmps = recommendedRunningWatts > 7200 ? '50A 240V (SS2-50P / CS6365)' : '30A 240V (L14-30P)';
    const gasGallons24h = runningWatts === 0 ? 0 : Math.round((0.32 + runningWatts / 9000) * 24 * 10) / 10;
    const propane20lbTanks24h = runningWatts === 0 ? 0 : Math.round(((gasGallons24h * 1.25) / 4.2) * 10) / 10;
    const staggeredSavingsWatts = motorSurges.length >= 2 ? motorSurges[1].surgeW : 0;

    return {
      runningWatts,
      maxAdditionalSurge,
      totalPeakWatts,
      recommendedRunningWatts,
      recommendedStartingWatts,
      recommendedKw,
      inletAmps,
      gasGallons24h,
      propane20lbTanks24h,
      staggeredSavingsWatts,
      motorCount: motorSurges.length,
    };
  }

  return { APPLIANCES, PRESETS, calculateGeneratorSizing };
});
