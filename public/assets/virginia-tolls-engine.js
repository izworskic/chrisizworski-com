((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VirginiaTollsEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  const CORRIDORS = {
    'i95-395': {
      label: 'I-95 / I-395 Express Lanes (DC Line to Fredericksburg)',
      dynamic: true,
      hovFree: true,
      lowUsd: 4.5,
      midUsd: 16.0,
      highUsd: 42.0,
      note: 'HOV-3+ rides FREE with an E-ZPass Flex switched to HOV ON. Standard E-ZPass solo drivers pay dynamic congestion pricing.',
    },
    'i495-beltway': {
      label: 'I-495 Capital Beltway Express Lanes',
      dynamic: true,
      hovFree: true,
      lowUsd: 3.0,
      midUsd: 11.5,
      highUsd: 26.0,
      note: 'Dynamic lanes between Springfield and Tysons / American Legion Bridge. E-ZPass Flex HOV-3+ rides free.',
    },
    'i66-inside': {
      label: 'I-66 Express Lanes Inside the Beltway (Peak Direction)',
      dynamic: true,
      hovFree: true,
      lowUsd: 4.0,
      midUsd: 14.0,
      highUsd: 35.0,
      note: 'Eastbound weekdays 5:30–9:30 AM and Westbound 3:00–7:00 PM require HOV-3+ Flex free OR E-ZPass payment; off-peak is free to all.',
    },
    'i66-outside': {
      label: 'I-66 Outside the Beltway (I-495 to Gainesville)',
      dynamic: true,
      hovFree: true,
      lowUsd: 3.5,
      midUsd: 13.0,
      highUsd: 28.0,
      note: '24/7 dynamic Express Lanes; general-purpose I-66 lanes beside them remain toll-free.',
    },
    'dulles-main-ramp': {
      label: 'Dulles Toll Road (Main Plaza + 1 Exit Ramp)',
      dynamic: false,
      hovFree: false,
      lowUsd: 6.0,
      midUsd: 6.0,
      highUsd: 6.0,
      note: 'Fixed 2-axle rate ($4.00 Main Plaza + $2.00 Ramp Plaza = $6.00 one way); HOV-3+ does NOT waive Dulles Toll Road fares.',
    },
    'pocahontas-895': {
      label: 'Pocahontas Parkway (VA-895, Richmond)',
      dynamic: false,
      hovFree: false,
      lowUsd: 4.9,
      midUsd: 4.9,
      highUsd: 4.9,
      note: 'Fixed E-ZPass mainline toll connecting I-95 south of Richmond to I-295 and RIC airport.',
    },
  };

  // Dulles Toll Road E-ZPass rates come from data/dated-facts/facts.json ("va-dulles-toll-road").
  // The express lanes are dynamically priced, so their ranges stay estimates.
  function corridorsOn(date) {
    const v = facts.valueOn('va-dulles-toll-road', null, date) || {};
    const out = { ...CORRIDORS };
    if (v.mainEz) {
      const ez = Math.round((v.mainEz + v.rampEz) * 100) / 100;
      out['dulles-main-ramp'] = { ...CORRIDORS['dulles-main-ramp'], lowUsd: ez, midUsd: ez, highUsd: ez };
    }
    return out;
  }

  function calculateVirginiaToll({
    date,
    corridorId = 'i95-395',
    occupants = 1,
    hasFlex = false,
    trafficLevel = 'mid',
    roundTrip = false,
  } = {}) {
    const corridors = corridorsOn(date);
    const c = corridors[corridorId] || corridors['i95-395'];
    const people = Math.max(1, Number(occupants) || 1);
    const hovEligible = Boolean(c.hovFree && people >= 3 && hasFlex);
    const mult = roundTrip ? 2 : 1;

    if (hovEligible) {
      return {
        corridorId,
        label: c.label,
        hovFreeApplied: true,
        estimatedUsd: 0,
        rangeText: '$0.00 (HOV-3+ Flex ON)',
        warning: 'E-ZPass Flex switch MUST be set to HOV ON before entering gantries, and 3+ people must be in the vehicle.',
      };
    }

    const base = trafficLevel === 'low' ? c.lowUsd : trafficLevel === 'high' ? c.highUsd : c.midUsd;
    const estimatedUsd = Math.round(base * mult * 100) / 100;
    const lowTot = Math.round(c.lowUsd * mult * 100) / 100;
    const highTot = Math.round(c.highUsd * mult * 100) / 100;

    return {
      corridorId,
      label: c.label,
      hovFreeApplied: false,
      estimatedUsd,
      rangeText: c.dynamic ? `$${lowTot.toFixed(2)} – $${highTot.toFixed(2)}` : `$${estimatedUsd.toFixed(2)} fixed`,
      warning: people >= 3 && c.hovFree && !hasFlex
        ? 'You have 3+ occupants, but standard E-ZPass does NOT waive Virginia Express Lanes tolls — you need an E-ZPass Flex switched to HOV ON.'
        : c.note,
    };
  }

  return { CORRIDORS, calculateVirginiaToll };
});
