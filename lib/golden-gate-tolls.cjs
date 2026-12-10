((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GoldenGateTolls = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  // Official Golden Gate Bridge toll schedule effective July 1, 2026.
  // Collected Southbound (into San Francisco) only; Northbound into Marin is $0. No cash booths.
  const AXLE_RATES = [
    { axles: '2', label: '2 axles (car, SUV, pickup, motorcycle)', fastrak: 10.25, payg: 10.50, invoice: 11.25, carpool: 8.25 },
    { axles: '3', label: '3 axles (vehicle + 1-axle trailer / RV)', fastrak: 30.75, payg: 31.50, invoice: 33.75, carpool: null },
    { axles: '4', label: '4 axles (vehicle + 2-axle trailer)', fastrak: 41.00, payg: 42.00, invoice: 45.00, carpool: null },
    { axles: '5', label: '5 axles (semi / heavy commercial)', fastrak: 51.25, payg: 52.50, invoice: 56.25, carpool: null },
    { axles: '6', label: '6 axles', fastrak: 61.50, payg: 63.00, invoice: 67.50, carpool: null },
    { axles: '7+', label: '7+ axles', fastrak: 71.75, payg: 73.50, invoice: 78.75, carpool: null },
  ];

  function calculateToll({ axles = '2', payment = 'fastrak', direction = 'southbound', carpool = false, crossingsPerMonth = 0 } = {}) {
    const row = AXLE_RATES.find((r) => r.axles === String(axles)) || AXLE_RATES[0];
    const isNorth = direction === 'northbound';
    const isCarpoolEligible = row.axles === '2' && Boolean(carpool) && payment === 'fastrak' && row.carpool !== null;

    let tollDueUsd = 0;
    if (!isNorth) {
      if (isCarpoolEligible) tollDueUsd = row.carpool;
      else if (payment === 'fastrak') tollDueUsd = row.fastrak;
      else if (payment === 'payg') tollDueUsd = row.payg;
      else tollDueUsd = row.invoice;
    }

    const trips = Math.max(0, Math.min(60, Number(crossingsPerMonth) || 0));
    const monthlyFastrak = Math.round(trips * (isCarpoolEligible ? row.carpool : row.fastrak) * 100) / 100;
    const monthlyInvoice = Math.round(trips * row.invoice * 100) / 100;
    const monthlySavingsVsInvoice = Math.round((monthlyInvoice - monthlyFastrak) * 100) / 100;

    let note = '';
    if (isNorth) {
      note = 'Northbound (leaving San Francisco toward Marin County) has $0 toll. Tolls are collected Southbound only.';
    } else if (isCarpoolEligible) {
      note = 'Carpool rate ($8.25) applies to 2-axle vehicles with 3+ occupants using a FasTrak Flex/standard tag in the designated carpool lane during commute hours.';
    } else if (payment === 'payg') {
      note = 'Pay-As-You-Go covers License Plate Accounts and One-Time Payments made online within 48 hours of crossing (or up to 30 days ahead) — ideal for rental cars to avoid plate-pass admin fees.';
    } else if (payment === 'invoice') {
      note = 'Toll Invoices are mailed to the registered owner if you have no FasTrak or One-Time Payment. Rental car agencies typically add daily convenience fees on top of mailed tolls.';
    } else {
      note = 'FasTrak gives the lowest standard toll ($10.25 for 2-axle vehicles) and works across all California toll bridges and express lanes.';
    }

    return {
      axles: row.axles,
      label: row.label,
      direction,
      payment,
      carpoolApplied: isCarpoolEligible,
      tollDueUsd,
      fastrakUsd: row.fastrak,
      paygUsd: row.payg,
      invoiceUsd: row.invoice,
      carpoolUsd: row.carpool,
      monthlyFastrak,
      monthlyInvoice,
      monthlySavingsVsInvoice,
      note,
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

  function classifyBayWeather({ sfObs, oakObs, alerts } = {}) {
    const visList = [sfObs?.visibilityMiles, oakObs?.visibilityMiles].filter((v) => typeof v === 'number' && Number.isFinite(v));
    const windList = [sfObs?.windGustMph, oakObs?.windGustMph, sfObs?.windMph, oakObs?.windMph].filter((v) => typeof v === 'number' && Number.isFinite(v));
    const minVis = visList.length ? Math.min(...visList) : null;
    const maxWind = windList.length ? Math.max(...windList) : null;
    const activeAlerts = Array.isArray(alerts) ? alerts : [];
    const hasFogAlert = activeAlerts.some((a) => /fog/i.test(a.event || ''));
    const hasWindAlert = activeAlerts.some((a) => /wind|gale|storm/i.test(a.event || ''));

    if (minVis === null && maxWind === null && !activeAlerts.length) {
      return {
        signal: 'UNAVAILABLE',
        label: 'NWS Bay weather unavailable',
        summary: 'Bay Area NWS stations did not return fresh readings. Check 511.org or goldengate.org for live traffic and bridge conditions.',
      };
    }

    if (hasFogAlert || (minVis !== null && minVis <= 2.0)) {
      return {
        signal: 'FOG_SIGNAL',
        label: 'Reduced Bay visibility / coastal fog signal',
        summary: `Nearest Bay NWS airport stations report ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'reduced'} visibility (Golden Gate Headlands marine fog can be thicker than KSFO/KOAK). Allow extra stopping distance and verify 511.org.`,
      };
    }

    if (hasWindAlert || (maxWind !== null && maxWind >= 28)) {
      return {
        signal: 'WIND_SIGNAL',
        label: 'Gusty Bay wind signal',
        summary: `Bay Area NWS stations report winds/gusts up to ${maxWind !== null ? `${maxWind} mph` : 'advisory levels'}. High-profile vehicles, motorcycles, and bridge cyclists should verify current GGBHTD advisories.`,
      };
    }

    return {
      signal: 'CLEAR_BAY',
      label: 'Bay NWS visibility & wind normal — check 511.org for traffic',
      summary: `NWS airport stations show ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'good'} visibility${maxWind !== null ? ` and ${maxWind} mph winds` : ''}. Coastal fog can still form locally on the Golden Gate span; verify live traffic on 511.org.`,
    };
  }

  return {
    AXLE_RATES,
    calculateToll,
    metersToMiles,
    kmhToMph,
    classifyBayWeather,
  };
});
