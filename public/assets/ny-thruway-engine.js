((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (isNode) module.exports = api;
  else root.NyThruwayEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // Dated figures live in data/dated-facts/facts.json:
  //   ny-cuomo-bridge  - Cuomo Bridge Class 2L tolls, one step every January 1 through 2027
  //   ny-thruway-level - system toll level (1.00 from Jan 1, 2024; 1.05 from Jan 1, 2027)
  //                      plus the Harriman and Yonkers barrier gantries
  // Ticketed-corridor amounts below are estimates at the January 1, 2024 level, built from the
  // Thruway's per-mile passenger rate; they scale with the system level. The Thruway Toll &
  // Distance Calculator is the authority for an exact entry-to-exit fare.
  const NY_PER_MILE_2024 = 0.04725;
  const NON_NY_MULTIPLIER = 1.75;

  const CORRIDORS = {
    'buffalo-albany': {
      label: 'Buffalo (Exit 50) to Albany (Exit 24) — I-90',
      miles: 272,
      ticketNy2024: 12.85,
      note: 'Cashless I-90 ticketed corridor across Upstate New York. Estimate from the per-mile rate; the Thruway calculator gives the exact fare.',
    },
    'albany-nyc': {
      label: 'Albany (Exit 24) to Yonkers/NYC Line — I-87, southbound',
      miles: 136,
      ticketNy2024: 6.43,
      crossesBridge: true,
      note: 'Southbound toward New York City crosses the Gov. Mario M. Cuomo Bridge, which is charged southbound only. Ticketed part is an estimate.',
    },
    'woodbury-nyc': {
      label: 'Woodbury (Exit 16) to NYC Line / Bronx — I-87, southbound',
      miles: 41,
      barriers: true,
      crossesBridge: true,
      note: 'Harriman and Yonkers gantries plus the Gov. Mario M. Cuomo Bridge, which is charged southbound only.',
    },
    'syracuse-rochester': {
      label: 'Syracuse (Exit 36) to Rochester (Exit 46) — I-90',
      miles: 84,
      ticketNy2024: 3.97,
      note: 'Finger Lakes / Central NY I-90 cashless corridor. Estimate from the per-mile rate.',
    },
    'cuomo-bridge': {
      label: 'Gov. Mario M. Cuomo Bridge (Southbound/Eastbound Only)',
      miles: 3,
      fixedBridge: true,
      note: 'Collected Eastbound/Southbound toward Westchester/NYC; westbound into Rockland is free.',
    },
  };

  function ratesOn(date) {
    const bridge = facts.valueOn('ny-cuomo-bridge', null, date) || {};
    const level = facts.valueOn('ny-thruway-level', null, date) || { factor: 1 };
    return { bridge, level };
  }

  const round2 = (n) => Math.round(n * 100) / 100;

  function calculateNyThruway({
    routeId = 'buffalo-albany',
    customMiles = 100,
    roundTrip = false,
    axleMultiplier = 1,
    date,
  } = {}) {
    const preset = CORRIDORS[routeId] || null;
    const mult = Math.max(1, Number(axleMultiplier) || 1);
    const { bridge, level } = ratesOn(date);
    const factor = Number(level.factor) || 1;
    const legs = roundTrip ? 2 : 1;

    let miles = 100;
    let ny = 0;
    let nonNy = 0;
    let label = 'Custom NY Thruway distance';
    let note = 'Class 2L passenger estimate with NY E-ZPass vs. +75% out-of-state E-ZPass / Tolls by Mail.';
    let estimate = true;

    if (preset?.fixedBridge) {
      miles = preset.miles;
      ny = bridge.nyEzPass * mult;
      nonNy = bridge.nonNy * mult;
      estimate = false;
    } else if (preset?.barriers) {
      miles = preset.miles;
      ny = (level.harriman + level.yonkers) * mult * legs + bridge.nyEzPass * mult;
      nonNy = (level.harrimanNonNy + level.yonkersNonNy) * mult * legs + bridge.nonNy * mult;
      estimate = false;
    } else if (preset) {
      miles = preset.miles;
      const ticketNy = preset.ticketNy2024 * factor;
      ny = ticketNy * mult * legs + (preset.crossesBridge ? bridge.nyEzPass * mult : 0);
      nonNy = ticketNy * NON_NY_MULTIPLIER * mult * legs + (preset.crossesBridge ? bridge.nonNy * mult : 0);
    } else {
      miles = Math.min(496, Math.max(1, Number(customMiles) || 100));
      ny = miles * NY_PER_MILE_2024 * factor * mult * legs;
      nonNy = ny * NON_NY_MULTIPLIER;
    }
    if (preset) {
      label = preset.label;
      note = preset.note;
    }

    const nyEzPassUsd = round2(ny);
    const nonNyRateUsd = round2(nonNy);
    return {
      routeId,
      label,
      miles,
      roundTrip: Boolean(roundTrip),
      oneWayCollectionOnly: Boolean(preset?.fixedBridge),
      estimate,
      nyEzPassUsd,
      nonNyRateUsd,
      savingsUsd: round2(nonNyRateUsd - nyEzPassUsd),
      note: (preset?.fixedBridge || preset?.crossesBridge) && roundTrip
        ? `${note} Round trip pays the bridge once.`
        : note,
    };
  }

  return { CORRIDORS, NY_PER_MILE_2024, NON_NY_MULTIPLIER, ratesOn, calculateNyThruway };
});
