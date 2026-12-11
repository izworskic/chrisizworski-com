((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WaGoodToGoEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const CORRIDORS = {
    'sr520-peak': {
      label: 'SR-520 Floating Bridge (Weekday Peak 7–10 AM / 3–6 PM)',
      passUsd: 4.5,
      oneWayOnly: false,
      note: 'Good To Go! Pass pays $4.50 peak; Pay By Plate adds $0.25 and Pay By Mail adds $2.00 per crossing.',
    },
    'sr520-midday': {
      label: 'SR-520 Floating Bridge (Midday / Weekend Daytime)',
      passUsd: 3.15,
      oneWayOnly: false,
      note: 'Off-peak daytime rate on the Lake Washington floating span.',
    },
    'tacoma-narrows': {
      label: 'Tacoma Narrows Bridge SR-16 (Eastbound Only)',
      passUsd: 4.5,
      oneWayOnly: true,
      cashBoothAvailable: true,
      note: 'Collected Eastbound (toward Tacoma) only; Westbound toward Gig Harbor is FREE. Good To Go! saves $1–$2 vs cash/Pay By Mail.',
    },
    'sr99-tunnel': {
      label: 'Seattle SR-99 Tunnel (Alaskan Way Viaduct Replacement)',
      passUsd: 2.35,
      oneWayOnly: false,
      note: 'Variable time-of-day toll; Pay By Mail bills +$2.00 extra without a Good To Go! account.',
    },
    'i405-express': {
      label: 'I-405 Express Toll Lanes (Bellevue to Lynnwood — Mid Est.)',
      passUsd: 4.0,
      oneWayOnly: false,
      hovFree: true,
      note: 'HOV-3+ peak (HOV-2+ off-peak) rides FREE with a Good To Go! Flex Pass switched to HOV; solo drivers pay dynamic $1.00–$15.00.',
    },
  };

  function calculateWaToll({
    corridorId = 'sr520-peak',
    paymentMethod = 'pass',
    hovQualified = false,
    roundTrip = false,
  } = {}) {
    const c = CORRIDORS[corridorId] || CORRIDORS['sr520-peak'];
    const trips = c.oneWayOnly && roundTrip ? 1 : roundTrip ? 2 : 1;

    if (c.hovFree && hovQualified && paymentMethod === 'pass') {
      return {
        corridorId,
        label: c.label,
        totalUsd: 0,
        payByMailUsd: Math.round((c.passUsd + 2.0) * trips * 100) / 100,
        savingsVsMailUsd: Math.round((c.passUsd + 2.0) * trips * 100) / 100,
        note: 'Flex Pass switched to HOV with required occupants rides FREE on I-405 Express Toll Lanes.',
      };
    }

    const addOn = paymentMethod === 'plate' ? 0.25 : paymentMethod === 'mail' ? 2.0 : 0;
    const totalUsd = Math.round((c.passUsd + addOn) * trips * 100) / 100;
    const payByMailUsd = Math.round((c.passUsd + 2.0) * trips * 100) / 100;
    const passUsd = Math.round(c.passUsd * trips * 100) / 100;

    return {
      corridorId,
      label: c.label,
      totalUsd,
      passUsd,
      payByMailUsd,
      savingsVsMailUsd: Math.round((payByMailUsd - totalUsd) * 100) / 100,
      note: c.oneWayOnly && roundTrip ? `${c.note} Round trip pays Eastbound only.` : c.note,
    };
  }

  return { CORRIDORS, calculateWaToll };
});
