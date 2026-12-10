((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CausewayTolls = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  // Official GNOEC toll rates (collected Southbound at North Shore / Mandeville plaza only).
  // Verified against https://thecauseway.us/
  const TOLL_TIERS = [
    { id: '2-under', label: '2 axles, under 7 ft (standard car, SUV, pickup)', tag: 3.40, cash: 6.00 },
    { id: '2-over', label: '2 axles, over 7 ft tall (tall van / box truck)', tag: 10.25, cash: 11.00 },
    { id: '3-under', label: '3 axles, under 7 ft tall (car + 1-axle trailer)', tag: 6.80, cash: 9.00 },
    { id: '3-over', label: '3 axles, over 7 ft tall', tag: 11.05, cash: 12.00 },
    { id: '4-under', label: '4 axles, under 7 ft tall (car + 2-axle trailer)', tag: 9.35, cash: 11.00 },
    { id: '4-over', label: '4 axles, over 7 ft tall', tag: 11.90, cash: 13.00 },
    { id: '5-under', label: '5 axles, under 7 ft tall', tag: 12.75, cash: 14.00 },
    { id: '5-over', label: '5 axles, over 7 ft tall (tractor-trailer)', tag: 15.30, cash: 17.00 },
    { id: '6-plus', label: '6+ axles', tag: 17.00, cash: 19.00 },
  ];

  const CREDIT_CARD_SURCHARGE = 0.03;

  function calculateToll({ tierId = '2-under', payment = 'tag', direction = 'southbound', roundTripsPerMonth = 0 } = {}) {
    const tier = TOLL_TIERS.find((t) => t.id === tierId) || TOLL_TIERS[0];
    const isNorthbound = direction === 'northbound';
    let baseFee = 0;
    if (!isNorthbound) {
      if (payment === 'tag') baseFee = tier.tag;
      else if (payment === 'card') baseFee = Math.round(tier.cash * (1 + CREDIT_CARD_SURCHARGE) * 100) / 100;
      else baseFee = tier.cash;
    }

    const trips = Math.max(0, Math.min(60, Number(roundTripsPerMonth) || 0));
    const monthlyTagCost = Math.round(trips * tier.tag * 100) / 100;
    const monthlyCashCost = Math.round(trips * tier.cash * 100) / 100;
    const monthlySavings = Math.round((monthlyCashCost - monthlyTagCost) * 100) / 100;

    return {
      tierId: tier.id,
      tierLabel: tier.label,
      direction,
      payment,
      tollDueUsd: baseFee,
      tagRateUsd: tier.tag,
      cashRateUsd: tier.cash,
      cardRateUsd: Math.round(tier.cash * (1 + CREDIT_CARD_SURCHARGE) * 100) / 100,
      monthlyTagCost,
      monthlyCashCost,
      monthlySavings,
      note: isNorthbound
        ? 'Northbound (Metairie to Mandeville) has $0 toll collection. Tolls are collected Southbound only at the Mandeville plaza.'
        : payment === 'card'
        ? 'Credit card payments at the Mandeville toll plaza carry a 3% processing fee over the cash rate.'
        : payment === 'tag'
        ? 'Causeway Toll Tag ($20 starter account, GeauxPass linkable) gives the lowest southbound fare.'
        : 'Cash is collected Southbound at the Mandeville plaza only.',
    };
  }

  function metersToMiles(m) {
    if (typeof m !== 'number' || !Number.isFinite(m)) return null;
    return Math.round((m / 1609.344) * 10) / 10;
  }

  function kmhToMph(kmh) {
    if (typeof kmh !== 'number' || !Number.isFinite(kmh)) return null;
    return Math.round(kmh * 0.621371);
  }

  function classifyCrossingWeather({ northObs, southObs, alerts } = {}) {
    const visList = [northObs?.visibilityMiles, southObs?.visibilityMiles].filter((v) => typeof v === 'number' && Number.isFinite(v));
    const windList = [northObs?.windGustMph, southObs?.windGustMph, northObs?.windMph, southObs?.windMph].filter((v) => typeof v === 'number' && Number.isFinite(v));
    const minVis = visList.length ? Math.min(...visList) : null;
    const maxWind = windList.length ? Math.max(...windList) : null;
    const activeAlerts = Array.isArray(alerts) ? alerts : [];
    const hasFogAlert = activeAlerts.some((a) => /fog/i.test(a.event || ''));
    const hasWindAlert = activeAlerts.some((a) => /wind|gale|storm|freeze/i.test(a.event || ''));

    if (minVis === null && maxWind === null && !activeAlerts.length) {
      return {
        signal: 'UNAVAILABLE',
        label: 'Weather signal unavailable',
        summary: 'NWS shore stations did not return fresh visibility or wind readings. Check thecauseway.us or tune to 1610 AM before crossing.',
      };
    }

    if (hasFogAlert || (minVis !== null && minVis <= 1.0)) {
      return {
        signal: 'FOG_RISK',
        label: 'Low visibility / fog signal — check for convoys',
        summary: `Shore NWS stations report ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'low'} visibility or an active fog alert. Causeway Police may run escorted convoys or speed restrictions; verify live operational status on thecauseway.us or 1610 AM.`,
      };
    }

    if (hasWindAlert || (maxWind !== null && maxWind >= 30)) {
      return {
        signal: 'WIND_RISK',
        label: 'Elevated lake wind signal',
        summary: `Shore NWS stations report gusts/winds up to ${maxWind !== null ? `${maxWind} mph` : 'advisory levels'}. High-profile vehicles should verify current GNOEC lane or speed notices before crossing.`,
      };
    }

    return {
      signal: 'QUIET_WEATHER',
      label: 'NWS visibility & wind normal — confirm GNOEC live status',
      summary: `Shore stations show ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'clear'} visibility and ${maxWind !== null ? `${maxWind} mph` : 'moderate'} winds. NWS weather alone never confirms lanes or crashes; verify thecauseway.us for live traffic incidents.`,
    };
  }

  return {
    TOLL_TIERS,
    CREDIT_CARD_SURCHARGE,
    calculateToll,
    metersToMiles,
    kmhToMph,
    classifyCrossingWeather,
  };
});
