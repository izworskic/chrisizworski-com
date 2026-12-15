((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MassPikeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const MA_PER_MILE = 0.0365;
  const CORRIDORS = {
    'ny-boston': {
      label: 'NY Border (West Stockbridge) to Boston I-90 / South Station',
      miles: 134,
      ezMa: 4.90,
      ezOther: 6.45,
      payByPlate: 9.75,
      note: 'All-Electronic Tolling across I-90 Western Turnpike plus Boston Extension gantries.',
    },
    'springfield-boston': {
      label: 'Springfield (Exit 45 / I-91) to Boston I-90',
      miles: 89,
      ezMa: 3.15,
      ezOther: 4.15,
      payByPlate: 6.30,
      note: 'Popular commuter/regional trip through Central Mass and I-495.',
    },
    'worcester-boston': {
      label: 'Worcester / Auburn (I-290 / Exit 90) to Boston',
      miles: 44,
      ezMa: 1.75,
      ezOther: 2.30,
      payByPlate: 3.55,
      note: 'Boston Extension mainline I-90 gantries.',
    },
    'boston-tunnels': {
      label: 'Ted Williams / Sumner / Callahan Tunnel (Airport)',
      miles: 2,
      ezMa: 2.05,
      ezOther: 2.40,
      payByPlate: 4.35,
      note: 'Standard passenger crossing rate; Boston/Chelsea/Revere resident plans pay lower discounted fares.',
    },
    'tobin-bridge': {
      label: 'Maurice J. Tobin Memorial Bridge (Route 1)',
      miles: 2,
      ezMa: 1.45,
      ezOther: 2.05,
      payByPlate: 3.70,
      note: 'All-Electronic Tolling across Route 1 Mystic River crossing.',
    },
  };

  function calculateMassPike({
    routeId = 'ny-boston',
    customMiles = 60,
    roundTrip = false,
    axleMultiplier = 1,
  } = {}) {
    const preset = CORRIDORS[routeId] || null;
    const mult = Math.max(1, Number(axleMultiplier) || 1);
    let miles = 60;
    let ezMaOne = 0;
    let ezOtherOne = 0;
    let pbpOne = 0;
    let label = 'Custom Mass Pike distance';
    let note = 'Class 1 2-axle baseline for I-90 gantries. Add Boston Harbor Tunnel fare if continuing to Logan Airport.';

    if (preset) {
      miles = preset.miles;
      ezMaOne = preset.ezMa * mult;
      ezOtherOne = preset.ezOther * mult;
      pbpOne = preset.payByPlate * mult;
      label = preset.label;
      note = preset.note;
    } else {
      miles = Math.min(138, Math.max(1, Number(customMiles) || 60));
      ezMaOne = miles * MA_PER_MILE * mult;
      ezOtherOne = ezMaOne * 1.32;
      pbpOne = ezMaOne * 2.0;
    }

    const trips = roundTrip ? 2 : 1;
    const ezMaUsd = Math.round(ezMaOne * trips * 100) / 100;
    const ezOtherUsd = Math.round(ezOtherOne * trips * 100) / 100;
    const payByPlateUsd = Math.round(pbpOne * trips * 100) / 100;
    const savingsUsd = Math.round((payByPlateUsd - ezMaUsd) * 100) / 100;

    return {
      routeId,
      label,
      miles,
      roundTrip: Boolean(roundTrip),
      ezMaUsd,
      ezOtherUsd,
      payByPlateUsd,
      savingsUsd,
      note,
    };
  }

  return { CORRIDORS, MA_PER_MILE, calculateMassPike };
});
