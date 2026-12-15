((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OregonPassesEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function evaluateOdotCompliance({
    odotSign = 'carry-chains',
    driveType = '2wd',
    tireType = 'all-season',
    carryingChains = false,
    gvwOver10kOrTowing = false,
  } = {}) {
    const hasTraction = tireType === '3pmsf-snow' || tireType === 'studded';
    const isAwd = driveType === 'awd';

    if (odotSign === 'none') {
      return {
        compliant: true,
        level: 'GO',
        headline: 'Bare pavement — no active ODOT snow-zone chain requirement',
        detail: 'Check TripCheck cameras before crossing Siskiyou Summit (4,310 ft) or Government Camp during late-fall/winter storms.',
      };
    }

    if (odotSign === 'carry-chains') {
      if (carryingChains || (!gvwOver10kOrTowing && hasTraction)) {
        return {
          compliant: true,
          level: 'GO',
          headline: 'Compliant for ODOT "Carry Chains or Traction Tires" sign',
          detail: 'Passenger cars under 10,000 GVW satisfy carry rules with traction tires (M+S / Mountain-Snowflake) OR chains aboard.',
        };
      }
      return {
        compliant: false,
        level: 'NO_GO',
        headline: 'Carry tire chains aboard before entering Oregon snow zone',
        detail: 'All-season highway tires without chains risk an Oregon citation when ODOT Carry Chains / Traction Tires signage is active.',
      };
    }

    if (odotSign === 'chains-required') {
      if (gvwOver10kOrTowing) {
        return carryingChains
          ? { compliant: true, level: 'CAUTION', headline: 'Must INSTALL chains on vehicles >10,000 lbs or towing', detail: 'Vehicles over 10,000 GVW or towing trailers must install chains when Chains Required signage is posted.' }
          : { compliant: false, level: 'NO_GO', headline: 'NOT COMPLIANT — must carry & install chains when towing or >10,000 GVW', detail: 'AWD traction tires do not exempt trailers or heavy vehicles.' };
      }
      if (carryingChains || (isAwd && hasTraction) || hasTraction) {
        return {
          compliant: true,
          level: 'CAUTION',
          headline: isAwd && hasTraction ? 'AWD + traction tires permitted (keep chains ready)' : 'Install chains unless driving exempted traction setup',
          detail: 'ODOT requires chains on non-traction tires; rated snow tires / AWD under 10,000 GVW meet Conditional Chains unless "Chains Required All Vehicles" is posted.',
        };
      }
      return {
        compliant: false,
        level: 'NO_GO',
        headline: 'NOT COMPLIANT — Chains Required at Siskiyou / Cascade Passes',
        detail: 'Standard all-season tires without chains are turned around or cited at ODOT/Caltrans chain checkpoints.',
      };
    }

    // chains-all / extreme storm
    return carryingChains
      ? { compliant: true, level: 'CAUTION', headline: 'STOP & CHAIN UP — mandatory on all drive wheels (unless AWD w/ chains installed)', detail: 'Extreme winter storm rule; allow extra climb time and verify Siskiyou/Santiam has not closed.' }
      : { compliant: false, level: 'NO_GO', headline: 'STOP — Tire chains MUST be carried and installed', detail: 'No exemption for AWD without chains when mandatory chain enforcement is active.' };
  }

  return { evaluateOdotCompliance };
});
