((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (isNode) module.exports = api;
  else root.DelawareTollsEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // Passenger-car rates come from data/dated-facts/facts.json:
  //   de-i95-newark      - I-95 Newark plaza, both directions (DelDOT, from Aug 15, 2025)
  //   de-sr1-plaza       - Route 1 per mainline plaza, Biddles Corner and Dover (DelDOT, from Aug 15, 2025)
  //   de-memorial-bridge - Delaware Memorial Bridge, southbound only (DRBA, from Apr 1, 2025)
  // Payment: 'de-ezpass' (Delaware E-ZPass account; DE or NJ E-ZPass at the bridge),
  // 'ezpass' (any other E-ZPass), 'cash' (cash or toll by plate).
  const ROUTES = {
    'i95-plus-dmb': { label: 'Full Delaware I-95 + Delaware Memorial Bridge Through-Trip' },
    'i95-newark': { label: 'I-95 Newark Toll Plaza (MD Line)' },
    'dmb-southbound': { label: 'Delaware Memorial Bridge (NJ <-> DE)' },
    'rt1-weekday': { label: 'DE Route 1 Full Corridor (Biddles Corner + Dover) — Weekday' },
    'rt1-weekend': { label: 'DE Route 1 Full Corridor (Biddles Corner + Dover) — Weekend' },
  };
  // Trucks are not a simple multiple of the car toll; these are rough estimates and say so.
  const AXLE_EST = { 2: 1, 3: 1.5, 4: 2, 5: 2.5 };

  function ratesOn(date) {
    return {
      newark: facts.valueOn('de-i95-newark', null, date) || {},
      sr1: facts.valueOn('de-sr1-plaza', null, date) || {},
      dmb: facts.valueOn('de-memorial-bridge', null, date) || {},
    };
  }

  const round2 = (n) => Math.round(n * 100) / 100;

  function calculateDelawareTolls({
    routeId = 'i95-newark',
    direction = 'southbound',
    roundTrip = false,
    axles = 2,
    payment = 'ezpass',
    date,
  } = {}) {
    const route = ROUTES[routeId] ? routeId : 'i95-newark';
    const r = ratesOn(date);
    const axleNum = Math.min(5, Math.max(2, Number(axles) || 2));
    const mult = AXLE_EST[axleNum];
    const pay = ['de-ezpass', 'ezpass', 'cash'].includes(payment) ? payment : 'ezpass';

    const newark = pay === 'cash' ? r.newark.cash : r.newark.ezPass;
    const dmb = pay === 'de-ezpass' ? r.dmb.deNjEzPass : pay === 'ezpass' ? r.dmb.otherEzPass : r.dmb.cash;
    const sr1Weekday = pay === 'de-ezpass' ? r.sr1.weekdayDe : r.sr1.weekday;
    const sr1Weekend = pay === 'de-ezpass' ? r.sr1.weekendDe : r.sr1.weekend;

    let sb = 0;
    let nb = 0;
    let note = '';
    if (route === 'i95-plus-dmb') {
      sb = dmb + newark;
      nb = newark;
      note = `Southbound pays the Delaware Memorial Bridge ($${dmb.toFixed(2)}) and Newark ($${newark.toFixed(2)}); northbound pays Newark only.`;
    } else if (route === 'dmb-southbound') {
      sb = dmb;
      nb = 0;
      note = 'Collected southbound into Delaware only; northbound toward New Jersey is free.';
    } else if (route === 'rt1-weekday') {
      sb = nb = sr1Weekday * 2;
      note = `Two mainline plazas each way at $${sr1Weekday.toFixed(2)} each on weekdays${pay === 'de-ezpass' ? ' with a Delaware E-ZPass account' : ''}.`;
    } else if (route === 'rt1-weekend') {
      sb = nb = sr1Weekend * 2;
      note = `Two mainline plazas each way at $${sr1Weekend.toFixed(2)} each on weekends${pay === 'de-ezpass' ? ' with a Delaware E-ZPass account' : ''}.`;
    } else {
      sb = nb = newark;
      note = 'Collected in both directions at Newark Plaza. All E-ZPass transponders accepted.';
    }
    if (axleNum > 2) note += ' Trailer and truck totals are rough estimates; check the agency rate table.';

    const oneWayUsd = round2((direction === 'northbound' ? nb : sb) * mult);
    const roundTripUsd = round2((sb + nb) * mult);
    return {
      routeId: route,
      label: ROUTES[route].label,
      direction,
      payment: pay,
      roundTrip: Boolean(roundTrip),
      axles: axleNum,
      totalUsd: roundTrip ? roundTripUsd : oneWayUsd,
      oneWayUsd,
      roundTripUsd,
      note,
    };
  }

  return { ROUTES, ratesOn, calculateDelawareTolls };
});
