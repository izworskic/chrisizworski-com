((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TexasTollEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const TEXAS_REGIONS = [
    {
      id: 'dfw-ntta',
      name: 'Dallas–Fort Worth (NTTA Tollways & ZipCash)',
      defaultTagTollUsd: 2.40,
      defaultSurchargePct: 100, // ZipCash rates are often double TollTag rates
      note: 'NTTA ZipCash Pay-by-Mail invoices can be up to double (100% higher than) electronic TollTag rates.',
    },
    {
      id: 'houston-hctra',
      name: 'Houston Area (HCTRA EZ TAG & Managed Legacy TxTag)',
      defaultTagTollUsd: 1.75,
      defaultSurchargePct: 50,
      note: 'TxDOT transferred TxTag operations to Harris County Toll Road Authority (HCTRA). New accounts sign up via EZ TAG; existing well-standing TxTag stickers remain honored.',
    },
    {
      id: 'austin-ctr',
      name: 'Austin / Central Texas (CTRMA SH 130, 183A, MoPac)',
      defaultTagTollUsd: 2.10,
      defaultSurchargePct: 50,
      note: 'Without a tag, Pay-by-Mail adds ~33%–50%+ video toll markups and mailed statement fees.',
    },
    {
      id: 'custom',
      name: 'Custom Texas Toll Amount',
      defaultTagTollUsd: 3.00,
      defaultSurchargePct: 50,
      note: 'Custom comparison using your entered Texas tag toll and Pay-by-Mail markup percentage.',
    },
  ];

  const ACCEPTED_TAGS = {
    'hctra-eztag': 'Accepted statewide in Texas (+ OK PIKEPASS & KS K-TAG). Also manages legacy TxTag accounts.',
    'ntta-tolltag': 'Accepted statewide across DFW, Houston, Austin, plus Oklahoma PIKEPASS, Kansas K-TAG, and partner Colorado/Florida lanes.',
    'legacy-txtag': 'Legacy TxTag stickers in good standing still work statewide under HCTRA management; reload and update billing via HCTRA / EZ TAG.',
    pikepass: 'Oklahoma PIKEPASS is fully interoperable across Texas tollways (Houston, DFW, Austin) via the Central US Interoperability Hub.',
    ktag: 'Kansas K-TAG is fully interoperable across Texas, Oklahoma, and Florida toll systems.',
    'sunpass-pro': 'Portable Florida SunPass PRO (not SunPass Mini sticker) works across Texas toll authorities as well as OK, KS, and E-ZPass.',
  };

  function roundCents(n) {
    return Math.round(n * 100) / 100;
  }

  function evaluateTexasTag({ tagId = 'hctra-eztag' } = {}) {
    const id = String(tagId || 'none');
    if (Object.prototype.hasOwnProperty.call(ACCEPTED_TAGS, id)) {
      return {
        tagId: id,
        accepted: true,
        headline: 'Tag accepted at electronic rate in Texas',
        detail: ACCEPTED_TAGS[id],
      };
    }
    return {
      tagId: id,
      accepted: false,
      headline: 'Not accepted in Texas — ZipCash / Pay-by-Mail billing applies',
      detail: 'Standard E-ZPass, Illinois I-PASS, SunPass Mini stickers, and California FasTrak do NOT work on Texas toll roads. You will be billed higher Pay-by-Mail / ZipCash rates (plus rental-car daily fees if in a rental).',
    };
  }

  function calculateTexasTolls({
    regionId = 'dfw-ntta',
    baseTagTollUsd = null,
    tripsPerMonth = 40,
    surchargePct = null,
    tagId = 'hctra-eztag',
  } = {}) {
    const region = TEXAS_REGIONS.find((r) => r.id === regionId) || TEXAS_REGIONS[0];
    const perTripTagUsd = roundCents(Math.max(0, Math.min(200, baseTagTollUsd !== null && baseTagTollUsd !== '' ? Number(baseTagTollUsd) : region.defaultTagTollUsd)));
    const pct = Math.max(0, Math.min(200, surchargePct !== null && surchargePct !== '' ? Number(surchargePct) : region.defaultSurchargePct));
    const perTripMailUsd = roundCents(perTripTagUsd * (1 + pct / 100));
    const trips = Math.max(0, Math.min(200, Number(tripsPerMonth) || 0));

    const monthlyTagUsd = roundCents(perTripTagUsd * trips);
    const monthlyMailUsd = roundCents(perTripMailUsd * trips);
    const monthlySavingsUsd = roundCents(monthlyMailUsd - monthlyTagUsd);
    const annualSavingsUsd = roundCents(monthlySavingsUsd * 12);

    return {
      region,
      tagCheck: evaluateTexasTag({ tagId }),
      perTripTagUsd,
      perTripMailUsd,
      surchargePct: pct,
      tripsPerMonth: trips,
      monthlyTagUsd,
      monthlyMailUsd,
      monthlySavingsUsd,
      annualSavingsUsd,
      note: region.note,
    };
  }

  return {
    TEXAS_REGIONS,
    evaluateTexasTag,
    calculateTexasTolls,
  };
});
