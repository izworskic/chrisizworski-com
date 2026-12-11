((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (isNode) module.exports = api;
  else root.BayAreaTolls = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // Bay Area Toll Authority (BATA) rates for the 7 state-owned bridges come from
  // data/dated-facts/facts.json (facts "bata-two-axle" and "bata-multi-axle"),
  // which holds BATA's published schedule with effective dates, so the rate in
  // force on any day is picked automatically. The HOV 3+ carpool rate is half the
  // 2-axle FasTrak rate, Mon-Fri 5-10 AM and 3-7 PM, FasTrak Flex set to 3+.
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

  const AXLE_LABELS = [
    { axles: '2', label: '2 axles (car, SUV, pickup, motorcycle)' },
    { axles: '3', label: '3 axles' },
    { axles: '4', label: '4 axles' },
    { axles: '5', label: '5 axles (semi / commercial)' },
    { axles: '6', label: '6 axles' },
    { axles: '7+', label: '7+ axles' },
  ];
  const PAYMENTS = ['fastrak', 'plate', 'invoice'];
  const usd = (n) => `$${Number(n).toFixed(2)}`;
  const round = (n) => Math.round(n * 100) / 100;

  /** Rates in force on `date` (YYYY-MM-DD, Date, or today in Pacific time). */
  function ratesOn(date) {
    const two = facts.valueOn('bata-two-axle', null, date);
    const multi = facts.valueOn('bata-multi-axle', null, date);
    const entry = facts.entryOn('bata-two-axle', date);
    return AXLE_LABELS.map(({ axles, label }) => {
      const byPayment = {};
      for (const p of PAYMENTS) {
        if (axles === '2') byPayment[p] = two[p];
        else byPayment[p] = round(multi[axles] + (p === 'plate' ? multi.plateAdd : p === 'invoice' ? multi.invoiceAdd : 0));
      }
      return {
        axles,
        label,
        regular: byPayment.fastrak,
        byPayment,
        carpool: axles === '2' ? two.hov : null,
        year: entry ? entry.from.slice(0, 4) : null,
        effectiveFrom: entry ? entry.from : null,
      };
    });
  }

  const AXLE_RATES = ratesOn();

  function calculateBataToll({
    bridgeId = 'bay-bridge',
    direction = 'tolled', // 'tolled' or 'free'
    axles = '2',
    payment = 'fastrak', // 'fastrak', 'plate', 'invoice'
    occupants = 1,
    commuteHours = true,
    hasFlexTag = true,
    crossingsPerMonth = 20,
    date,
  } = {}) {
    const bridge = BRIDGES.find((b) => b.id === bridgeId) || BRIDGES[0];
    const rates = ratesOn(date);
    const rateRow = rates.find((r) => r.axles === String(axles)) || rates[0];
    const pay = PAYMENTS.includes(payment) ? payment : 'fastrak';
    const regular = rateRow.byPayment[pay];
    const year = rateRow.year;
    const hov = rates[0].carpool;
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
      tollDueUsd = carpoolEligible ? rateRow.carpool : regular;
    }

    const trips = Math.max(0, Math.min(62, Number(crossingsPerMonth) || 0));
    const monthlyCost = Math.round(trips * tollDueUsd * 100) / 100;
    const monthlyFullCost = Math.round(trips * regular * 100) / 100;
    const monthlyCarpoolSavings = !isFreeDir && carpoolEligible
      ? Math.round((monthlyFullCost - monthlyCost) * 100) / 100
      : 0;

    let note = '';
    if (isFreeDir) {
      note = `${bridge.freeLabel} is untolled ($0). All 7 BATA bridges collect one-way tolls only (${bridge.tolledLabel}).`;
    } else if (carpoolEligible) {
      note = `HOV 3+ carpool rate applied (${usd(hov)}, half the FasTrak toll): ${occ} occupants in the carpool lane Mon–Fri 5–10 AM or 3–7 PM with FasTrak Flex set to 3+.`;
    } else if (hov2Warning) {
      note = bridge.formerlyHov2
        ? `Since Jan 1, 2026, 2-occupant cars on the ${bridge.name} pay the full ${usd(regular)} toll (3+ occupants are required for the ${usd(hov)} carpool rate, though 2-person vehicles may still use the carpool approach lane).`
        : `HOV 3+ is required for the ${usd(hov)} carpool rate on all BATA bridges. With 2 occupants, the regular ${usd(regular)} toll applies.`;
    } else if (rateRow.axles === '2' && occ >= 3 && (!inCommute || !flexReady)) {
      note = !inCommute
        ? `Outside Mon–Fri commute hours (5–10 AM, 3–7 PM), the regular ${usd(regular)} toll applies regardless of occupants.`
        : `To get the ${usd(hov)} HOV 3+ carpool rate, use the carpool lane with a FasTrak Flex toll tag set to the "3+" position.`;
    } else {
      const fas = rateRow.byPayment.fastrak;
      const sameAll = PAYMENTS.every((p) => rateRow.byPayment[p] === fas);
      note = sameAll
        ? `${year} rate for ${bridge.tolledLabel}: the same ${usd(fas)} with FasTrak, a license plate account or a mailed invoice (no cash booths).`
        : `${year} rate for ${bridge.tolledLabel}: ${usd(fas)} with FasTrak, ${usd(rateRow.byPayment.plate)} with a license plate account, ${usd(rateRow.byPayment.invoice)} by mailed invoice (no cash booths).`;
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
      regularUsd: regular,
      fastrakUsd: rateRow.byPayment.fastrak,
      plateUsd: rateRow.byPayment.plate,
      invoiceUsd: rateRow.byPayment.invoice,
      year,
      effectiveFrom: rateRow.effectiveFrom,
      carpoolUsd: rateRow.carpool,
      monthlyCost,
      monthlyCarpoolSavings,
      note,
    };
  }

  return {
    BRIDGES,
    AXLE_RATES,
    ratesOn,
    calculateBataToll,
  };
});
