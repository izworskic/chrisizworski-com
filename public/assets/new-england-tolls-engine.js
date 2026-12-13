((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NewEnglandTollsEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  const CORRIDORS = {
    'nh-i95-hampton': {
      label: 'New Hampshire I-95 Hampton Mainline Plaza',
      inStateTagUsd: 1.4,
      otherEzPassUsd: 2.0,
      cashUsd: 2.0,
      note: 'NH E-ZPass accounts receive a 30% discount ($1.40 vs $2.00 out-of-state E-ZPass or cash/plate).',
    },
    'me-york-portland': {
      label: 'Maine Turnpike I-95 (York Exit 7 to Portland Exit 45)',
      inStateTagUsd: 2.8,
      otherEzPassUsd: 3.5,
      cashUsd: 4.0,
      note: 'Kittery–Portsmouth bridge across Piscataqua River is free; Maine Turnpike mainline toll starts at York Plaza.',
    },
    'me-york-augusta': {
      label: 'Maine Turnpike Full Mainline (York to Augusta Exit 109)',
      inStateTagUsd: 6.1,
      otherEzPassUsd: 7.45,
      cashUsd: 8.0,
      note: 'Covers 109-mile York-to-Augusta Maine Turnpike corridor; Portland Jetport to West Gardiner included.',
    },
    'boston-portland-combo': {
      label: 'Full I-95 Drive: NH Hampton Plaza + Maine York-to-Portland',
      inStateTagUsd: 4.9,
      otherEzPassUsd: 5.5,
      cashUsd: 6.0,
      note: 'Combines NH I-95 Hampton Plaza ($2.00 out-of-state / $1.40 NH) + ME York-Portland ($3.50 out-of-state / $2.80 ME).',
    },
    'nh-everett-bedford': {
      label: 'New Hampshire Everett Turnpike (Bedford + Hooksett Plazas)',
      inStateTagUsd: 1.4,
      otherEzPassUsd: 2.0,
      cashUsd: 2.0,
      note: 'NH E-ZPass saves 30% across Everett and Spaulding Turnpikes.',
    },
  };

  // New Hampshire plaza rates come from data/dated-facts/facts.json ("nh-turnpike"): from
  // January 1, 2027, drivers without a New Hampshire E-ZPass pay double. Maine stays an estimate.
  function corridorsOn(date) {
    const v = facts.valueOn('nh-turnpike', null, date) || {};
    const out = { ...CORRIDORS };
    if (!v.hamptonNh) return out;
    const r = (n) => Math.round(n * 100) / 100;
    out['nh-i95-hampton'] = {
      ...CORRIDORS['nh-i95-hampton'],
      inStateTagUsd: v.hamptonNh,
      otherEzPassUsd: v.hamptonOther,
      cashUsd: v.hamptonOther,
      note: `NH E-ZPass accounts pay $${v.hamptonNh.toFixed(2)}; out-of-state E-ZPass and cash or plate pay $${v.hamptonOther.toFixed(2)}.`,
    };
    out['nh-everett-bedford'] = {
      ...CORRIDORS['nh-everett-bedford'],
      inStateTagUsd: r(v.bedfordNh + v.hooksettNh),
      otherEzPassUsd: r(v.bedfordOther + v.hooksettOther),
      cashUsd: r(v.bedfordOther + v.hooksettOther),
      note: `NH E-ZPass pays $${r(v.bedfordNh + v.hooksettNh).toFixed(2)} across Bedford and Hooksett; other payment pays $${r(v.bedfordOther + v.hooksettOther).toFixed(2)}.`,
    };
    const me = CORRIDORS['me-york-portland'];
    // One transponder only gets its own state's discount: the home-state figure is a
    // New Hampshire E-ZPass (NH rate at Hampton, regular rate in Maine).
    const meTag = r(v.hamptonOther + me.inStateTagUsd);
    out['boston-portland-combo'] = {
      ...CORRIDORS['boston-portland-combo'],
      inStateTagUsd: r(v.hamptonNh + me.otherEzPassUsd),
      otherEzPassUsd: r(v.hamptonOther + me.otherEzPassUsd),
      cashUsd: r(v.hamptonOther + me.cashUsd),
      note: `Combines NH I-95 Hampton Plaza ($${v.hamptonOther.toFixed(2)} out-of-state / $${v.hamptonNh.toFixed(2)} NH E-ZPass) + ME York-Portland ($${me.otherEzPassUsd.toFixed(2)} out-of-state / $${me.inStateTagUsd.toFixed(2)} ME E-ZPass). Home-state figure is for a NH E-ZPass; a Maine E-ZPass pays $${meTag.toFixed(2)}.`,
    };
    return out;
  }

  function calculateNewEnglandToll({
    date,
    corridorId = 'boston-portland-combo',
    tagType = 'other-ezpass',
    roundTrip = false,
    axleMultiplier = 1,
  } = {}) {
    const corridors = corridorsOn(date);
    const c = corridors[corridorId] || corridors['boston-portland-combo'];
    const mult = Math.max(1, Number(axleMultiplier) || 1);
    const trips = roundTrip ? 2 : 1;

    const unit = tagType === 'in-state' ? c.inStateTagUsd : tagType === 'cash' ? c.cashUsd : c.otherEzPassUsd;
    const selectedUsd = Math.round(unit * mult * trips * 100) / 100;
    const cashTotalUsd = Math.round(c.cashUsd * mult * trips * 100) / 100;
    const savingsVsCashUsd = Math.round((cashTotalUsd - selectedUsd) * 100) / 100;

    return {
      corridorId,
      label: c.label,
      selectedUsd,
      cashTotalUsd,
      savingsVsCashUsd,
      note: c.note,
    };
  }

  return { CORRIDORS, calculateNewEnglandToll };
});
