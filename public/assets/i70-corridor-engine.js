((root, factory) => {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const DatedFacts = isNode ? require('./dated-facts.js') : root.DatedFacts;
  const data = isNode ? require('./dated-facts-data.js') : root.DatedFactsData;
  const api = factory(DatedFacts.create(data));
  if (isNode) module.exports = api;
  else root.I70CorridorEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (facts) => {
  'use strict';

  // Traction Law penalty comes from data/dated-facts/facts.json ("co-traction-law-fine"),
  // which cites CDOT's November 20, 2025 release. That release gives no separate
  // lane-closure amount, so none is stated here.
  const FINE = facts.valueOn('co-traction-law-fine', null) || {};
  const FINE_SOURCE = facts.meta('co-traction-law-fine').source;

  const MAX_TUNNEL_INCHES = 167; // 13'11" Eisenhower-Johnson Memorial Tunnel clearance
  const VALID_TRACTION_TIRES = new Set(['3pmsf', 'all_weather', 'ms']);

  /**
   * Evaluate compliance with Colorado CDOT I-70 Passenger Vehicle Traction Law (Code 15, Sept 1 - May 31, MP 133-259)
   * and Passenger Vehicle Chain Law (Code 16).
   */
  function evaluateTractionLaw({
    drivetrain = 'awd_4wd',
    tireType = '3pmsf',
    treadDepth = 'ge_3_16',
    carryingChainsOrAtd = false,
    activeLaw = 'code15',
  } = {}) {
    const isCode16 = activeLaw === 'code16';
    const hasTread = treadDepth === 'ge_3_16';
    const hasApprovedTire = VALID_TRACTION_TIRES.has(String(tireType));
    const hasChains = Boolean(carryingChainsOrAtd);
    const isAwd = drivetrain === 'awd_4wd';

    let compliant = false;
    let status = 'NON_COMPLIANT';
    let headline = 'Not compliant with Colorado I-70 law';
    let detail = '';

    if (isCode16) {
      compliant = hasChains;
      if (compliant) {
        status = 'COMPLIANT';
        headline = 'Compliant under Chain Law (Code 16)';
        detail = 'Code 16 requires chains or approved Alternative Traction Devices (AutoSock) on ALL vehicles, including AWD/4WD.';
      } else {
        detail = `${isAwd ? 'Even AWD/4WD vehicles' : '2WD vehicles'} require chains or an approved Alternative Traction Device (ATD) when CDOT activates Code 16 prior to highway closure.`;
      }
    } else {
      compliant = (hasTread && hasApprovedTire) || hasChains;
      if (compliant) {
        status = 'COMPLIANT';
        headline = 'Compliant with I-70 Traction Law (Code 15)';
        if (hasChains && !(hasTread && hasApprovedTire)) {
          detail = 'Compliant by carrying chains or an approved ATD (e.g., AutoSock) because your current tires or tread depth (< 3/16") do not qualify on their own.';
        } else if (hasTread && tireType === '3pmsf') {
          detail = 'Winter/3PMSF tires with >= 3/16" tread depth meet I-70 Code 15 (Sept 1 – May 31 between Dotsero MP 133 and Morrison MP 259). Carry chains if CDOT escalates to Code 16.';
        } else if (hasTread && (tireType === 'all_weather' || tireType === 'ms')) {
          detail = `${tireType === 'all_weather' ? 'All-Weather' : 'M+S'} rated tires with >= 3/16" tread depth satisfy Code 15. Note: true 3PMSF winter tires provide stronger grip on packed ice.`;
        }
      } else {
        const missingTread = !hasTread ? 'tires must have at least 3/16" tread depth' : '';
        const missingTire = !hasApprovedTire ? 'all-season/summer tires without M+S, All-Weather, or 3PMSF rating do not qualify' : '';
        const why = [missingTread, missingTire].filter(Boolean).join('; ');
        detail = `Code 15 is active 24/7 Sept 1 – May 31 from Dotsero (MP 133) to Morrison (MP 259): ${why || 'approved tires or chains are required'}, or carry chains/ATD.`;
      }
    }

    return {
      compliant,
      status,
      activeLaw: isCode16 ? 'code16' : 'code15',
      headline,
      detail,
      fineStandard: FINE.total ?? null,
      fineBase: FINE.fine ?? null,
      fineSurcharge: FINE.surcharge ?? null,
      fineSource: FINE_SOURCE,
      requirements: [
        'I-70 MP 133 (Dotsero) to MP 259 (Morrison): Code 15 active Sept 1 – May 31',
        'Minimum 3/16" tread depth on all tires',
        'Snow (3PMSF), All-Weather, or M+S tires — or chains/approved ATD',
        'Code 16 Chain Law: chains/ATD required for ALL vehicles including AWD/4WD',
      ],
    };
  }

  /**
   * Evaluate Eisenhower-Johnson Memorial Tunnel height limit (13'11" / 167 in) and placarded HazMat restriction.
   */
  function evaluateTunnelClearance({ feet = 6, inches = 0, hazmat = false } = {}) {
    const f = Math.max(0, Math.min(30, Number(feet) || 0));
    const i = Math.max(0, Math.min(11, Number(inches) || 0));
    const totalInches = Math.round(f * 12 + i);
    const overHeight = totalInches > MAX_TUNNEL_INCHES;
    const isHazmat = Boolean(hazmat);

    if (overHeight || isHazmat) {
      const reasons = [];
      if (overHeight) reasons.push(`height ${f}'${i}" (${totalInches} in) exceeds the 13'11" (${MAX_TUNNEL_INCHES} in) maximum`);
      if (isHazmat) reasons.push('placarded hazardous materials are prohibited inside the tunnel unless Loveland Pass is closed');
      return {
        allowedInTunnel: false,
        totalInches,
        maxInches: MAX_TUNNEL_INCHES,
        clearanceMarginInches: MAX_TUNNEL_INCHES - totalInches,
        route: 'US-6 Loveland Pass bypass',
        headline: 'Use US-6 Loveland Pass bypass',
        reason: `Tunnel restricted: ${reasons.join(' and ')}. Follow CDOT signs at Exit 216 (eastbound) or Exit 205 (westbound) for US-6 over Loveland Pass (11,990 ft).`,
      };
    }

    return {
      allowedInTunnel: true,
      totalInches,
      maxInches: MAX_TUNNEL_INCHES,
      clearanceMarginInches: MAX_TUNNEL_INCHES - totalInches,
      route: 'I-70 Eisenhower-Johnson Tunnel allowed',
      headline: 'Clears 13\'11" tunnel limit',
      reason: `Your height (${f}'${i}") clears the 13'11" (${MAX_TUNNEL_INCHES} in) tunnel limit by ${MAX_TUNNEL_INCHES - totalInches} inches.`,
    };
  }

  return {
    MAX_TUNNEL_INCHES,
    evaluateTractionLaw,
    evaluateTunnelClearance,
  };
});
