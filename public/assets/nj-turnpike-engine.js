((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NjTurnpikeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  // Official NJTA 2026 rules (+3% annual adjustment):
  // NJ Turnpike Peak Hours: M-F 7:00-9:00 AM, M-F 4:30-6:30 PM, and all day Saturday & Sunday.
  // NJ-issued E-ZPass gets off-peak discount (outside peak hours); out-of-state E-ZPass is billed standard E-ZPass rate.
  // Cash/Toll-By-Plate avoids transponder discounts and pays higher non-tag rates.
  const ROUTES = [
    {
      id: 'njtp-full',
      name: 'NJ Turnpike Full Length (Exit 1 Delaware Mem. Bridge ↔ Exit 18W GWB)',
      njEzOffPeakUsd: 16.05,
      njEzPeakUsd: 21.40,
      cashPlateUsd: 22.95,
      note: 'Estimated 2026 Class 1 full mainline corridor (~118 mi). Verify exact interchange exits on njta.gov.',
    },
    {
      id: 'njtp-pa-ewr',
      name: 'PA Turnpike Connector (Exit 6) ↔ Newark Airport (Exit 14)',
      njEzOffPeakUsd: 7.45,
      njEzPeakUsd: 9.90,
      cashPlateUsd: 10.65,
      note: 'Key Philly-to-Newark Airport / NYC corridor segment (2026 estimate).',
    },
    {
      id: 'njtp-exit8a-nyc',
      name: 'Cranbury (Exit 8A) ↔ Lincoln Tunnel / NYC (Exit 16E)',
      njEzOffPeakUsd: 6.25,
      njEzPeakUsd: 8.35,
      cashPlateUsd: 8.95,
      note: 'Central NJ to Midtown Manhattan approach corridor (2026 estimate; does not include Port Authority tunnel toll).',
    },
    {
      id: 'gsp-barrier',
      name: 'Garden State Parkway — Standard Mainline Barrier Toll',
      njEzOffPeakUsd: 2.23,
      njEzPeakUsd: 2.23,
      cashPlateUsd: 2.30,
      note: 'Garden State Parkway uses flat barrier/ramp tolls (no time-of-day off-peak car discount); 2026 reflects +3% adjustment.',
    },
    {
      id: 'custom',
      name: 'Custom NJTA Standard Toll Amount',
      njEzOffPeakUsd: 7.50,
      njEzPeakUsd: 10.00,
      cashPlateUsd: 10.75,
      note: 'Enter your official NJTA standard E-ZPass toll to compare NJ E-ZPass off-peak vs. Out-of-State E-ZPass and Cash.',
    },
  ];

  function roundCents(n) {
    return Math.round(n * 100) / 100;
  }

  function calculateNjToll({
    routeId = 'njtp-full',
    customPeakUsd = 10.00,
    tagOrigin = 'nj_ezpass', // 'nj_ezpass', 'out_of_state_ezpass', 'cash_plate'
    period = 'peak', // 'peak', 'off_peak'
    roundTrip = false,
  } = {}) {
    const route = ROUTES.find((r) => r.id === routeId) || ROUTES[0];
    const mult = roundTrip ? 2 : 1;

    let baseOffPeak = route.njEzOffPeakUsd;
    let basePeak = route.njEzPeakUsd;
    let baseCash = route.cashPlateUsd;
    if (route.id === 'custom') {
      basePeak = Math.max(0, Math.min(150, Number(customPeakUsd) || 0));
      baseOffPeak = roundCents(basePeak * 0.75);
      baseCash = roundCents(basePeak * 1.07);
    }

    let oneWayUsd = basePeak;
    let verdictHeadline = '';
    if (tagOrigin === 'cash_plate') {
      oneWayUsd = baseCash;
      verdictHeadline = 'Cash / Toll-By-Plate rate (highest tier; no E-ZPass discounts)';
    } else if (tagOrigin === 'out_of_state_ezpass') {
      oneWayUsd = basePeak;
      verdictHeadline = 'Out-of-state E-ZPass accepted seamlessly — standard E-ZPass rate (no NJ off-peak discount)';
    } else {
      const isGsp = route.id === 'gsp-barrier';
      oneWayUsd = period === 'off_peak' && !isGsp ? baseOffPeak : basePeak;
      verdictHeadline = period === 'off_peak' && !isGsp
        ? 'NJ E-ZPass Off-Peak discount applied (~25% lower than NJ Peak)'
        : (isGsp ? 'Garden State Parkway standard rate (no peak/off-peak car spread)' : 'NJ E-ZPass Peak rate (M–F 7–9 AM, 4:30–6:30 PM, or Sat/Sun)');
    }

    return {
      route,
      tagOrigin,
      period,
      roundTrip: Boolean(roundTrip),
      totalUsd: roundCents(oneWayUsd * mult),
      njOffPeakTotal: roundCents(baseOffPeak * mult),
      standardEzTotal: roundCents(basePeak * mult),
      cashTotal: roundCents(baseCash * mult),
      verdictHeadline,
      note: route.note,
    };
  }

  return {
    ROUTES,
    calculateNjToll,
  };
});
