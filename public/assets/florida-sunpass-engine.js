((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FloridaSunPass = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const SUNPASS_MINI_USD = 4.99;

  const CORRIDORS = [
    {
      id: 'mco-disney',
      name: 'Orlando Airport (MCO) to Walt Disney World (SR-528 / SR-417)',
      sunpassUsd: 2.21,
      tbpUsd: 2.51,
      cashUsd: null,
      note: 'Estimated SR-528 Beachline + SR-417 corridor mix from MCO south exit toward Disney (all-electronic; MCO Visitor Toll Pass works here).',
    },
    {
      id: 'alligator-alley',
      name: 'Alligator Alley (I-75 Naples to Fort Lauderdale)',
      sunpassUsd: 3.18,
      tbpUsd: 3.51,
      cashUsd: 4.00,
      note: 'Mainline I-75 Everglades toll plaza rate (2-axle passenger car).',
    },
    {
      id: 'sunshine-skyway',
      name: 'Sunshine Skyway Bridge (I-275 Tampa Bay)',
      sunpassUsd: 1.16,
      tbpUsd: 1.62,
      cashUsd: null,
      note: 'Effective April 12, 2026 Florida\'s Turnpike schedule (all-electronic; no cash booths). See our live Skyway tool for FL511 cameras and wind status.',
    },
    {
      id: 'turnpike-orlando-miami',
      name: "Florida's Turnpike Mainline (Orlando to Miami estimate)",
      sunpassUsd: 21.00,
      tbpUsd: 27.00,
      cashUsd: null,
      note: 'Corridor estimate (~$20–$22 SunPass vs ~$26–$28 Toll-By-Plate depending on exact Orlando/Miami interchange); verify exit-to-exit ramps on floridasturnpike.com.',
    },
    {
      id: 'custom',
      name: 'Custom Florida Trip Toll Total (enter base SunPass toll)',
      sunpassUsd: 10.00,
      tbpUsd: 12.50,
      cashUsd: null,
      note: 'Applies typical ~25% Toll-By-Plate surcharge when no transponder is mounted.',
    },
  ];

  function roundCents(n) {
    return Math.round(n * 100) / 100;
  }

  function calculateFloridaTolls({
    corridorId = 'mco-disney',
    customSunpassUsd = 10.0,
    roundTrip = true,
    tripDays = 5,
    rentalDailyFee = 6.95,
    hasEzPass = false,
  } = {}) {
    const preset = CORRIDORS.find((c) => c.id === corridorId) || CORRIDORS[0];
    const mult = roundTrip ? 2 : 1;
    const baseElec = preset.id === 'custom'
      ? Math.max(0, Math.min(500, Number(customSunpassUsd) || 0))
      : preset.sunpassUsd;
    const baseTbp = preset.id === 'custom'
      ? roundCents(baseElec * 1.25)
      : preset.tbpUsd;

    const electronicTotal = roundCents(baseElec * mult);
    const tbpTotal = roundCents(baseTbp * mult);
    const days = Math.max(1, Math.min(30, Number(tripDays) || 1));
    const dailyAdmin = Math.max(0, Math.min(35, Number(rentalDailyFee) || 0));

    const sunpassMiniTotal = roundCents(electronicTotal + SUNPASS_MINI_USD);
    const mcoVisitorPassTotal = electronicTotal; // Free temporary hanging tag at MCO
    const rentalTotal = roundCents(tbpTotal + days * dailyAdmin);
    const savingsVsRental = roundCents(rentalTotal - (hasEzPass ? electronicTotal : sunpassMiniTotal));

    let bestOption = 'SunPass Mini ($4.99) or personal transponder';
    if (hasEzPass) {
      bestOption = 'Bring your physical E-ZPass transponder ($0 admin fees)';
    } else if (preset.id === 'mco-disney') {
      bestOption = 'MCO Visitor Toll Pass ($0 tag deposit/daily fee at Orlando Airport)';
    } else if (rentalTotal <= sunpassMiniTotal) {
      bestOption = 'Rental program or Toll-By-Plate (short low-toll trip)';
    }

    const ezPassNote = hasEzPass
      ? 'Physical E-ZPass transponders work on Florida Turnpike, CFX (Orlando), and most Florida toll bridges at electronic rates. You MUST bring the physical transponder — Florida does not accept out-of-state E-ZPass by license plate alone.'
      : 'Out-of-state physical E-ZPass tags work in Florida, or visitors landing at Orlando (MCO) can grab a free CFX Visitor Toll Pass hanging tag in the terminal.';

    return {
      corridor: preset,
      roundTrip: Boolean(roundTrip),
      tripDays: days,
      rentalDailyFee: dailyAdmin,
      electronicTotal,
      tbpTotal,
      mcoVisitorPassTotal,
      sunpassMiniTotal,
      rentalTotal,
      savingsVsRental: Math.max(0, savingsVsRental),
      bestOption,
      ezPassNote,
    };
  }

  return {
    SUNPASS_MINI_USD,
    CORRIDORS,
    calculateFloridaTolls,
  };
});
