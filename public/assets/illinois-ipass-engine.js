((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IllinoisTollEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // Chicago Skyway car toll comes from data/dated-facts/facts.json ("il-chicago-skyway").
  const skywayOn = (date) => facts.valueOn('il-chicago-skyway', 'car', date);
  const CHICAGO_SKYWAY_2026_USD = skywayOn();
  const TOLLWAY_GRACE_DAYS = 14;
  const SKYWAY_GRACE_DAYS = 7;

  function roundCents(n) {
    return Math.round(n * 100) / 100;
  }

  function calculateIllinoisTrip({
    date,
    includeSkyway = true,
    tollwayPlazas = 4,
    avgPlazaUsd = 0.95,
    roundTrip = true,
    paymentMode = 'ipass_ezpass', // 'ipass_ezpass', 'pay_by_plate'
    daysSinceTravel = 2,
  } = {}) {
    const mult = roundTrip ? 2 : 1;
    const plazas = Math.max(0, Math.min(40, Number(tollwayPlazas) || 0));
    const perPlaza = Math.max(0, Math.min(15, Number(avgPlazaUsd) || 0));
    const tollwayTotal = roundCents(plazas * perPlaza * mult);
    const skywayUsd = skywayOn(date);
    const skywayTotal = includeSkyway ? roundCents(skywayUsd * mult) : 0;
    const totalTripUsd = roundCents(tollwayTotal + skywayTotal);

    const days = Math.max(0, Math.min(90, Number(daysSinceTravel) || 0));
    let graceStatus = 'NO_MISSED_TOLL';
    let graceHeadline = 'Protected by I-PASS / E-ZPass transponder';
    let graceDetail = `With a mounted I-PASS or E-ZPass transponder, both Illinois Tollway gantries and the $${skywayUsd.toFixed(2)} Chicago Skyway are billed automatically.`;

    if (paymentMode === 'pay_by_plate') {
      if (includeSkyway && days > SKYWAY_GRACE_DAYS && days <= TOLLWAY_GRACE_DAYS) {
        graceStatus = 'SKYWAY_EXPIRED';
        graceHeadline = `Chicago Skyway 7-day window expired (Day ${days}) — Illinois Tollway still OK (${TOLLWAY_GRACE_DAYS - days}d left)`;
        graceDetail = 'Chicago Skyway is privately operated with only a 7-day unpaid toll window; pay Skyway immediately to minimize violation fees, and settle Illinois Tollway online within 14 days with $0 fine.';
      } else if (days > TOLLWAY_GRACE_DAYS) {
        graceStatus = 'BOTH_EXPIRED';
        graceHeadline = `Past 14-day Illinois Tollway & 7-day Skyway grace periods (Day ${days})`;
        graceDetail = 'Look up your license plate on illinoistollway.com (and chicagoskyway.org if crossed) right away before invoiced late penalties escalate.';
      } else {
        graceStatus = 'WITHIN_GRACE';
        const minLeft = includeSkyway ? Math.min(SKYWAY_GRACE_DAYS - days, TOLLWAY_GRACE_DAYS - days) : TOLLWAY_GRACE_DAYS - days;
        graceHeadline = `Within Pay By Plate grace period (${minLeft} day(s) remaining)`;
        graceDetail = includeSkyway
          ? `Pay Chicago Skyway within ${SKYWAY_GRACE_DAYS} days of crossing and Illinois Tollway within ${TOLLWAY_GRACE_DAYS} days to avoid invoice/violation fees.`
          : `Illinois Tollway gives ${TOLLWAY_GRACE_DAYS} days from travel to pay via Pay By Plate online with $0 extra penalty.`;
      }
    }

    return {
      includeSkyway: Boolean(includeSkyway),
      skywayRateUsd: skywayUsd,
      tollwayTotal,
      skywayTotal,
      totalTripUsd,
      graceStatus,
      graceHeadline,
      graceDetail,
    };
  }

  return {
    CHICAGO_SKYWAY_2026_USD,
    TOLLWAY_GRACE_DAYS,
    SKYWAY_GRACE_DAYS,
    calculateIllinoisTrip,
  };
});
