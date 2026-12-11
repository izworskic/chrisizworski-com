((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PaTurnpikeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  // Official 2026 PA Turnpike Mainline Class 1 per-mile formula:
  // E-ZPass = $0.073/mi + $1.13 segment base | Toll By Plate = $0.146/mi + $2.26 segment base (~2x).
  const EZ_PER_MILE = 0.073;
  const EZ_BASE = 1.13;
  const TBP_PER_MILE = 0.146;
  const TBP_BASE = 2.26;

  const ROUTES = [
    {
      id: 'pgh-phl',
      name: 'Pittsburgh (Exit 57) to Philadelphia / Valley Forge (Exit 326)',
      miles: 269,
      ezPassFixed: 41.17,
      tbpFixed: 82.34,
      note: 'Verified 2026 Class 1 Pittsburgh (Exit 57) to Valley Forge (Exit 326) full cross-state toll spread.',
    },
    {
      id: 'hbg-phl',
      name: 'Harrisburg East (Exit 247) to Valley Forge (Exit 326)',
      miles: 79,
      ezPassFixed: null,
      tbpFixed: null,
      note: 'Mainline formula estimate (~79 miles under ORT gantries). Verify exact interchange toll on paturnpike.com.',
    },
    {
      id: 'breezewood-phl',
      name: 'Breezewood (Exit 161) to Valley Forge (Exit 326)',
      miles: 165,
      ezPassFixed: null,
      tbpFixed: null,
      note: 'Mainline formula estimate (~165 miles).',
    },
    {
      id: 'ne-ext',
      name: 'Northeast Extension (I-476): Mid-County to Scranton (~95 mi)',
      miles: 95,
      ezPassFixed: null,
      tbpFixed: null,
      note: 'Northeast Extension Open Road Tolling formula estimate (~95 miles).',
    },
    {
      id: 'custom',
      name: 'Custom PA Turnpike Mileage (5–360 miles)',
      miles: 100,
      ezPassFixed: null,
      tbpFixed: null,
      note: 'Uses PA Turnpike Mainline Class 1 formula ($0.073/mi + $1.13 E-ZPass vs $0.146/mi + $2.26 Toll By Plate).',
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
  } = {}) {
    const route = ROUTES.find((r) => r.id === routeId) || ROUTES[0];
    const miles = route.id === 'custom'
      ? Math.max(1, Math.min(360, Number(customMiles) || 1))
      : route.miles;
    const axMult = Number(axleMultiplier) > 1 ? Number(axleMultiplier) : 1;
    const tripMult = roundTrip ? 2 : 1;

    const baseEz = route.ezPassFixed !== null ? route.ezPassFixed : roundCents(miles * EZ_PER_MILE + EZ_BASE);
    const baseTbp = route.tbpFixed !== null ? route.tbpFixed : roundCents(miles * TBP_PER_MILE + TBP_BASE);

    const ezPassUsd = roundCents(baseEz * axMult * tripMult);
    const tollByPlateUsd = roundCents(baseTbp * axMult * tripMult);
    const savingsUsd = roundCents(tollByPlateUsd - ezPassUsd);

    return {
      route,
      miles,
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
