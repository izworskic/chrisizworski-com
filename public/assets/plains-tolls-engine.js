((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PlainsTollsEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const CORRIDORS = {
    'ks-kc-ok': {
      label: 'Kansas Turnpike I-70/I-35 (KC East to OK Border — 236 mi)',
      tagUsd: 13.75,
      plateUsd: 27.5,
      note: 'All-electronic cashless. K-TAG, PIKEPASS, TollTag/EZ TAG, ExpressToll, and NationalPass pay the 50% lower transponder rate vs. DriveKS PlatePay.',
    },
    'ok-turner': {
      label: 'Oklahoma Turner Turnpike I-44 (OKC to Tulsa — 86 mi)',
      tagUsd: 4.95,
      plateUsd: 9.9,
      note: 'Cashless PlatePay bills double PIKEPASS/K-TAG/TollTag rates across Oklahoma Turnpikes.',
    },
    'ok-will-rogers': {
      label: 'Oklahoma Will Rogers Turnpike I-44 (Tulsa to MO Line)',
      tagUsd: 4.95,
      plateUsd: 9.9,
      note: 'Major I-44 cross-state corridor linking Tulsa toward Joplin/St. Louis.',
    },
    'co-e470-full': {
      label: 'Colorado E-470 Full Beltway (I-25 South via DIA to I-25 North)',
      tagUsd: 17.65,
      plateUsd: 22.8,
      note: 'All-electronic; ExpressToll, K-TAG, and PIKEPASS save roughly 20–25% vs. License Plate Toll invoices.',
    },
    'co-nw-parkway': {
      label: 'Colorado Northwest Parkway (Broomfield to E-470 / DIA)',
      tagUsd: 4.65,
      plateUsd: 6.15,
      note: 'Accepts ExpressToll, K-TAG, and PIKEPASS with discounted electronic rates.',
    },
  };

  function calculatePlainsToll({
    corridorId = 'ks-kc-ok',
    roundTrip = false,
    axleMultiplier = 1,
  } = {}) {
    const c = CORRIDORS[corridorId] || CORRIDORS['ks-kc-ok'];
    const mult = Math.max(1, Number(axleMultiplier) || 1);
    const trips = roundTrip ? 2 : 1;

    const tagUsd = Math.round(c.tagUsd * mult * trips * 100) / 100;
    const plateUsd = Math.round(c.plateUsd * mult * trips * 100) / 100;
    const savingsUsd = Math.round((plateUsd - tagUsd) * 100) / 100;

    return {
      corridorId,
      label: c.label,
      roundTrip: Boolean(roundTrip),
      tagUsd,
      plateUsd,
      savingsUsd,
      note: c.note,
    };
  }

  return { CORRIDORS, calculatePlainsToll };
});
