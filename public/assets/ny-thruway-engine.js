((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NyThruwayEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const NY_PER_MILE = 0.04725;
  const NON_NY_MULTIPLIER = 1.75;

  const CORRIDORS = {
    'buffalo-albany': {
      label: 'Buffalo (Exit 50) to Albany (Exit 24) — I-90',
      miles: 272,
      nyEzPass: 12.85,
      nonNyRate: 22.49,
      note: 'Cashless I-90 Thruway ticketed gantry corridor across Upstate New York.',
    },
    'albany-nyc': {
      label: 'Albany (Exit 24) to Yonkers/NYC Line — I-87',
      miles: 136,
      nyEzPass: 6.43,
      nonNyRate: 11.25,
      note: 'Mainline Thruway corridor down the Hudson Valley into the New York metro.',
    },
    'woodbury-nyc': {
      label: 'Woodbury (Exit 16) to NYC Line / Bronx — I-87',
      miles: 41,
      nyEzPass: 2.38,
      nonNyRate: 4.17,
      note: 'Includes Harriman/Woodbury corridor and Spring Valley / Lower Hudson mainline.',
    },
    'syracuse-rochester': {
      label: 'Syracuse (Exit 36) to Rochester (Exit 46) — I-90',
      miles: 84,
      nyEzPass: 3.97,
      nonNyRate: 6.95,
      note: 'Finger Lakes / Central NY I-90 cashless gantry corridor.',
    },
    'cuomo-bridge': {
      label: 'Gov. Mario M. Cuomo Bridge (Southbound/Eastbound Only)',
      miles: 3,
      nyEzPass: 6.25,
      nonNyRate: 10.94,
      fixedBridge: true,
      note: 'Collected Eastbound/Southbound toward Westchester/NYC; westbound into Rockland is free.',
    },
  };

  function calculateNyThruway({
    routeId = 'buffalo-albany',
    customMiles = 100,
    roundTrip = false,
    axleMultiplier = 1,
  } = {}) {
    const preset = CORRIDORS[routeId] || null;
    const mult = Math.max(1, Number(axleMultiplier) || 1);
    let miles = 100;
    let nyOneWay = 0;
    let nonNyOneWay = 0;
    let label = 'Custom NY Thruway distance';
    let note = 'Class 2L passenger baseline with NY E-ZPass vs. +75% out-of-state E-ZPass / Tolls by Mail differential.';

    if (preset) {
      miles = preset.miles;
      nyOneWay = preset.nyEzPass * mult;
      nonNyOneWay = preset.nonNyRate * mult;
      label = preset.label;
      note = preset.note;
    } else {
      miles = Math.min(496, Math.max(1, Number(customMiles) || 100));
      nyOneWay = miles * NY_PER_MILE * mult;
      nonNyOneWay = nyOneWay * NON_NY_MULTIPLIER;
    }

    const trips = preset?.fixedBridge && roundTrip ? 1 : roundTrip ? 2 : 1;
    const nyEzPassUsd = Math.round(nyOneWay * trips * 100) / 100;
    const nonNyRateUsd = Math.round(nonNyOneWay * trips * 100) / 100;
    const savingsUsd = Math.round((nonNyRateUsd - nyEzPassUsd) * 100) / 100;

    return {
      routeId,
      label,
      miles,
      roundTrip: Boolean(roundTrip),
      oneWayCollectionOnly: Boolean(preset?.fixedBridge),
      nyEzPassUsd,
      nonNyRateUsd,
      savingsUsd,
      note: preset?.fixedBridge && roundTrip
        ? `${note} Round trip pays once (Eastbound/Southbound only).`
        : note,
    };
  }

  return { CORRIDORS, NY_PER_MILE, NON_NY_MULTIPLIER, calculateNyThruway };
});
