((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (isNode) module.exports = api;
  else root.WaGoodToGoEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // 2-axle rates come from data/dated-facts/facts.json (wa-sr520, wa-sr99, wa-tacoma-narrows),
  // each checked against WSDOT's own rate page. Pay By Plate adds $0.25 and Pay By Mail $2.00
  // per trip on SR 520 and SR 99; the Tacoma Narrows Bridge has its own plate, mail and cash rates.
  // I-405 express lanes are priced dynamically, so that row stays an estimate.
  const CORRIDORS = {
    'sr520-peak': { label: 'SR-520 Floating Bridge (weekday peak, 7–10 AM and 3–7 PM)', fact: 'wa-sr520', key: 'peak' },
    'sr520-weekend': { label: 'SR-520 Floating Bridge (weekend daytime, 8 AM–9 PM)', fact: 'wa-sr520', key: 'weekendDay' },
    'sr520-overnight': { label: 'SR-520 Floating Bridge (overnight, 11 PM–5 AM)', fact: 'wa-sr520', key: 'overnight' },
    'tacoma-narrows': { label: 'Tacoma Narrows Bridge SR-16 (eastbound only)', fact: 'wa-tacoma-narrows', oneWayOnly: true },
    'sr99-peak': { label: 'Seattle SR-99 Tunnel (weekday 3–6 PM peak)', fact: 'wa-sr99', key: 'pmPeak' },
    'sr99-midday': { label: 'Seattle SR-99 Tunnel (weekday midday, 9 AM–3 PM)', fact: 'wa-sr99', key: 'midday' },
    'i405-express': { label: 'I-405 Express Toll Lanes (Bellevue to Lynnwood, typical estimate)', estimateUsd: 4.0, hovFree: true },
  };
  const ALIASES = { 'sr520-midday': 'sr520-weekend', 'sr99-tunnel': 'sr99-peak' };

  const round2 = (n) => Math.round(n * 100) / 100;

  function priceOn(corridor, date) {
    if (corridor.estimateUsd) return { pass: corridor.estimateUsd, plate: corridor.estimateUsd + 0.25, mail: corridor.estimateUsd + 2 };
    const v = facts.valueOn(corridor.fact, null, date) || {};
    if (corridor.fact === 'wa-tacoma-narrows') return { pass: v.pass, plate: v.plate, mail: v.mail, cash: v.cash };
    const pass = v[corridor.key];
    return { pass, plate: pass + v.plateAdd, mail: pass + v.mailAdd };
  }

  function noteFor(id, p) {
    if (id === 'tacoma-narrows') return `Collected eastbound (toward Tacoma) only; westbound toward Gig Harbor is free. Cash at the booth is $${p.cash.toFixed(2)}.`;
    if (id === 'i405-express') return 'Solo drivers pay a dynamic toll that changes with traffic; the sign at the entrance shows the price. HOV 3+ at peak (HOV 2+ off-peak) rides free with a Flex Pass set to HOV.';
    if (id.startsWith('sr99')) return 'Time-of-day toll; weekends and overnight are $1.25 with a pass.';
    return 'Time-of-day toll on the Lake Washington floating bridge; the rate posted at the bridge is the one you pay.';
  }

  function calculateWaToll({
    corridorId = 'sr520-peak',
    paymentMethod = 'pass',
    hovQualified = false,
    roundTrip = false,
    date,
  } = {}) {
    const id = CORRIDORS[corridorId] ? corridorId : ALIASES[corridorId] || 'sr520-peak';
    const c = CORRIDORS[id];
    const p = priceOn(c, date);
    const trips = c.oneWayOnly && roundTrip ? 1 : roundTrip ? 2 : 1;
    const payByMailUsd = round2(p.mail * trips);
    const passUsd = round2(p.pass * trips);
    if (c.hovFree && hovQualified && paymentMethod === 'pass') {
      return {
        corridorId: id, label: c.label, totalUsd: 0, passUsd: 0, payByMailUsd, savingsVsMailUsd: payByMailUsd,
        estimate: true,
        note: 'Flex Pass switched to HOV with required occupants rides FREE on I-405 Express Toll Lanes.',
      };
    }
    const per = paymentMethod === 'plate' ? p.plate : paymentMethod === 'mail' ? p.mail : p.pass;
    const totalUsd = round2(per * trips);
    const note = noteFor(id, p);
    return {
      corridorId: id,
      label: c.label,
      totalUsd,
      passUsd,
      payByMailUsd,
      savingsVsMailUsd: round2(payByMailUsd - totalUsd),
      estimate: Boolean(c.estimateUsd),
      note: c.oneWayOnly && roundTrip ? `${note} Round trip pays eastbound only.` : note,
    };
  }

  return { CORRIDORS, calculateWaToll };
});
