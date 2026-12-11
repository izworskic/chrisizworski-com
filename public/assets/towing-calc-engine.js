((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TowingCalcEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function calculateTowingSafety({
    maxTowLbs = 8500,
    doorPayloadLbs = 1650,
    passengersLbs = 450,
    cargoLbs = 200,
    hitchLbs = 85,
    loadedTrailerLbs = 6200,
    tonguePct = 13,
    trailerType = 'bumper',
  } = {}) {
    const maxTow = Math.max(500, Number(maxTowLbs) || 8500);
    const doorPayload = Math.max(200, Number(doorPayloadLbs) || 1650);
    const pax = Math.max(0, Number(passengersLbs) || 0);
    const cargo = Math.max(0, Number(cargoLbs) || 0);
    const hitch = Math.max(0, Number(hitchLbs) || 0);
    const trailer = Math.max(0, Number(loadedTrailerLbs) || 0);
    const pct = Math.min(35, Math.max(5, Number(tonguePct) || 13));

    const fifth = trailerType === 'fifth-wheel';
    const band = fifth ? { low: 15, high: 25 } : { low: 10, high: 15 };
    const tongueWeightLbs = Math.round(trailer * (pct / 100));
    const totalPayloadUsedLbs = Math.round(pax + cargo + hitch + tongueWeightLbs);
    const remainingPayloadLbs = Math.round(doorPayload - totalPayloadUsedLbs);
    const remainingTowLbs = Math.round(maxTow - trailer);

    let verdict = 'SAFE';
    let summary = 'Both tow rating and door-jamb payload stay comfortably within factory limits.';
    if (remainingPayloadLbs < 0 || remainingTowLbs < 0) {
      verdict = 'OVER_LIMIT';
      summary = remainingPayloadLbs < 0
        ? `OVER PAYLOAD LIMIT by ${Math.abs(remainingPayloadLbs)} lbs (payload runs out before tow rating on most SUVs and half-ton trucks).`
        : `OVER TOW CAPACITY by ${Math.abs(remainingTowLbs)} lbs.`;
    } else if (remainingPayloadLbs < 150 || remainingTowLbs < 500 || pct < band.low || pct > band.high) {
      verdict = 'MARGINAL';
      summary = pct < band.low
        ? (fifth
          ? 'Pin weight below 15% of a fifth-wheel or gooseneck trailer is lighter than these hitches are built for; check how the trailer is loaded.'
          : 'Tongue weight below 10% risks severe trailer sway on highway grades; shift trailer load forward.')
        : pct > band.high
          ? (fifth
            ? 'Pin weight above 25% of a fifth-wheel or gooseneck trailer overloads the truck\'s rear axle; shift trailer load back.'
            : 'Tongue weight above 15% of a conventional (bumper-pull) trailer overloads the rear axle and lightens steering; shift trailer load back or use a weight-distributing hitch.')
          : 'Tight margin (<150 lbs payload or <500 lbs tow headroom). Verify actual loaded weight at a CAT scale.';
    }

    return {
      tongueWeightLbs,
      totalPayloadUsedLbs,
      remainingPayloadLbs,
      remainingTowLbs,
      verdict,
      summary,
    };
  }

  return { calculateTowingSafety };
});
