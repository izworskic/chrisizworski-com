((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (isNode) module.exports = api;
  else root.OhInTurnpikeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // Verified 2026 Class 1 (2-axle passenger) full-length schedules:
  // Ohio Turnpike (241 mi): Westbound $19.00 E-ZPass vs $27.75 Cash; Eastbound $16.00 E-ZPass vs $23.50 Cash.
  // Indiana Toll Road (157 mi): from data/dated-facts/facts.json ("in-toll-road-full"). The 2026 amount
  // is built from news reports of the June 30, 2026 increase; from January 1, 2027 it is the operator's
  // published through-trip rate.
  // Chicago Skyway add-on: from data/dated-facts/facts.json ("il-chicago-skyway").
  // Ohio amounts come from data/dated-facts/facts.json ("oh-turnpike-full"). 2026 is the
  // Commission's published full-length toll. 2027 is the scheduled 2.7% step rounded to the
  // quarter dollar; it matches the Commission's 2027 schedule for the westbound E-ZPass trip
  // ($19.50), and the other 2027 amounts are estimates.
  function ohioFullOn(date) {
    const v = facts.valueOn('oh-turnpike-full', null, date) || {};
    return {
      westbound: { ezpass: v.ezWb, cash: v.cashWb },
      eastbound: { ezpass: v.ezEb, cash: v.cashEb },
      estimate: Boolean(v.estimate),
    };
  }
  function indianaFullOn(date) {
    const v = facts.valueOn('in-toll-road-full', null, date) || {};
    return { ezpass: v.ez, cash: v.cash, estimate: Boolean(v.estimate) };
  }
  const OHIO_FULL = ohioFullOn();
  const INDIANA_FULL = indianaFullOn();
  const skywayOn = (date) => facts.valueOn('il-chicago-skyway', 'car', date);
  const CHICAGO_SKYWAY = skywayOn();

  function roundCents(n) {
    return Math.round(n * 100) / 100;
  }

  function calculateOhInTrip({
    scope = 'combined', // 'combined', 'ohio-only', 'indiana-only'
    direction = 'westbound', // 'westbound', 'eastbound'
    includeSkyway = false,
    roundTrip = false,
    date,
  } = {}) {
    const OHIO_FULL = ohioFullOn(date);
    const INDIANA_FULL = indianaFullOn(date);
    const SKYWAY = skywayOn(date);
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
      oneWayEz += SKYWAY * multIn;
      oneWayCash += SKYWAY * multIn;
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
      ohioEstimate: OHIO_FULL.estimate,
      indianaRates: INDIANA_FULL,
      indianaEstimate: INDIANA_FULL.estimate,
    };
  }

  return {
    OHIO_FULL,
    ohioFullOn,
    indianaFullOn,
    INDIANA_FULL,
    CHICAGO_SKYWAY,
    calculateOhInTrip,
  };
});
