((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GaNcTollsEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const CORRIDORS = {
    'nc-triangle': {
      label: 'NC-540 Triangle Expressway Full Length (Raleigh/Durham)',
      passUsd: 7.4,
      billByMailUsd: 10.0,
      hovFree: false,
      note: 'NC Quick Pass, E-ZPass, Peach Pass, and SunPass PRO all get the 35% discounted transponder rate vs. Bill by Mail.',
    },
    'nc-monroe': {
      label: 'Monroe Expressway US-74 Bypass (Charlotte Metro)',
      passUsd: 2.86,
      billByMailUsd: 4.4,
      hovFree: false,
      note: 'All-electronic corridor; NC Quick Pass/E-ZPass/Peach Pass saves ~35% over Bill by Mail.',
    },
    'nc-i77-express': {
      label: 'I-77 Express Lanes Charlotte (Dynamic Estimate)',
      passUsd: 5.5,
      billByMailUsd: 8.2,
      hovFree: true,
      note: 'HOV-3+ rides FREE with NC Quick Pass HOV-declared or E-ZPass Flex set to HOV ON.',
    },
    'ga-i85-express': {
      label: 'Georgia I-85 Express Lanes (Gwinnett / Atlanta NE)',
      passUsd: 4.25,
      billByMailUsd: 4.25,
      hovFree: true,
      requiresTag: true,
      note: 'Peach Pass, NC Quick Pass, or SunPass PRO REQUIRED on GA Express Lanes (no anonymous toll-by-mail; violations add $25/gantry fee). HOV-3+ registered Peach Pass exempt on I-85.',
    },
    'ga-i75-south': {
      label: 'Georgia I-75 South Metro & NW Corridor Express',
      passUsd: 3.75,
      billByMailUsd: 3.75,
      hovFree: false,
      requiresTag: true,
      note: 'Reversible Express Lanes; valid Peach Pass, NC Quick Pass, or SunPass PRO/E-ZPass Hub tag required before entry.',
    },
  };

  function calculateGaNcToll({
    corridorId = 'nc-triangle',
    hasTag = true,
    hov3Plus = false,
    hasHovDeclaredTag = false,
    roundTrip = false,
  } = {}) {
    const c = CORRIDORS[corridorId] || CORRIDORS['nc-triangle'];
    const mult = roundTrip ? 2 : 1;

    if (c.hovFree && hov3Plus && hasHovDeclaredTag) {
      return {
        corridorId,
        label: c.label,
        fareUsd: 0,
        tagRequiredViolationRisk: false,
        note: 'HOV-3+ free exemption applies when your NC Quick Pass HOV declaration or E-ZPass Flex HOV switch is active.',
      };
    }

    const base = hasTag ? c.passUsd : c.billByMailUsd;
    const fareUsd = Math.round(base * mult * 100) / 100;

    return {
      corridorId,
      label: c.label,
      fareUsd,
      tagRequiredViolationRisk: Boolean(c.requiresTag && !hasTag),
      note: c.requiresTag && !hasTag
        ? 'WARNING: Georgia Express Lanes do NOT offer Bill by Mail — driving them without a compatible transponder risks $25+ administrative violation fees per toll point.'
        : c.note,
    };
  }

  return { CORRIDORS, calculateGaNcToll };
});
