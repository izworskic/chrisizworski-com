((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DelawareTollsEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const CORRIDORS = {
    'i95-newark': {
      label: 'I-95 Newark Toll Plaza (MD Line)',
      ezPass: 4.0,
      cashVideo: 4.0,
      perAxleCash: 2.0,
      twoWayCollected: true,
      note: 'Collected in both directions at Newark Plaza. All E-ZPass transponders accepted.',
    },
    'dmb-southbound': {
      label: 'Delaware Memorial Bridge (NJ <-> DE)',
      ezPass: 6.0,
      cashVideo: 6.0,
      njCommuterNote: 'Standard 2-axle passenger fare ($6.00) collected Southbound into Delaware only; Northbound into NJ is free.',
      twoWayCollected: false,
      note: 'Collected Southbound into Delaware only; Northbound toward New Jersey is free.',
    },
    'i95-plus-dmb': {
      label: 'Full Delaware I-95 + Delaware Memorial Bridge Through-Trip',
      ezPassNb: 4.0,
      ezPassSb: 10.0,
      cashNb: 4.0,
      cashSb: 10.0,
      twoWayCollected: true,
      asymmetricRt: 14.0,
      note: 'Southbound pays DMB ($6) + Newark ($4) = $10; Northbound pays Newark ($4) only = $14 round trip.',
    },
    'rt1-weekday': {
      label: 'DE Route 1 Full Corridor (Biddle Corner + Dover) — Weekday',
      ezPass: 2.0,
      cashVideo: 2.0,
      twoWayCollected: true,
      note: 'Two $1.00 mainline plazas each way on weekdays; higher on summer/weekend schedules.',
    },
    'rt1-weekend': {
      label: 'DE Route 1 Full Corridor (Biddle Corner + Dover) — Weekend',
      ezPass: 6.0,
      cashVideo: 6.0,
      twoWayCollected: true,
      note: 'Weekend / beach-rush rate ($3.00 per mainline plaza each way at Biddle Corner and Dover).',
    },
  };

  function calculateDelawareTolls({
    routeId = 'i95-newark',
    direction = 'southbound',
    roundTrip = false,
    axles = 2,
  } = {}) {
    const c = CORRIDORS[routeId] || CORRIDORS['i95-newark'];
    const axleNum = Math.max(2, Number(axles) || 2);
    const axleMult = axleNum === 2 ? 1 : axleNum === 3 ? 1.5 : axleNum === 4 ? 2 : 2.5;

    let oneWayUsd = 0;
    let roundTripUsd = 0;

    if (routeId === 'i95-plus-dmb') {
      const sb = c.ezPassSb * axleMult;
      const nb = c.ezPassNb * axleMult;
      oneWayUsd = direction === 'northbound' ? nb : sb;
      roundTripUsd = sb + nb;
    } else if (routeId === 'dmb-southbound') {
      const sb = c.ezPass * axleMult;
      oneWayUsd = direction === 'northbound' ? 0 : sb;
      roundTripUsd = sb;
    } else {
      oneWayUsd = c.ezPass * axleMult;
      roundTripUsd = oneWayUsd * 2;
    }

    const totalUsd = Math.round((roundTrip ? roundTripUsd : oneWayUsd) * 100) / 100;

    return {
      routeId,
      label: c.label,
      direction,
      roundTrip: Boolean(roundTrip),
      axles: axleNum,
      totalUsd,
      oneWayUsd: Math.round(oneWayUsd * 100) / 100,
      roundTripUsd: Math.round(roundTripUsd * 100) / 100,
      note: c.note,
    };
  }

  return { CORRIDORS, calculateDelawareTolls };
});
