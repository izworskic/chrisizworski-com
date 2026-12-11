((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SoCalFastrakEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const CORRIDORS = {
    'oc-sr73': {
      label: 'OC The Toll Roads — SR-73 Full Corridor (Newport to I-5)',
      fastrakUsd: 9.76,
      oneTimeUsd: 12.15,
      hovFreeDiscount: 0,
      note: 'Cashless; pay within 5 days online via One-Time-Toll or carry any California FasTrak to save ~$2.39 per trip and prevent violation penalties.',
    },
    'oc-sr241': {
      label: 'OC The Toll Roads — SR-241 / SR-133 / SR-261 Corridor',
      fastrakUsd: 5.45,
      oneTimeUsd: 6.85,
      hovFreeDiscount: 0,
      note: 'Connects SR-91 across Orange County Foothill and Eastern corridors; 5-day One-Time-Toll payment window if untagged.',
    },
    '91-express-peak': {
      label: '91 Express Lanes (OC/Riverside County Line — Peak Est.)',
      fastrakUsd: 9.85,
      oneTimeUsd: 9.85,
      hovFreeDiscount: 0.5,
      requiresFlex: true,
      note: 'HOV-3+ rides FREE off-peak and gets 50% off peak-direction fares (weekdays ~4–6 PM EB) ONLY with a FasTrak Flex set to 3+.',
    },
    'la-metro-i10': {
      label: 'LA Metro ExpressLanes (I-10 El Monte / I-110 Harbor — Mid Est.)',
      fastrakUsd: 4.5,
      oneTimeUsd: 8.5,
      hovFreeDiscount: 1.0,
      requiresFlex: true,
      note: 'Requires FasTrak Flex switched to 2+ (I-110 / off-peak I-10) or 3+ (peak I-10) to ride toll-free; non-transponder usage adds a $4+ invoice surcharge.',
    },
  };

  function calculateSoCalFastrak({
    corridorId = 'oc-sr73',
    hasFastrak = true,
    hasFlex3Plus = false,
    roundTrip = false,
  } = {}) {
    const c = CORRIDORS[corridorId] || CORRIDORS['oc-sr73'];
    const trips = roundTrip ? 2 : 1;

    let oneWay = hasFastrak ? c.fastrakUsd : c.oneTimeUsd;
    let status = hasFastrak ? 'FasTrak Rate' : 'One-Time-Toll / Invoice';

    if (c.hovFreeDiscount && hasFastrak && hasFlex3Plus) {
      oneWay = oneWay * (1 - c.hovFreeDiscount);
      status = c.hovFreeDiscount === 1.0 ? 'FasTrak Flex HOV Free' : 'FasTrak Flex 50% Peak HOV';
    }

    const totalUsd = Math.round(oneWay * trips * 100) / 100;
    const altPlateUsd = Math.round(c.oneTimeUsd * trips * 100) / 100;
    const savingsUsd = Math.round((altPlateUsd - totalUsd) * 100) / 100;

    return {
      corridorId,
      label: c.label,
      status,
      totalUsd,
      altPlateUsd,
      savingsUsd,
      note: c.note,
    };
  }

  return { CORRIDORS, calculateSoCalFastrak };
});
