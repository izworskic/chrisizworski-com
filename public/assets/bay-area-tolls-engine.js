((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BayAreaTolls = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  // Official Bay Area Toll Authority (BATA) 2026 rates across all 7 state-owned bridges.
  // Effective Jan 1, 2026: 2-axle standard rate = $8.50 flat across FasTrak / Plate / Invoice;
  // Carpool discount ($4.25, 50% off) uniformly requires 3+ occupants (HOV 3+) + FasTrak Flex set to 3+
  // during M-F 5:00-10:00 AM and 3:00-7:00 PM across ALL 7 bridges (including Dumbarton & San Mateo).
  const BRIDGES = [
    {
      id: 'bay-bridge',
      name: 'San Francisco–Oakland Bay Bridge (I-80)',
      tolledDirection: 'westbound',
      tolledLabel: 'Westbound (toward San Francisco)',
      freeLabel: 'Eastbound (toward Oakland / East Bay)',
      formerlyHov2: false,
    },
    {
      id: 'san-mateo',
      name: 'San Mateo–Hayward Bridge (SR-92)',
      tolledDirection: 'westbound',
      tolledLabel: 'Westbound (toward San Mateo / Peninsula)',
      freeLabel: 'Eastbound (toward Hayward)',
      formerlyHov2: true,
    },
    {
      id: 'dumbarton',
      name: 'Dumbarton Bridge (SR-84)',
      tolledDirection: 'westbound',
      tolledLabel: 'Westbound (toward Menlo Park / Palo Alto)',
      freeLabel: 'Eastbound (toward Fremont / Newark)',
      formerlyHov2: true,
    },
    {
      id: 'richmond',
      name: 'Richmond–San Rafael Bridge (I-580)',
      tolledDirection: 'westbound',
      tolledLabel: 'Westbound (toward San Rafael / Marin)',
      freeLabel: 'Eastbound (toward Richmond)',
      formerlyHov2: false,
    },
    {
      id: 'carquinez',
      name: 'Carquinez Bridge (I-80)',
      tolledDirection: 'northbound',
      tolledLabel: 'Northbound (toward Vallejo / Solano)',
      freeLabel: 'Southbound (toward Crockett / East Bay)',
      formerlyHov2: false,
    },
    {
      id: 'benicia',
      name: 'Benicia–Martinez Bridge (I-680)',
      tolledDirection: 'northbound',
      tolledLabel: 'Northbound (toward Benicia / Fairfield)',
      freeLabel: 'Southbound (toward Martinez / Concord)',
      formerlyHov2: false,
    },
    {
      id: 'antioch',
      name: 'Antioch Bridge (SR-160)',
      tolledDirection: 'eastbound',
      tolledLabel: 'Eastbound / Northbound (toward Rio Vista / Delta)',
      freeLabel: 'Westbound / Southbound (toward Antioch)',
      formerlyHov2: false,
    },
  ];

  const AXLE_RATES = [
    { axles: '2', label: '2 axles (car, SUV, pickup, motorcycle)', regular: 8.50, carpool: 4.25 },
    { axles: '3', label: '3 axles', regular: 19.50, carpool: null },
    { axles: '4', label: '4 axles', regular: 25.00, carpool: null },
    { axles: '5', label: '5 axles (semi / commercial)', regular: 30.50, carpool: null },
    { axles: '6', label: '6 axles', regular: 36.00, carpool: null },
    { axles: '7+', label: '7+ axles', regular: 41.50, carpool: null },
  ];

  function calculateBataToll({
    bridgeId = 'bay-bridge',
    direction = 'tolled', // 'tolled' or 'free'
    axles = '2',
    payment = 'fastrak', // 'fastrak', 'plate', 'invoice'
    occupants = 1,
    commuteHours = true,
    hasFlexTag = true,
    crossingsPerMonth = 20,
  } = {}) {
    const bridge = BRIDGES.find((b) => b.id === bridgeId) || BRIDGES[0];
    const rateRow = AXLE_RATES.find((r) => r.axles === String(axles)) || AXLE_RATES[0];
    const isFreeDir = direction === 'free';
    const occ = Math.max(1, Math.min(15, Number(occupants) || 1));
    const inCommute = Boolean(commuteHours);
    const flexReady = Boolean(hasFlexTag) && payment === 'fastrak';

    const carpoolEligible = !isFreeDir
      && rateRow.axles === '2'
      && occ >= 3
      && inCommute
      && flexReady;

    const hov2Warning = !isFreeDir
      && rateRow.axles === '2'
      && occ === 2
      && inCommute;

    let tollDueUsd = 0;
    if (!isFreeDir) {
      tollDueUsd = carpoolEligible ? rateRow.carpool : rateRow.regular;
    }

    const trips = Math.max(0, Math.min(62, Number(crossingsPerMonth) || 0));
    const monthlyCost = Math.round(trips * tollDueUsd * 100) / 100;
    const monthlyFullCost = Math.round(trips * rateRow.regular * 100) / 100;
    const monthlyCarpoolSavings = !isFreeDir && carpoolEligible
      ? Math.round((monthlyFullCost - monthlyCost) * 100) / 100
      : 0;

    let note = '';
    if (isFreeDir) {
      note = `${bridge.freeLabel} is untolled ($0). All 7 BATA bridges collect one-way tolls only (${bridge.tolledLabel}).`;
    } else if (carpoolEligible) {
      note = `HOV 3+ Carpool discount applied ($4.25, 50% off): ${occ} occupants in carpool lane during Mon–Fri 5–10 AM or 3–7 PM with FasTrak Flex set to 3+.`;
    } else if (hov2Warning) {
      note = bridge.formerlyHov2
        ? `Effective Jan 1, 2026, 2-occupant cars on the ${bridge.name} pay the full $8.50 toll (3+ occupants now required for the $4.25 discount, though 2-person vehicles may still use the carpool approach lane).`
        : `HOV 3+ required for the $4.25 toll discount on all BATA bridges in 2026. With 2 occupants, the regular $8.50 toll applies.`;
    } else if (rateRow.axles === '2' && occ >= 3 && (!inCommute || !flexReady)) {
      note = !inCommute
        ? 'Outside M–F commute hours (5–10 AM, 3–7 PM), the regular $8.50 toll applies regardless of occupants.'
        : 'To get the $4.25 HOV 3+ discount, use the carpool lane with a FasTrak Flex toll tag set to the "3+" position.';
    } else {
      note = `Flat 2026 ${bridge.tolledLabel} rate applies across FasTrak, License Plate Accounts, and mailed Invoices (no cash toll booths).`;
    }

    return {
      bridge,
      direction,
      axles: rateRow.axles,
      label: rateRow.label,
      payment,
      occupants: occ,
      carpoolApplied: carpoolEligible,
      hov2Warning,
      tollDueUsd,
      regularUsd: rateRow.regular,
      carpoolUsd: rateRow.carpool,
      monthlyCost,
      monthlyCarpoolSavings,
      note,
    };
  }

  return {
    BRIDGES,
    AXLE_RATES,
    calculateBataToll,
  };
});
