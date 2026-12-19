((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RoadTripCostEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function calculateRoadTripCost({
    oneWayMiles = 450,
    roundTrip = true,
    mpg = 28,
    gasPriceUsd = 3.25,
    evMiPerKwh = 3.2,
    homeChargePct = 35,
    homeRateUsd = 0.16,
    fastChargeRateUsd = 0.48,
    winterPenalty = false,
    oneWayTollsUsd = 18,
    riders = 2,
  } = {}) {
    const miles = Math.min(20000, Math.max(1, Number(oneWayMiles) || 450)) * (roundTrip ? 2 : 1);
    const effMpg = Math.max(4, Number(mpg) || 28);
    const gasPrice = Math.max(0, Number(gasPriceUsd) || 0);
    const baseEvEff = Math.max(1, Number(evMiPerKwh) || 3.2);
    const evEff = winterPenalty ? baseEvEff * 0.8 : baseEvEff;
    const homeShare = Math.min(100, Math.max(0, Number(homeChargePct) || 0)) / 100;
    const blendedEvRate = homeShare * Math.max(0, Number(homeRateUsd) || 0) + (1 - homeShare) * Math.max(0, Number(fastChargeRateUsd) || 0);

    const tollsTotalUsd = Math.round(Math.max(0, Number(oneWayTollsUsd) || 0) * (roundTrip ? 2 : 1) * 100) / 100;
    const gasGallons = Math.round((miles / effMpg) * 100) / 100;
    // Match Drive or Fly. The rounded gallons are for display only.
    const fuelCents = Math.round(Math.round(miles * 100) * Math.round(gasPrice * 100) / Math.round(effMpg * 100));
    const gasFuelUsd = fuelCents / 100;
    const evKwh = Math.round((miles / evEff) * 100) / 100;
    const evChargeUsd = Math.round(evKwh * blendedEvRate * 100) / 100;

    const gasTotalUsd = Math.round((gasFuelUsd + tollsTotalUsd) * 100) / 100;
    const evTotalUsd = Math.round((evChargeUsd + tollsTotalUsd) * 100) / 100;
    const people = Math.max(1, Number(riders) || 1);

    return {
      totalMiles: miles,
      gasGallons,
      gasFuelUsd,
      gasTotalUsd,
      gasPerPersonUsd: Math.round((gasTotalUsd / people) * 100) / 100,
      evKwh,
      evChargeUsd,
      evTotalUsd,
      evPerPersonUsd: Math.round((evTotalUsd / people) * 100) / 100,
      tollsTotalUsd,
      energySavingsEvUsd: Math.round((gasFuelUsd - evChargeUsd) * 100) / 100,
    };
  }

  return { calculateRoadTripCost };
});
