((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (isNode) module.exports = api;
  else root.PaTurnpikeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // Rates come from data/dated-facts/facts.json ("pa-turnpike-rate"): Class 1 E-ZPass pays a
  // rate per mile plus a fee for each tolling segment it passes; Toll By Plate pays double.
  // 2026: $0.073/mi + $1.13 per segment. From Jan 3, 2027: $0.075/mi + $1.17 (3.5%).
  // Segment counts per route are estimates (about one every 14 miles), so totals are estimates;
  // the PA Turnpike Toll Calculator gives the exact fare.
  const MILES_PER_SEGMENT = 14;

  const ROUTES = [
    {
      id: 'pgh-phl',
      name: 'Pittsburgh (Exit 57) to Philadelphia / Valley Forge (Exit 326)',
      miles: 269,
      segments: 19,
      note: 'Cross-state Pittsburgh (Exit 57) to Valley Forge (Exit 326) estimate from the per-mile rate and segment fee.',
    },
    {
      id: 'hbg-phl',
      name: 'Harrisburg East (Exit 247) to Valley Forge (Exit 326)',
      miles: 79,
      note: 'Mainline formula estimate (~79 miles under ORT gantries). Verify exact interchange toll on paturnpike.com.',
    },
    {
      id: 'breezewood-phl',
      name: 'Breezewood (Exit 161) to Valley Forge (Exit 326)',
      miles: 165,
      note: 'Mainline formula estimate (~165 miles).',
    },
    {
      id: 'ne-ext',
      name: 'Northeast Extension (I-476): Mid-County to Scranton (~95 mi)',
      miles: 95,
      note: 'Northeast Extension Open Road Tolling formula estimate (~95 miles).',
    },
    {
      id: 'custom',
      name: 'Custom PA Turnpike Mileage (5–360 miles)',
      miles: 100,
      note: 'Uses the PA Turnpike Class 1 rate per mile plus an estimated number of segment fees; Toll By Plate is double.',
    },
  ];

  function roundCents(n) {
    return Math.round(n * 100) / 100;
  }

  function calculatePaTurnpike({
    routeId = 'pgh-phl',
    customMiles = 100,
    roundTrip = false,
    axleMultiplier = 1, // 1 = 2-axle passenger car; 1.8 = est. 3-axle/RV
    date,
  } = {}) {
    const rate = facts.valueOn('pa-turnpike-rate', null, date) || {};
    const route = ROUTES.find((r) => r.id === routeId) || ROUTES[0];
    const miles = route.id === 'custom'
      ? Math.max(1, Math.min(360, Number(customMiles) || 1))
      : route.miles;
    const axMult = Number(axleMultiplier) > 1 ? Number(axleMultiplier) : 1;
    const tripMult = roundTrip ? 2 : 1;

    const segments = route.segments || Math.max(1, Math.round(miles / MILES_PER_SEGMENT));
    const baseEz = roundCents(miles * rate.ezPerMile + segments * rate.ezSegment);
    const baseTbp = roundCents(baseEz * rate.plateMultiplier);

    const ezPassUsd = roundCents(baseEz * axMult * tripMult);
    const tollByPlateUsd = roundCents(baseTbp * axMult * tripMult);
    const savingsUsd = roundCents(tollByPlateUsd - ezPassUsd);

    return {
      route,
      miles,
      segments,
      estimate: true,
      roundTrip: Boolean(roundTrip),
      axleMultiplier: axMult,
      ezPassUsd,
      tollByPlateUsd,
      savingsUsd,
      note: route.note,
    };
  }

  return {
    ROUTES,
    calculatePaTurnpike,
  };
});
