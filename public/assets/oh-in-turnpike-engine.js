((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OhInTurnpikeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  // Verified 2026 Class 1 (2-axle passenger) full-length schedules:
  // Ohio Turnpike (241 mi): Westbound $19.00 E-ZPass vs $27.75 Cash; Eastbound $16.00 E-ZPass vs $23.50 Cash.
  // Indiana Toll Road (157 mi): ~$16.80 midpoint (~$16.21-$17.44 across 2026 schedule periods; cash nearly identical).
  // Chicago Skyway add-on (2026): $8.10.
  const OHIO_FULL = {
    westbound: { ezpass: 19.00, cash: 27.75 },
    eastbound: { ezpass: 16.00, cash: 23.50 },
  };
  const INDIANA_FULL = { ezpass: 16.80, cash: 16.80 };
  const CHICAGO_SKYWAY = 8.10;

  function roundCents(n) {
    return Math.round(n * 100) / 100;
  }

  function calculateOhInTrip({
    scope = 'combined', // 'combined', 'ohio-only', 'indiana-only'
    direction = 'westbound', // 'westbound', 'eastbound'
    includeSkyway = false,
    roundTrip = false,
  } = {}) {
    const dir = direction === 'eastbound' ? 'eastbound' : 'westbound';
    const ohRates = OHIO_FULL[dir];
    const includeOh = scope === 'combined' || scope === 'ohio-only';
    const includeIn = scope === 'combined' || scope === 'indiana-only';

    let oneWayEz = 0;
    let oneWayCash = 0;

    if (roundTrip && includeOh) {
      // A true round trip traverses both Westbound and Eastbound on Ohio Turnpike.
      oneWayEz += OHIO_FULL.westbound.ezpass + OHIO_FULL.eastbound.ezpass;
      oneWayCash += OHIO_FULL.westbound.cash + OHIO_FULL.eastbound.cash;
    } else if (includeOh) {
      oneWayEz += ohRates.ezpass;
      oneWayCash += ohRates.cash;
    }

    const multIn = roundTrip ? 2 : 1;
    if (includeIn) {
      oneWayEz += INDIANA_FULL.ezpass * multIn;
      oneWayCash += INDIANA_FULL.cash * multIn;
    }

    if (includeSkyway) {
      oneWayEz += CHICAGO_SKYWAY * multIn;
      oneWayCash += CHICAGO_SKYWAY * multIn;
    }

    const ezPassUsd = roundCents(oneWayEz);
    const cashCardUsd = roundCents(oneWayCash);
    const savingsUsd = roundCents(cashCardUsd - ezPassUsd);

    return {
      scope,
      direction: dir,
      roundTrip: Boolean(roundTrip),
      includeSkyway: Boolean(includeSkyway),
      ezPassUsd,
      cashCardUsd,
      savingsUsd,
      ohioRates: OHIO_FULL,
      indianaRates: INDIANA_FULL,
    };
  }

  return {
    OHIO_FULL,
    INDIANA_FULL,
    CHICAGO_SKYWAY,
    calculateOhInTrip,
  };
});
